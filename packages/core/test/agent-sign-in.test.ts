import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  AGENT_SIGN_IN_OFF_MESSAGE,
  type AgentSignInDeps,
  AgentSignInRefused,
  agentSignInStatus,
  cancelAgentSignIn,
  decideAgentSignIn,
  startAgentSignIn,
  viewAgentSignInRequest,
} from "../src/auth/agent-sign-in.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import {
  AGENT_SIGN_IN_MAIL_TOPIC,
  agentSignInMail,
} from "../src/mail/agent-sign-in.ts";
import { dispatchOutbox } from "../src/outbox/handlers.ts";
import { writeSettings } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The agent sign-in request service, start to approval (docs/design/
 * agent-sign-up.md §17 S3, plan 0.12.0 S3a). Completion is S3b.
 *
 * SMTP is stood in by the outbox: what the relay would send is the row. The
 * shared cache is stood in by an in-memory counter with no clock, which is
 * all a fixed window needs inside one test.
 */

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});

const OWNER = "owner-0000-agent-sign-in";
const OWNER_EMAIL = "amara@example.com";
const NEW_EMAIL = "newcomer@example.org";
const T0 = new Date("2027-01-04T09:00:00Z");

/** A session id as `/api/mcp` would issue it. Only its digest is stored. */
const SESSION_A = "session-a-0123456789abcdef0123456789abcdef";
const SESSION_B = "session-b-0123456789abcdef0123456789abcdef";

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

let clock = T0;
let limiter: LimiterCache;
let pool: Awaited<ReturnType<typeof workerDb>>["appPool"];

const deps = (overrides: Partial<AgentSignInDeps> = {}): AgentSignInDeps => ({
  pool,
  ring,
  authSecret: SECRET,
  baseUrl: BASE_URL,
  limiter,
  now: () => clock,
  canSendMail: async () => true,
  ...overrides,
});

const start = (
  email: string,
  options: { session?: string; caller?: string } = {},
) =>
  startAgentSignIn(deps(), {
    email,
    clientName: "Claude Desktop",
    holder: options.session ?? SESSION_A,
    callerAddress: options.caller ?? "203.0.113.10",
  });

const setPolicy = (value: "open" | "invite_only" | "company_domains") =>
  writeSettings(pool, ring, [{ key: "registration.policy", value }]);

async function outboxRows() {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    payload: Record<string, unknown>;
  }>("select payload from outbox where topic = $1 order by created_at", [
    AGENT_SIGN_IN_MAIL_TOPIC,
  ]);
  return rows.map((row) => row.payload);
}

async function requestRows() {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ id: string; number: number }>(
    "select id, number from agent_sign_in_requests",
  );
  return rows;
}

