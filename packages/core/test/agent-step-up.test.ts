import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { dispatchTool } from "../src/api/mcp/dispatch.ts";
import {
  type AgentTokenPrincipal,
  resolveSessionPrincipal,
} from "../src/api/mcp/principal.ts";
import { recordSessionFor } from "../src/api/mcp/sessions.ts";
import {
  type AgentSignInCompletionDeps,
  AgentSignInRefused,
  agentSignInStatus,
  decideAgentSignIn,
  pollAgentSignIn,
  startAgentSignIn,
  startAgentStepUp,
  viewAgentSignInRequest,
} from "../src/auth/agent-sign-in.ts";
import { createAuth } from "../src/auth/auth.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../src/mail/agent-sign-in.ts";
import { writeSettings } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Scope step-up (docs/design/agent-sign-up.md §14 and §17 T5, plan 0.12.0
 * T5): a session bound to an agent token asks for more, the person approves
 * on the same page as a sign-in, and that session alone holds the wider
 * scopes for `stepUpMinutes`. The token never changes.
 */

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const OWNER = "owner-0000-agent-step-up";
const OWNER_EMAIL = "amara@example.com";
const T0 = new Date("2027-01-04T09:00:00Z");
const SESSION = "session-s-0123456789abcdef0123456789abcdef";
const OTHER_SESSION = "session-o-0123456789abcdef0123456789abcdef";
const MINUTE = 60_000;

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
let workspaceId: string;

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

async function lastMail(): Promise<Record<string, unknown>> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    payload: Record<string, unknown>;
  }>(
    "select payload from outbox where topic = $1 order by created_at desc limit 1",
    [AGENT_SIGN_IN_MAIL_TOPIC],
  );
  return rows[0]?.payload ?? {};
}

async function linkFromLastMail(): Promise<string> {
  return new URL(String((await lastMail()).url)).searchParams.get(
    "k",
  ) as string;
}

/** Signs the owner's agent in through a request, read and write. */
async function signedIn(): Promise<void> {
  const started = await startAgentSignIn(deps(), {
    email: OWNER_EMAIL,
    clientName: "Claude Desktop",
    holder: SESSION,
    callerAddress: "203.0.113.10",
  });
  await decideAgentSignIn(deps(), {
    link: await linkFromLastMail(),
    decision: { kind: "approve", number: started.number },
  });
  const answer = await pollAgentSignIn(deps(), {
    holder: SESSION,
    requestId: started.requestId,
  });
  expect(answer.state).toBe("signed_in");
}

async function principal(session = SESSION): Promise<AgentTokenPrincipal> {
  const resolved = await resolveSessionPrincipal(pool, {
    sessionId: session,
    idleHours: 24,
    now: clock,
  });
  if (resolved.kind !== "ok") {
    throw new Error(`expected a principal, got ${resolved.kind}`);
  }
  return resolved;
}

const stepUp = (scopes = ["read", "write", "destructive"] as const) =>
  startAgentStepUp(deps(), {
    holder: SESSION,
    principal: {
      workspaceId,
      userId: OWNER,
      tokenScopes: ["read", "write"],
    },
    scopes: [...scopes],
    clientName: "Claude Desktop",
    callerAddress: "203.0.113.10",
  });

/** Steps up and approves, and returns the request id. */
async function steppedUp(): Promise<string> {
  const started = await stepUp();
  const decided = await decideAgentSignIn(deps(), {
    link: await linkFromLastMail(),
    decision: { kind: "approve", number: started.number },
  });
  expect(decided).toEqual({ outcome: "approved" });
  return started.requestId;
}

let cycleId: string;

