import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import {
  type ConsentOAuthParams,
  pollConsentSignIn,
  startConsentSignIn,
} from "../src/auth/agent-consent-sign-in.ts";
import {
  type AgentSignInCompletionDeps,
  decideAgentSignIn,
  pollAgentSignIn,
} from "../src/auth/agent-sign-in.ts";
import { createAuth } from "../src/auth/auth.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../src/mail/agent-sign-in.ts";
import { writeSettings } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The consent screen signs in by email (docs/design/agent-sign-up.md §13 and
 * §17 S7, plan 0.12.0 S7): the same request with origin `consent_screen`, a
 * browser cookie as its holder, and completion that issues an authorisation
 * code rather than an agent token.
 */

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const OWNER = "owner-0000-agent-consent";
const OWNER_EMAIL = "amara@example.com";
const NEW_EMAIL = "newcomer@example.org";
const T0 = new Date("2027-01-04T09:00:00Z");
/** The waiting browser's cookie. Only its digest is stored. */
const COOKIE = "cookie-a-0123456789abcdef0123456789abcdef";

/** The command line's built-in client, which accepts a loopback redirect. */
const OAUTH: ConsentOAuthParams = {
  clientId: "openokr-cli",
  redirectUri: "http://127.0.0.1:7788/callback",
  codeChallenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  codeChallengeMethod: "S256",
  scope: "read write",
  state: "client-state-1",
  resource: "",
};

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

const start = (email: string, oauth: ConsentOAuthParams = OAUTH) =>
  startConsentSignIn(deps(), {
    email,
    oauth,
    holder: COOKIE,
    callerAddress: "203.0.113.20",
    issuer: BASE_URL,
  });

const poll = (requestId: string, oauth: ConsentOAuthParams = OAUTH) =>
  pollConsentSignIn(deps(), {
    holder: COOKIE,
    requestId,
    oauth,
    issuer: BASE_URL,
  });

async function admin() {
  return (await workerDb()).admin;
}

async function linkFromLastMail(): Promise<string> {
  const { rows } = await (await admin()).query<{
    payload: { url: string };
  }>(
    "select payload from outbox where topic = $1 order by created_at desc limit 1",
    [AGENT_SIGN_IN_MAIL_TOPIC],
  );
  return new URL(rows[0]?.payload.url as string).searchParams.get(
    "k",
  ) as string;
}

/** Starts a consent screen request and approves it on the page. */
async function approved(email: string): Promise<string> {
  const started = await start(email);
  if (started.kind !== "started") {
    throw new Error(`not started: ${started.kind}`);
  }
  const decided = await decideAgentSignIn(deps(), {
    link: await linkFromLastMail(),
    decision: { kind: "approve", number: started.number },
  });
  expect(decided).toEqual({ outcome: "approved" });
  return started.requestId;
}

const count = async (sql: string, values: unknown[] = []) =>
  Number(
    (await (await admin()).query<{ n: string }>(sql, values)).rows[0]?.n ?? 0,
  );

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
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("start", () => {
  it("writes one request marked consent_screen, holding the authorize parameters and the client's own name, and one mail", async () => {
    const started = await start(OWNER_EMAIL);
    expect(started.kind).toBe("started");

    const { rows } = await (await admin()).query<{
      origin: string;
      oauth_params: Record<string, string>;
      requested_scopes: string[];
      client_name: string;
    }>(
      "select origin, oauth_params, requested_scopes, client_name from agent_sign_in_requests",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.origin).toBe("consent_screen");
    expect(rows[0]?.oauth_params).toEqual({ ...OAUTH });
    expect(rows[0]?.requested_scopes).toEqual(["read", "write"]);
    expect(rows[0]?.client_name).not.toBe("");
    expect(
      await count("select count(*) as n from outbox where topic = $1", [
        AGENT_SIGN_IN_MAIL_TOPIC,
      ]),
    ).toBe(1);
  });

  it("refuses an authorize request the consent screen would refuse, and writes nothing", async () => {
    const started = await start(OWNER_EMAIL, {
      ...OAUTH,
      clientId: "a-client-nobody-registered",
    });
    expect(started.kind).toBe("invalid");
    expect(
      await count("select count(*) as n from agent_sign_in_requests"),
    ).toBe(0);
  });
});