/** The link secret a mail carries, read from its outbox row. */
async function linkFromMail(index = -1): Promise<string> {
  const rows = await outboxRows();
  const url = rows.at(index)?.url as string;
  return new URL(url).searchParams.get("k") as string;
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  pool = wb.appPool;
  clock = T0;
  limiter = memoryLimiter();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, 'Amara', $2)",
    [OWNER, OWNER_EMAIL],
  );
  await provisionWorkspaceForUser(pool, { id: OWNER, name: "Amara" });
  await setPolicy("open");
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("start", () => {
  it("answers the same keys and types for a new address, an account and a refused address, and writes one row and one mail each", async () => {
    const forNew = await start(NEW_EMAIL);
    const forAccount = await start(OWNER_EMAIL, { session: SESSION_B });
    await setPolicy("invite_only");
    const forRefused = await start("stranger@example.net", {
      session: "session-c-0123456789abcdef0123456789abcdef",
    });

    const shape = (answer: object) =>
      Object.entries(answer)
        .map(([key, value]) => `${key}:${typeof value}`)
        .sort();
    expect(shape(forAccount)).toEqual(shape(forNew));
    expect(shape(forRefused)).toEqual(shape(forNew));
    expect(forNew.pollSeconds).toBe(5);
    expect(forNew.number).toBeGreaterThanOrEqual(10);
    expect(forNew.number).toBeLessThanOrEqual(99);

    expect(await requestRows()).toHaveLength(3);
    const mails = await outboxRows();
    expect(mails.map((mail) => mail.mailCase)).toEqual([
      "create",
      "connect",
      "closed",
    ]);
  });

  it("given invite_only and a new address, sends a mail without a link, and the agent sees pending then expired", async () => {
    await setPolicy("invite_only");
    const started = await start(NEW_EMAIL);
    const [mail] = await outboxRows();
    expect(mail?.mailCase).toBe("closed");
    expect(mail?.url).toBeUndefined();

    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "pending" });
    clock = new Date(T0.getTime() + 16 * 60_000);
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "expired" });
  });

  it("given the switch off, refuses every address with the same sentence and sends nothing", async () => {
    await writeSettings(pool, ring, [
      { key: "auth.agentSignIn", value: "off" },
    ]);
    for (const email of [NEW_EMAIL, OWNER_EMAIL]) {
      await expect(start(email)).rejects.toMatchObject({
        reason: "off",
        message: AGENT_SIGN_IN_OFF_MESSAGE,
      });
    }
    expect(await outboxRows()).toEqual([]);
    expect(await requestRows()).toEqual([]);
  });

  it("given an instance that cannot send mail, refuses and sends nothing", async () => {
    await expect(
      startAgentSignIn(deps({ canSendMail: async () => false }), {
        email: NEW_EMAIL,
        clientName: "Claude Desktop",
        holder: SESSION_A,
        callerAddress: "203.0.113.10",
      }),
    ).rejects.toMatchObject({ reason: "no_mail" });
    expect(await outboxRows()).toEqual([]);
  });

  it("given five starts from one caller address in an hour, refuses the sixth with the limit sentence and sends nothing", async () => {
    for (let index = 0; index < 5; index += 1) {
      await start(`person${index}@example.org`, {
        session: `session-${index}-0123456789abcdef0123456789abcdef`,
      });
    }
    const refused = start("person5@example.org", {
      session: "session-5-0123456789abcdef0123456789abcdef",
    });
    await expect(refused).rejects.toBeInstanceOf(AgentSignInRefused);
    await expect(refused).rejects.toMatchObject({
      reason: "limit",
      message: expect.stringMatching(
        /^Too many sign-in requests\. Try again in \d+ minutes\.$/,
      ),
    });
    expect(await outboxRows()).toHaveLength(5);
  });

  it("given three open requests for one address, refuses a fourth the same way", async () => {
    for (let index = 0; index < 3; index += 1) {
      await start(NEW_EMAIL, {
        session: `session-${index}-0123456789abcdef0123456789abcdef`,
        caller: `203.0.113.${index + 20}`,
      });
    }
    await expect(
      start(NEW_EMAIL, {
        session: "session-9-0123456789abcdef0123456789abcdef",
        caller: "203.0.113.99",
      }),
    ).rejects.toMatchObject({ reason: "limit" });
    expect(await outboxRows()).toHaveLength(3);
  });

  it("writes no address in the clear into the request row or any audit payload", async () => {
    await start(NEW_EMAIL);
    await start(OWNER_EMAIL, { session: SESSION_B });
    const wb = await workerDb();
    const audit = await wb.admin.query<{ action: string; payload: unknown }>(
      "select action, payload from instance_audit_events where action like 'agent_sign_in.%'",
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      "agent_sign_in.started",
      "agent_sign_in.started",
    ]);
    const rows = await wb.admin.query("select * from agent_sign_in_requests");
    const text = JSON.stringify([audit.rows, rows.rows]);
    expect(text).not.toContain(NEW_EMAIL);
    expect(text).not.toContain(OWNER_EMAIL);
  });
});

describe("status and cancel", () => {
  it("answers a request from another session as an unknown one", async () => {
    const started = await start(NEW_EMAIL);
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_B,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "expired" });
  });

  it("tells a poll sooner than the interval to slow down", async () => {
    const started = await start(NEW_EMAIL);
    const poll = () =>
      agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      });
    expect(await poll()).toEqual({ state: "pending" });
    clock = new Date(T0.getTime() + 2_000);
    expect(await poll()).toEqual({ state: "slow_down" });
    clock = new Date(T0.getTime() + 6_000);
    expect(await poll()).toEqual({ state: "pending" });
  });

  it("cancels a pending request this session started, and the link then says used", async () => {
    const started = await start(NEW_EMAIL);
    expect(
      await cancelAgentSignIn(deps(), {
        holder: SESSION_B,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "expired" });
    expect(
      await cancelAgentSignIn(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "cancelled" });
    const decided = await decideAgentSignIn(deps(), {
      link: await linkFromMail(),
      decision: { kind: "approve", number: started.number },
    });
    expect(decided).toEqual({ outcome: "used" });
  });
});

