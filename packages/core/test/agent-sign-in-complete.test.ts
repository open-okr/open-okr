import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resolveApiToken } from "../src/api/tokens.ts";
import {
  type AgentSignInCompletionDeps,
  decideAgentSignIn,
  pollAgentSignIn,
  startAgentSignIn,
} from "../src/auth/agent-sign-in.ts";
import { createAuth } from "../src/auth/auth.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../src/mail/agent-sign-in.ts";
import { writeSettings } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Completing an approved agent sign-in (docs/design/agent-sign-up.md §17 S3,
 * plan 0.12.0 S3b): the first poll after approval creates or finds the
 * account, makes or finds the workspace, mints the token and binds the
 * session, once.
 */

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const OWNER = "owner-0000-agent-complete";
const OWNER_EMAIL = "amara@example.com";
const NEW_EMAIL = "newcomer@example.org";
const T0 = new Date("2027-01-04T09:00:00Z");
const SESSION = "session-a-0123456789abcdef0123456789abcdef";
const DAY = 86_400_000;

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
let auth: ReturnType<typeof createAuth>;

const deps = (): AgentSignInCompletionDeps => ({
  pool,
  ring,
  authSecret: SECRET,
  baseUrl: BASE_URL,
  limiter,
  now: () => clock,
  canSendMail: async () => true,
  auth,
});

async function linkFromLastMail(): Promise<string> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ payload: { url: string } }>(
    "select payload from outbox where topic = $1 order by created_at desc limit 1",
    [AGENT_SIGN_IN_MAIL_TOPIC],
  );
  return new URL(rows[0]?.payload.url as string).searchParams.get(
    "k",
  ) as string;
}

/** Starts and approves a request, and returns its id. */
async function approved(
  email: string,
  session = SESSION,
  extra: { name?: string; workspaceName?: string } = {},
): Promise<string> {
  const started = await startAgentSignIn(deps(), {
    email,
    clientName: "Claude Desktop",
    holder: session,
    callerAddress: "203.0.113.10",
    ...extra,
  });
  const decided = await decideAgentSignIn(deps(), {
    link: await linkFromLastMail(),
    decision: { kind: "approve", number: started.number },
  });
  expect(decided).toEqual({ outcome: "approved" });
  return started.requestId;
}