describe("completion", () => {
  it("issues a code for an existing account once approved, with no agent token, no MCP session and no browser session", async () => {
    const requestId = await approved(OWNER_EMAIL);

    const issued = await poll(requestId);
    expect(issued.state).toBe("issued");
    expect(issued.state === "issued" ? issued.code : "").not.toBe("");

    expect(
      await count(
        "select count(*) as n from oauth_grants g join workspace_members m on m.id = g.member_id where m.user_id = $1",
        [OWNER],
      ),
    ).toBe(1);
    expect(await count("select count(*) as n from oauth_codes")).toBe(1);
    expect(await count("select count(*) as n from api_tokens")).toBe(0);
    expect(await count("select count(*) as n from mcp_sessions")).toBe(0);
    expect(await count("select count(*) as n from sessions")).toBe(0);

    // Issued once.
    clock = new Date(T0.getTime() + 6_000);
    expect(await poll(requestId)).toEqual({ state: "expired" });
    expect(await count("select count(*) as n from oauth_codes")).toBe(1);
  });

  it("issues no code when the waiting tab's parameters changed, and leaves the request for the tab that holds the real ones", async () => {
    const requestId = await approved(OWNER_EMAIL);

    for (const changed of [
      { ...OAUTH, redirectUri: "http://127.0.0.1:9999/elsewhere" },
      { ...OAUTH, codeChallenge: "another-challenge-of-the-same-length-xx" },
      { ...OAUTH, scope: "read write destructive" },
    ]) {
      clock = new Date(clock.getTime() + 6_000);
      expect(await poll(requestId, changed)).toEqual({ state: "refused" });
    }
    expect(await count("select count(*) as n from oauth_codes")).toBe(0);

    clock = new Date(clock.getTime() + 6_000);
    expect((await poll(requestId)).state).toBe("issued");
  });

  it("is never collected by an agent poll, even with the same holder", async () => {
    const requestId = await approved(OWNER_EMAIL);
    const answer = await pollAgentSignIn(deps(), {
      holder: COOKIE,
      requestId,
    });
    expect(answer).toEqual({ state: "expired" });
    expect(await count("select count(*) as n from api_tokens")).toBe(0);
    // Still there for the browser that started it.
    clock = new Date(T0.getTime() + 6_000);
    expect((await poll(requestId)).state).toBe("issued");
  });

  it("makes a new person's verified account and workspace, then the code, and signs nobody in", async () => {
    const requestId = await approved(NEW_EMAIL);
    expect((await poll(requestId)).state).toBe("issued");

    const { rows } = await (await admin()).query<{
      id: string;
      email_verified: boolean;
    }>("select id, email_verified from users where email = $1", [NEW_EMAIL]);
    expect(rows[0]?.email_verified).toBe(true);
    expect(
      await count(
        "select count(*) as n from oauth_grants g join workspace_members m on m.id = g.member_id where m.user_id = $1",
        [rows[0]?.id],
      ),
    ).toBe(1);
    expect(await count("select count(*) as n from sessions")).toBe(0);
  });

  it("stays pending until approved, and a request from another browser reads as expired", async () => {
    const started = await start(OWNER_EMAIL);
    const requestId = started.kind === "started" ? started.requestId : "";
    expect(await poll(requestId)).toEqual({ state: "pending" });
    expect(
      await pollConsentSignIn(deps(), {
        holder: "cookie-b-0123456789abcdef0123456789abcdef",
        requestId,
        oauth: OAUTH,
        issuer: BASE_URL,
      }),
    ).toEqual({ state: "expired" });
  });
});

/**
 * An open personal invitation for the address makes it a join (§4 row 2,
 * §11, §13 "As built"): the person joins the inviting workspace, as on the
 * agent path, and the code's grant names that workspace.
 */