describe("decide", () => {
  it("approves with the right number, and the agent's poll then answers approved", async () => {
    const started = await start(NEW_EMAIL);
    expect(
      await decideAgentSignIn(deps(), {
        link: await linkFromMail(),
        decision: { kind: "approve", number: started.number },
      }),
    ).toEqual({ outcome: "approved" });
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "approved", requestId: started.requestId });
    // A spent link does nothing.
    expect(
      await decideAgentSignIn(deps(), {
        link: await linkFromMail(),
        decision: { kind: "approve", number: started.number },
      }),
    ).toEqual({ outcome: "used" });
  });

  it("approves an existing account for its one workspace", async () => {
    const started = await start(OWNER_EMAIL);
    expect(
      await decideAgentSignIn(deps(), {
        link: await linkFromMail(),
        decision: { kind: "approve", number: started.number },
      }),
    ).toEqual({ outcome: "approved" });
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      workspace_id: string | null;
      approved_user_id: string | null;
    }>("select workspace_id, approved_user_id from agent_sign_in_requests");
    expect(rows[0]?.approved_user_id).toBe(OWNER);
    expect(rows[0]?.workspace_id).not.toBeNull();
  });

  it("refuses after three wrong numbers and spends the link", async () => {
    const started = await start(NEW_EMAIL);
    const link = await linkFromMail();
    const wrong = started.number === 10 ? 11 : 10;
    const decide = () =>
      decideAgentSignIn(deps(), {
        link,
        decision: { kind: "approve", number: wrong },
      });
    expect(await decide()).toEqual({ outcome: "wrong_number", triesLeft: 2 });
    expect(await decide()).toEqual({ outcome: "wrong_number", triesLeft: 1 });
    expect(await decide()).toEqual({ outcome: "refused" });
    expect(
      await decideAgentSignIn(deps(), {
        link,
        decision: { kind: "approve", number: started.number },
      }),
    ).toEqual({ outcome: "used" });
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "refused" });
  });

  it("given This was not me, refuses, and the agent sees refused", async () => {
    const started = await start(NEW_EMAIL);
    expect(
      await decideAgentSignIn(deps(), {
        link: await linkFromMail(),
        decision: { kind: "refuse" },
      }),
    ).toEqual({ outcome: "refused" });
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "refused" });
  });

  it("given an approved request never collected, expires after collectMinutes", async () => {
    const started = await start(NEW_EMAIL);
    await decideAgentSignIn(deps(), {
      link: await linkFromMail(),
      decision: { kind: "approve", number: started.number },
    });
    clock = new Date(T0.getTime() + 16 * 60_000);
    expect(
      await agentSignInStatus(deps(), {
        holder: SESSION_A,
        requestId: started.requestId,
      }),
    ).toEqual({ state: "expired" });
    const wb = await workerDb();
    const accounts = await wb.admin.query(
      "select 1 from users where email = $1",
      [NEW_EMAIL],
    );
    expect(accounts.rowCount).toBe(0);
  });

  it("given an account with a second factor, the link cannot approve it", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update users set two_factor_enabled = true where id = $1",
      [OWNER],
    );
    const started = await start(OWNER_EMAIL);
    expect(
      await decideAgentSignIn(deps(), {
        link: await linkFromMail(),
        decision: { kind: "approve", number: started.number },
      }),
    ).toEqual({ outcome: "blocked", reason: "second_factor" });
  });

  it("given one of several workspaces requires a second factor, that one is neither offered nor approvable", async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ id: string }>(
      "select id from workspaces order by created_at limit 1",
    );
    const guarded = (rows[0] as { id: string }).id;
    await wb.admin.query(
      `update workspaces set settings = settings || '{"requireSecondFactor": true}'::jsonb where id = $1`,
      [guarded],
    );
    // A workspace of their own that asks for nothing. Anybody can make one,
    // so it must not open the one that does.
    const other = await wb.admin.query<{ id: string }>(
      "insert into workspaces (id, name, slug) values (gen_random_uuid(), 'Side', 'side') returning id",
    );
    const side = (other.rows[0] as { id: string }).id;
    await wb.admin.query(
      `insert into workspace_members (id, workspace_id, user_id, name, kind, status)
       values (gen_random_uuid(), $1, $2, 'Amara', 'human', 'active')`,
      [side, OWNER],
    );

    const started = await start(OWNER_EMAIL);
    const link = await linkFromMail();
    const view = await viewAgentSignInRequest(deps(), { link });
    expect(view).toMatchObject({
      state: "open",
      workspaces: [{ id: side, name: "Side" }],
    });
    await expect(
      decideAgentSignIn(deps(), {
        link,
        decision: {
          kind: "approve",
          number: started.number,
          workspaceId: guarded,
        },
      }),
    ).resolves.toEqual({ outcome: "choose_workspace" });
    await expect(
      decideAgentSignIn(deps(), {
        link,
        decision: { kind: "approve", number: started.number },
      }),
    ).resolves.toEqual({ outcome: "approved" });
  });
});