const asOwner = () => ({
  pool,
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

async function goal(): Promise<string> {
  const created = (await callAction(asOwner(), "goals.create", {
    title: "Grow revenue in the north region",
    cycleId,
    level: "company",
  } as never)) as { id: string };
  return created.id;
}

/** A pending agent proposal, as a custom agent would raise it. */
async function proposal(goalId: string): Promise<string> {
  const wb = await workerDb();
  const { rows: runs } = await wb.admin.query<{ id: string }>(
    `insert into agent_runs (id, workspace_id, agent_id, status, trigger)
     select gen_random_uuid(), $1, id, 'completed', 'manual'
       from agents where workspace_id = $1 and kind = 'champion'
     returning id`,
    [workspaceId],
  );
  const { rows } = await wb.admin.query<{ id: string }>(
    `insert into proposed_changes
       (id, workspace_id, run_id, action, payload, subject_type, subject_id, status)
     values (gen_random_uuid(), $1, $2, 'goals.delete', $3::jsonb, 'goal', $4, 'pending')
     returning id`,
    [workspaceId, runs[0]?.id, JSON.stringify({ id: goalId }), goalId],
  );
  return rows[0]?.id as string;
}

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
  workspaceId = (
    await provisionWorkspaceForUser(pool, { id: OWNER, name: "Amara" })
  ).workspaceId;
  await writeSettings(pool, ring, [
    { key: "registration.policy", value: "open" },
  ]);
  cycleId = (
    (await callAction(asOwner(), "cycles.current", {
      mode: "quarterly",
    } as never)) as { id: string }
  ).id;
  await signedIn();
  clock = new Date(T0.getTime() + MINUTE);
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("a signed-in session above its scopes", () => {
  it("is told the scope it lacks and to call account.startSignIn", async () => {
    const id = await goal();
    const held = await principal();
    expect(held.scopes).toEqual(["read", "write"]);
    const outcome = await dispatchTool(
      pool,
      { ...held, canStepUp: true },
      "goals.delete",
      { id },
    );
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toBe(
      "goals.delete needs the destructive scope. Call account.startSignIn with scopes read, write, destructive, and ask the person to approve.",
    );
  });
});

describe("asking for more", () => {
  it("mails the account's own address with the step-up case, and records the request against the session", async () => {
    const started = await stepUp();
    expect(started.pollSeconds).toBe(5);
    const mail = await lastMail();
    expect(mail).toMatchObject({
      to: OWNER_EMAIL,
      mailCase: "step_up",
      scopes: ["read", "write", "destructive"],
      stepUpMinutes: 60,
    });
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      purpose: string;
      target_session_id: string;
      workspace_id: string;
    }>(
      "select purpose, target_session_id, workspace_id from agent_sign_in_requests where id = $1",
      [started.requestId],
    );
    const session = await wb.admin.query<{ id: string }>(
      "select id from mcp_sessions",
    );
    expect(rows[0]).toEqual({
      purpose: "step_up",
      target_session_id: session.rows[0]?.id,
      workspace_id: workspaceId,
    });
  });

  it("refuses to ask for scopes the session already holds", async () => {
    await expect(stepUp(["read", "write"] as never)).rejects.toBeInstanceOf(
      AgentSignInRefused,
    );
  });

  it("shows the approval page the step-up, with the workspace and no picker", async () => {
    await stepUp();
    const view = await viewAgentSignInRequest(deps(), {
      link: await linkFromLastMail(),
    });
    expect(view).toMatchObject({
      state: "open",
      mailCase: "step_up",
      workspaces: [],
      stepUpWorkspace: expect.any(String),
      stepUpMinutes: 60,
      scopes: ["read", "write", "destructive"],
    });
  });
});

describe("a workspace that requires a second factor", () => {
  /** The session's workspace asks for one; a second workspace does not. */
  async function requireFactorHere(): Promise<void> {
    const wb = await workerDb();
    await wb.admin.query(
      `update workspaces set settings = settings || '{"requireSecondFactor": true}'::jsonb where id = $1`,
      [workspaceId],
    );
    await wb.admin.query(
      `with side as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Side', 'side') returning id
       )
       insert into workspace_members (id, workspace_id, user_id, name, kind, status)
       select gen_random_uuid(), id, $1, 'Amara', 'human', 'active' from side`,
      [OWNER],
    );
  }

  it("cannot be stepped up from a mailbox, whatever the person's other workspaces ask", async () => {
    await requireFactorHere();
    const started = await stepUp();
    await expect(
      decideAgentSignIn(deps(), {
        link: await linkFromLastMail(),
        decision: { kind: "approve", number: started.number },
      }),
    ).resolves.toEqual({ outcome: "blocked", reason: "second_factor" });
  });

  it("refuses at approval when the requirement arrived after the mail", async () => {
    const started = await stepUp();
    const link = await linkFromLastMail();
    await requireFactorHere();
    await expect(
      decideAgentSignIn(deps(), {
        link,
        decision: { kind: "approve", number: started.number },
      }),
    ).resolves.toEqual({ outcome: "blocked", reason: "second_factor" });
  });
});

describe("after approval", () => {
  it("holds destructive for 60 minutes on that session, deletes, and is refused again after", async () => {
    const requestId = await steppedUp();
    expect(
      await agentSignInStatus(deps(), { holder: SESSION, requestId }),
    ).toEqual({
      state: "stepped_up",
      scopes: ["read", "write", "destructive"],
      until: new Date(clock.getTime() + 60 * MINUTE).toISOString(),
    });

    const held = await principal();
    expect(held.scopes).toEqual(["read", "write", "destructive"]);
    const id = await goal();
    const deleted = await dispatchTool(
      pool,
      { ...held, canStepUp: true },
      "goals.delete",
      { id },
    );
    expect(deleted.isError).toBe(false);

    clock = new Date(clock.getTime() + 61 * MINUTE);
    const later = await principal();
    expect(later.scopes).toEqual(["read", "write"]);
    const another = await goal();
    const refused = await dispatchTool(
      pool,
      { ...later, canStepUp: true },
      "goals.delete",
      { id: another },
    );
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("needs the destructive scope");
  });

  it("leaves the token's own scopes alone, and another session with the same token cannot delete", async () => {
    await steppedUp();
    const wb = await workerDb();
    const token = await wb.admin.query<{ id: string; scopes: string[] }>(
      "select id, scopes from api_tokens where audience = 'mcp'",
    );
    expect(token.rows[0]?.scopes).toEqual(["read", "write"]);
    await recordSessionFor(pool, {
      workspaceId,
      apiTokenId: token.rows[0]?.id as string,
      sessionId: OTHER_SESSION,
      protocolVersion: "2025-06-18",
      now: clock,
    });
    expect((await principal(OTHER_SESSION)).scopes).toEqual(["read", "write"]);
  });

  it("writes the workspace audit row agent_sign_in.stepped_up, with no address", async () => {
    const requestId = await steppedUp();
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ payload: Record<string, unknown> }>(
      "select payload from audit_events where workspace_id = $1 and action = 'agent_sign_in.stepped_up'",
      [workspaceId],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.payload).toMatchObject({
      requestId,
      scopes: ["read", "write", "destructive"],
      channel: "mcp",
    });
    expect(JSON.stringify(rows)).not.toContain(OWNER_EMAIL);
  });

  it("a stepped-up session applies a destructive proposal, and without the step-up the ceiling refuses it", async () => {
    const held = await principal();
    const id = await goal();
    const proposalId = await proposal(id);
    const without = await dispatchTool(
      pool,
      { ...held, canStepUp: true },
      "proposals.apply",
      { id: proposalId },
    );
    expect(without.isError).toBe(true);
    expect(without.text).toContain("needs the destructive scope");
    expect(without.text).toContain("account.startSignIn");

    await steppedUp();
    const applied = await dispatchTool(
      pool,
      await principal(),
      "proposals.apply",
      { id: proposalId },
    );
    expect(applied.isError).toBe(false);
  });

  it("shows Admin, Agent connections the time it may delete until, and ending the connection ends it", async () => {
    await steppedUp();
    const listed = (await callAction(asOwner(), "connections.list", {
      state: "live",
    } as never)) as {
      items: { kind: string; id: string; stepUpUntil: string | null }[];
    };
    const token = listed.items.find((item) => item.kind === "token");
    expect(token?.stepUpUntil).toBe(
      new Date(clock.getTime() + 60 * MINUTE).toISOString(),
    );

    await callAction(asOwner(), "connections.revokeAsAdmin", {
      kind: "token",
      id: token?.id,
    } as never);
    const ended = await resolveSessionPrincipal(pool, {
      sessionId: SESSION,
      idleHours: 24,
      now: clock,
    });
    expect(ended.kind).toBe("rejected");
  });
});