const poll = (requestId: string, session = SESSION) =>
  pollAgentSignIn(deps(), { holder: session, requestId });

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  pool = wb.appPool;
  clock = T0;
  limiter = memoryLimiter();
  auth = createAuth({
    pool,
    secret: SECRET,
    baseUrl: BASE_URL,
    rateLimit: { enabled: false },
    canSendMail: true,
  });
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, 'Amara', $2)",
    [OWNER, OWNER_EMAIL],
  );
  await provisionWorkspaceForUser(pool, { id: OWNER, name: "Amara" });
  await writeSettings(pool, ring, [
    { key: "registration.policy", value: "open" },
  ]);
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("completing a new account", () => {
  it("makes a verified account with a password nobody was given, its workspace by the after hook, an mcp token for a year and 90 days unused, and binds the session", async () => {
    const requestId = await approved(NEW_EMAIL, SESSION, {
      name: "Priya Shah",
      workspaceName: "Acme",
    });
    const answer = await poll(requestId);
    expect(answer).toMatchObject({
      state: "signed_in",
      scopes: ["read", "write"],
      workspace: "Acme",
      member: "Priya Shah",
      newWorkspace: true,
    });
    if (answer.state !== "signed_in") {
      throw new Error("not signed in");
    }
    expect(new Date(answer.tokenExpiresAt).getTime()).toBe(
      T0.getTime() + 365 * DAY,
    );

    const wb = await workerDb();
    const account = await wb.admin.query<{
      id: string;
      email_verified: boolean;
    }>("select id, email_verified from users where email = $1", [NEW_EMAIL]);
    expect(account.rows[0]?.email_verified).toBe(true);
    const userId = account.rows[0]?.id as string;
    const credential = await wb.admin.query(
      "select 1 from accounts where user_id = $1 and provider_id = 'credential' and password is not null",
      [userId],
    );
    expect(credential.rowCount).toBe(1);

    const token = await wb.admin.query<{
      audience: string;
      unused_expiry_days: number;
      id: string;
      workspace_id: string;
    }>("select id, audience, unused_expiry_days, workspace_id from api_tokens");
    const minted = token.rows.find((row) => row.audience === "mcp");
    expect(minted?.unused_expiry_days).toBe(90);
    const session = await wb.admin.query<{
      api_token_id: string;
      grant_id: string | null;
    }>("select api_token_id, grant_id from mcp_sessions");
    expect(session.rows).toEqual([
      { api_token_id: minted?.id, grant_id: null },
    ]);
    const audit = await wb.admin.query<{ payload: Record<string, unknown> }>(
      "select payload from audit_events where action = 'agent_sign_in.completed'",
    );
    expect(audit.rows[0]?.payload).toMatchObject({
      newAccount: true,
      newWorkspace: true,
      channel: "mcp",
    });
    expect(JSON.stringify(audit.rows)).not.toContain(NEW_EMAIL);

    // Collected once.
    clock = new Date(T0.getTime() + 10_000);
    expect(await poll(requestId)).toEqual({ state: "expired" });
  });

  it("given two polls racing, mints one token", async () => {
    const requestId = await approved(NEW_EMAIL);
    const answers = await Promise.all([poll(requestId), poll(requestId)]);
    expect(
      answers.filter((answer) => answer.state === "signed_in"),
    ).toHaveLength(1);
    const wb = await workerDb();
    const tokens = await wb.admin.query(
      "select 1 from api_tokens where audience = 'mcp'",
    );
    expect(tokens.rowCount).toBe(1);
  });

  it("given the policy changed to invite_only after approval, refuses and makes no account", async () => {
    const requestId = await approved(NEW_EMAIL);
    await writeSettings(pool, ring, [
      { key: "registration.policy", value: "invite_only" },
    ]);
    expect(await poll(requestId)).toEqual({ state: "refused" });
    const wb = await workerDb();
    const account = await wb.admin.query(
      "select 1 from users where email = $1",
      [NEW_EMAIL],
    );
    expect(account.rowCount).toBe(0);
  });

  it("given newWorkspacesPerHour reached, refuses and tells the person by mail", async () => {
    await writeSettings(pool, ring, [
      { key: "auth.agentSignIn.newWorkspacesPerHour", value: 1 },
    ]);
    const first = await approved(NEW_EMAIL);
    expect(await poll(first)).toMatchObject({ state: "signed_in" });

    const other = "session-b-0123456789abcdef0123456789abcdef";
    const second = await approved("second@example.org", other);
    expect(await poll(second, other)).toEqual({ state: "refused" });
    const wb = await workerDb();
    const mails = await wb.admin.query<{ payload: { mailCase: string } }>(
      "select payload from outbox where topic = $1",
      [AGENT_SIGN_IN_MAIL_TOPIC],
    );
    expect(mails.rows.map((row) => row.payload.mailCase)).toContain(
      "workspace_limit",
    );
    const account = await wb.admin.query(
      "select 1 from users where email = 'second@example.org'",
    );
    expect(account.rowCount).toBe(0);
  });
});

describe("completing an existing account", () => {
  it("signs in to its workspace and makes nothing new", async () => {
    const requestId = await approved(OWNER_EMAIL);
    expect(await poll(requestId)).toMatchObject({
      state: "signed_in",
      member: "Amara",
      newWorkspace: false,
    });
    const wb = await workerDb();
    const workspaces = await wb.admin.query("select 1 from workspaces");
    expect(workspaces.rowCount).toBe(1);
  });
});

describe("a token from an agent sign-in", () => {
  it("is refused as expired after 90 days unused, and works before", async () => {
    const requestId = await approved(NEW_EMAIL);
    const answer = await poll(requestId);
    if (answer.state !== "signed_in") {
      throw new Error("not signed in");
    }
    const at = (days: number) =>
      resolveApiToken(pool, {
        raw: answer.token,
        audience: "mcp",
        now: new Date(T0.getTime() + days * DAY),
      });
    expect((await at(89)).kind).toBe("ok");
    expect(await at(91)).toEqual({ kind: "rejected", reason: "expired" });
  });
});