describe("the mail", () => {
  it("is sent with the link, the number guard and the scopes, and never with a password", async () => {
    await start(NEW_EMAIL);
    const [payload] = await outboxRows();
    const sent: { to: string; subject: string; text: string }[] = [];
    await dispatchOutbox(
      {
        topic: AGENT_SIGN_IN_MAIL_TOPIC,
        payload: payload as Record<string, unknown>,
        idempotencyKey: "k",
        attempts: 1,
      },
      {
        pool,
        baseUrl: BASE_URL,
        instanceName: "Northwind OKR",
        sendMail: async (message) => {
          sent.push(message);
        },
      },
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(NEW_EMAIL);
    expect(sent[0]?.subject).toBe("Approve your AI agent on Northwind OKR");
    expect(sent[0]?.text).toContain("/agent-approval?k=");
    expect(sent[0]?.text).toContain("calls itself Claude Desktop");
    expect(sent[0]?.text).toContain("Your agent will show you a number");
    expect(sent[0]?.text).toContain("Read anything you can read");
  });
});

describe("view, the approval page's GET (S4)", () => {
  it("shows a new address what will be made, and changes nothing", async () => {
    await startAgentSignIn(deps(), {
      email: NEW_EMAIL,
      name: "Priya Shah",
      workspaceName: "Acme",
      clientName: "Claude Desktop",
      holder: SESSION_A,
      callerAddress: "203.0.113.10",
    });
    const link = await linkFromMail();
    const wb = await workerDb();
    const before = await wb.admin.query(
      "select updated_at, wrong_numbers, last_polled_at from agent_sign_in_requests",
    );

    const view = await viewAgentSignInRequest(deps(), { link });

    expect(view).toMatchObject({
      state: "open",
      clientName: "Claude Desktop",
      email: NEW_EMAIL,
      mailCase: "create",
      workspaces: [],
      name: "Priya Shah",
      workspaceName: "Acme",
      scopes: ["read", "write"],
      triesLeft: 3,
    });
    const after = await wb.admin.query(
      "select updated_at, wrong_numbers, last_polled_at from agent_sign_in_requests",
    );
    expect(after.rows).toEqual(before.rows);
  });

  it("lists an account's workspaces by name, and counts down wrong numbers", async () => {
    const started = await start(OWNER_EMAIL);
    const link = await linkFromMail();
    await decideAgentSignIn(deps(), {
      link,
      decision: { kind: "approve", number: started.number === 99 ? 98 : 99 },
    });

    const view = await viewAgentSignInRequest(deps(), { link });

    expect(view.state).toBe("open");
    if (view.state === "open") {
      expect(view.mailCase).toBe("connect");
      expect(view.workspaces).toHaveLength(1);
      expect(view.workspaces[0]?.name).not.toBe("");
      expect(view.triesLeft).toBe(2);
    }
  });

  it("explains D18 for an account with a second factor", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update users set two_factor_enabled = true where id = $1",
      [OWNER],
    );
    await start(OWNER_EMAIL);
    expect(
      await viewAgentSignInRequest(deps(), { link: await linkFromMail() }),
    ).toEqual({ state: "blocked", reason: "second_factor" });
  });

  it("answers used once decided, and expired for an unknown or late link", async () => {
    await start(NEW_EMAIL);
    const link = await linkFromMail();
    expect(
      await viewAgentSignInRequest(deps(), { link: "x".repeat(40) }),
    ).toEqual({ state: "expired" });
    clock = new Date(T0.getTime() + 16 * 60_000);
    expect(await viewAgentSignInRequest(deps(), { link })).toEqual({
      state: "expired",
    });
    clock = T0;
    await decideAgentSignIn(deps(), { link, decision: { kind: "refuse" } });
    expect(await viewAgentSignInRequest(deps(), { link })).toEqual({
      state: "used",
    });
  });

  it.each([
    "closed",
    "cannot",
    "workspace_full",
    "workspace_full_inviter",
    "workspace_limit",
  ] as const)(
    "asks for no approval when there is none to give: %s",
    (mailCase) => {
      const mail = agentSignInMail({
        instanceName: "Northwind OKR",
        locale: "en",
        baseUrl: BASE_URL,
        to: NEW_EMAIL,
        mailCase,
        clientName: "Claude Desktop",
        at: new Date("2026-12-28T02:00:00Z"),
        scopes: ["read"],
        workspaceName: "Northwind",
        invitee: NEW_EMAIL,
        linkMinutes: 15,
      });
      expect(mail.subject).toBe("About a sign-in request on Northwind OKR");
      expect(mail.html).not.toContain("waiting for you to approve");
      expect(mail.text).not.toContain("/agent-approval");
    },
  );
});
