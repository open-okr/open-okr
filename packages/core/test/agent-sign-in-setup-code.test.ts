/**
 * The first administrator of a fresh instance, from an agent (plan 0.12.0
 * S8, docs/design/agent-sign-up.md §12 and §17 "S8").
 *
 * The setup code claims an unclaimed instance: the request is written
 * approved, no mail is sent, and the first poll makes the first account
 * through the hook's unclaimed branch, which checks the code again from the
 * provisioning authority.
 */
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import {
  AGENT_SIGN_IN_ALREADY_SET_UP,
  AGENT_SIGN_IN_SETUP_CODE_WRONG_MESSAGE,
  type AgentSignInCompletionDeps,
  AgentSignInRefused,
  pollAgentSignIn,
  startAgentSignIn,
} from "../src/auth/agent-sign-in.ts";
import { createAuth } from "../src/auth/auth.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../src/mail/agent-sign-in.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { readSetupState } from "../src/setup/state.ts";
import { resolveInstanceAdministrator } from "../src/workspaces/instance-administrator.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";
import { readRegistrationPolicy } from "../src/workspaces/registration.ts";

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const CODE = "ABCD-EFGH-JKMN";
const ADMIN_EMAIL = "deployer@example.org";
const T0 = new Date("2027-01-04T09:00:00Z");
const SESSION = "session-s-0123456789abcdef0123456789abcdef";

function memoryLimiter(): LimiterCache {
  const counts = new Map<string, number>();
  return {
    async rateLimit(key, limit, windowSeconds) {
      const used = (counts.get(key) ?? 0) + 1;
      counts.set(key, used);
      return { allowed: used <= limit, resetSeconds: windowSeconds };
    },
  };
}

let limiter: LimiterCache;
let pool: Awaited<ReturnType<typeof workerDb>>["appPool"];
let auth: ReturnType<typeof createAuth>;

const deps = (): AgentSignInCompletionDeps => ({
  pool,
  ring,
  authSecret: SECRET,
  baseUrl: BASE_URL,
  limiter,
  now: () => T0,
  // No mail transport: the claim must not need one (N6).
  canSendMail: async () => false,
  setupCode: { environmentCode: CODE },
  auth,
});

const start = (setupCode: string, caller = "203.0.113.30") =>
  startAgentSignIn(deps(), {
    email: ADMIN_EMAIL,
    name: "Dana",
    workspaceName: "Acme",
    clientName: "Claude Desktop",
    holder: SESSION,
    callerAddress: caller,
    setupCode,
  });

async function count(sql: string, values: unknown[] = []): Promise<number> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ n: number }>(sql, values);
  return Number(rows[0]?.n ?? 0);
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  pool = wb.appPool;
  limiter = memoryLimiter();
  auth = createAuth({
    pool,
    secret: SECRET,
    baseUrl: BASE_URL,
    rateLimit: { enabled: false },
    canSendMail: false,
    setupCode: { environmentCode: CODE },
  });
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("an agent with the setup code, on an unclaimed instance", () => {
  it("is approved at once, sends no mail, and the first poll makes the first account, verified", async () => {
    const started = await start(CODE);
    expect(
      await count(
        "select count(*)::int as n from agent_sign_in_requests where approved_at is not null",
      ),
    ).toBe(1);
    expect(
      await count("select count(*)::int as n from outbox where topic = $1", [
        AGENT_SIGN_IN_MAIL_TOPIC,
      ]),
    ).toBe(0);

    const polled = await pollAgentSignIn(deps(), {
      holder: SESSION,
      requestId: started.requestId,
    });
    expect(polled.state).toBe("signed_in");
    if (polled.state !== "signed_in") {
      return;
    }
    expect(polled.newWorkspace).toBe(true);
    expect(polled.workspace).toBe("Acme");

    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      id: string;
      email_verified: boolean;
    }>("select id, email_verified from users");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email_verified).toBe(true);
    // The first account is the instance's administrator, and from its own
    // session sets the instance up as the wizard would (§17 "S8").
    const userId = rows[0]?.id as string;
    const administrator = await resolveInstanceAdministrator(pool, userId);
    expect(administrator).not.toBeNull();
    const context = {
      pool,
      workspaceId: administrator?.workspaceId as string,
      actor: { kind: "human" as const, userId },
      ring,
    };
    await callAction(context, "instance.setRegistrationPolicy", {
      policy: "company_domains",
    });
    await callAction(context, "instance.finishSetup", {
      instanceName: "Acme OKR",
    });
    expect((await readRegistrationPolicy(pool)).value).toBe("company_domains");
    expect((await readSetupState(pool)).configured).toBe(true);
    expect(
      await count(
        "select count(*)::int as n from instance_audit_events where action = 'instance.registration_changed'",
      ),
    ).toBe(1);
  });

  it("refuses a wrong code with SETUP_CODE_WRONG, and makes nothing", async () => {
    await expect(start("ABCD-EFGH-JKMP")).rejects.toThrow(
      AGENT_SIGN_IN_SETUP_CODE_WRONG_MESSAGE,
    );
    await expect(start("ABCD-EFGH-JKMP")).rejects.toBeInstanceOf(
      AgentSignInRefused,
    );
    expect(
      await count("select count(*)::int as n from agent_sign_in_requests"),
    ).toBe(0);
    expect(await count("select count(*)::int as n from users")).toBe(0);
  });

  it("counts a wrong code against the caller's limit", async () => {
    // A wrong code spends a start like any other: three from one session
    // (`openPerSession`, 3) and then even the right code waits.
    for (let i = 0; i < 3; i += 1) {
      await expect(start("ABCD-EFGH-JKMP")).rejects.toThrow(
        AGENT_SIGN_IN_SETUP_CODE_WRONG_MESSAGE,
      );
    }
    await expect(start(CODE)).rejects.toMatchObject({ reason: "limit" });
    expect(await count("select count(*)::int as n from users")).toBe(0);
  });

  it("is refused at the poll when somebody claimed the instance since the start", async () => {
    const started = await start(CODE);
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ('other-first', 'Other', 'other@example.org')",
    );
    const polled = await pollAgentSignIn(deps(), {
      holder: SESSION,
      requestId: started.requestId,
    });
    expect(polled.state).toBe("refused");
    expect(await count("select count(*)::int as n from users")).toBe(1);
  });
});

describe("an agent with a setup code, on a claimed instance", () => {
  it("is told the instance is already set up, and the code claims nothing", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ('owner-s8', 'Amara', 'amara@example.com')",
    );
    await provisionWorkspaceForUser(pool, { id: "owner-s8", name: "Amara" });
    await expect(start(CODE)).rejects.toMatchObject({
      reason: "already_set_up",
      message: AGENT_SIGN_IN_ALREADY_SET_UP,
    });
    expect(
      await count("select count(*)::int as n from agent_sign_in_requests"),
    ).toBe(0);
    expect(await count("select count(*)::int as n from users")).toBe(1);
  });
});