describe("an invited address", () => {
  const invite = (email: string) =>
    callAction(
      { pool, workspaceId, actor: { kind: "human" as const, userId: OWNER } },
      "invitations.createPersonalLink",
      { email },
    );

  const grantWorkspaces = async (email: string) =>
    (
      await (
        await admin()
      ).query<{ workspace_id: string }>(
        `select g.workspace_id from oauth_grants g
           join workspace_members m on m.id = g.member_id
           join users u on u.id = m.user_id
          where lower(u.email) = $1`,
        [email],
      )
    ).rows.map((row) => row.workspace_id);

  const membershipsOf = async (email: string) =>
    (
      await (
        await admin()
      ).query<{ workspace_id: string; status: string }>(
        `select m.workspace_id, m.status from workspace_members m
           join users u on u.id = m.user_id
          where lower(u.email) = $1 and m.deleted_at is null`,
        [email],
      )
    ).rows;

  const invitationUsed = async (email: string) =>
    (
      await (
        await admin()
      ).query<{ used: boolean }>(
        "select member_id is not null as used from invite_links where lower(email) = $1",
        [email],
      )
    ).rows.map((row) => row.used);

  it("joins a new person to the inviting workspace, makes no workspace of their own, and the grant names the inviting one", async () => {
    await invite(NEW_EMAIL);
    const requestId = await approved(NEW_EMAIL);

    expect((await poll(requestId)).state).toBe("issued");
    expect(await membershipsOf(NEW_EMAIL)).toEqual([
      { workspace_id: workspaceId, status: "active" },
    ]);
    expect(await count("select count(*) as n from workspaces")).toBe(1);
    expect(await invitationUsed(NEW_EMAIL)).toEqual([true]);
    expect(await grantWorkspaces(NEW_EMAIL)).toEqual([workspaceId]);
    expect(await count("select count(*) as n from sessions")).toBe(0);
    expect(await count("select count(*) as n from api_tokens")).toBe(0);
  });

  it("joins an existing account that has no active membership", async () => {
    await (await admin()).query(
      "insert into users (id, name, email, email_verified) values ('user-without-workspace', 'Kofi', $1, true)",
      [NEW_EMAIL],
    );
    await invite(NEW_EMAIL);
    const requestId = await approved(NEW_EMAIL);

    expect((await poll(requestId)).state).toBe("issued");
    expect(await membershipsOf(NEW_EMAIL)).toEqual([
      { workspace_id: workspaceId, status: "active" },
    ]);
    expect(await count("select count(*) as n from workspaces")).toBe(1);
    expect(await invitationUsed(NEW_EMAIL)).toEqual([true]);
    expect(await grantWorkspaces(NEW_EMAIL)).toEqual([workspaceId]);
  });

  it("refuses when the inviting workspace is full, issues no code, and tells the invited person and the inviter", async () => {
    await invite(NEW_EMAIL);
    const requestId = await approved(NEW_EMAIL);
    await (await admin()).query(
      "insert into tenants (workspace_id, state, region, seats) values ($1, 'active', 'local', 1)",
      [workspaceId],
    );

    expect(await poll(requestId)).toEqual({ state: "refused" });
    expect(await count("select count(*) as n from oauth_codes")).toBe(0);
    expect(
      await count("select count(*) as n from users where email = $1", [
        NEW_EMAIL,
      ]),
    ).toBe(0);
    const { rows } = await (await admin()).query<{
      payload: { to: string; mailCase: string };
    }>("select payload from outbox where topic = $1", [
      AGENT_SIGN_IN_MAIL_TOPIC,
    ]);
    const cases = rows.map((row) => [row.payload.mailCase, row.payload.to]);
    expect(cases).toContainEqual(["workspace_full", NEW_EMAIL]);
    expect(cases).toContainEqual(["workspace_full_inviter", OWNER_EMAIL]);
    expect(
      (
        await (
          await admin()
        ).query<{ refusal: string }>(
          "select refusal from agent_sign_in_requests where id = $1",
          [requestId],
        )
      ).rows[0]?.refusal,
    ).toBe("workspace_full");
  });

  it("connects an account that already has a workspace, as before, and leaves the invitation open", async () => {
    const OTHER = "user-with-own-workspace";
    await (await admin()).query(
      "insert into users (id, name, email, email_verified) values ($1, 'Kofi', $2, true)",
      [OTHER, NEW_EMAIL],
    );
    const own = (
      await provisionWorkspaceForUser(pool, { id: OTHER, name: "Kofi" })
    ).workspaceId;
    await invite(NEW_EMAIL);
    const requestId = await approved(NEW_EMAIL);

    expect((await poll(requestId)).state).toBe("issued");
    expect(await grantWorkspaces(NEW_EMAIL)).toEqual([own]);
    expect(await membershipsOf(NEW_EMAIL)).toEqual([
      { workspace_id: own, status: "active" },
    ]);
    expect(await invitationUsed(NEW_EMAIL)).toEqual([false]);
  });
});
