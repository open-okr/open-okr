import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import {
  type AgentSignInCompletionDeps,
  AgentSignInRefused,
  decideAgentSignIn,
  pollAgentSignIn,
  startAgentSignIn,
} from "../src/auth/agent-sign-in.ts";
import { createAuth } from "../src/auth/auth.ts";
import type { LimiterCache } from "../src/auth/limiter-storage.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../src/mail/agent-sign-in.ts";
import { invitationMail } from "../src/mail/mails.ts";
import { mailWords } from "../src/mail/words.ts";
import { writeSettings } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * An invited person joins from their own agent (docs/design/agent-sign-up.md
 * §11, §17 "S6, invitations", plan 0.12.0 S6).
 */

const BASE_URL = "http://localhost:3000";
const SECRET = "a-test-secret-of-sufficient-length-for-signing";
const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const OWNER = "owner-0000-agent-invite";
const OWNER_EMAIL = "amara@example.com";
const INVITED = "kofi@example.org";
const T0 = new Date("2027-01-04T09:00:00Z");
const SESSION = "session-i-0123456789abcdef0123456789abcdef";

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
let canSend = true;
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
  canSendMail: async () => canSend,
  auth,
});

const asOwner = () => ({
  pool,
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

async function invite(email = INVITED) {
  return callAction(asOwner(), "invitations.createPersonalLink", { email });
}

interface MailRow {
  readonly to: string;
  readonly mailCase: string;
  readonly url?: string;
  readonly workspaceName?: string;
  readonly invitee?: string;
}

async function agentMails(): Promise<MailRow[]> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ payload: MailRow }>(
    "select payload from outbox where topic = $1 order by created_at, id",
    [AGENT_SIGN_IN_MAIL_TOPIC],
  );
  return rows.map((row) => row.payload);
}

function linkOf(mail: MailRow | undefined): string {
  return new URL(mail?.url as string).searchParams.get("k") as string;
}

const start = (extra: { invitationToken?: string; name?: string } = {}) =>
  startAgentSignIn(deps(), {
    email: INVITED,
    clientName: "Claude Desktop",
    holder: SESSION,
    callerAddress: "203.0.113.20",
    ...extra,
  });

const poll = (requestId: string) =>
  pollAgentSignIn(deps(), { holder: SESSION, requestId });

async function membershipsOf(email: string) {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    workspace_id: string;
    status: string;
  }>(
    `select m.workspace_id, m.status from workspace_members m
       join users u on u.id = m.user_id
      where lower(u.email) = $1 and m.deleted_at is null`,
    [email],
  );
  return rows;
}

async function accountExists(email: string): Promise<boolean> {
  const wb = await workerDb();
  const { rowCount } = await wb.admin.query(
    "select 1 from users where lower(email) = $1",
    [email],
  );
  return (rowCount ?? 0) > 0;
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  pool = wb.appPool;
  clock = T0;
  canSend = true;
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
    { key: "registration.policy", value: "invite_only" },
  ]);
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("an invited address", () => {
  it("joins the inviting workspace through the invitation, and no other workspace is made", async () => {
    await invite();
    const started = await start({ name: "Kofi" });
    const [mail] = await agentMails();
    expect(mail?.mailCase).toBe("join");
    expect(mail?.url).toBeTruthy();

    const decided = await decideAgentSignIn(deps(), {
      link: linkOf(mail),
      decision: { kind: "approve", number: started.number },
    });
    expect(decided).toEqual({ outcome: "approved" });

    const signedIn = await poll(started.requestId);
    expect(signedIn).toMatchObject({
      state: "signed_in",
      newWorkspace: false,
      member: "Kofi",
    });
    const memberships = await membershipsOf(INVITED);
    expect(memberships).toEqual([
      { workspace_id: workspaceId, status: "active" },
    ]);

    // The invitation is used up, by the acceptance `invitations.acceptLink`
    // runs, with its audit row.
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ used: boolean }>(
      "select member_id is not null as used from invite_links where lower(email) = $1",
      [INVITED],
    );
    expect(rows).toEqual([{ used: true }]);
    const audit = await wb.admin.query(
      "select 1 from audit_events where workspace_id = $1 and action = 'invitations.acceptLink'",
      [workspaceId],
    );
    expect(audit.rowCount).toBe(1);
  });

  it("revoked before approval, is handled as any uninvited address under the policy", async () => {
    const link = await invite();
    await callAction(asOwner(), "invitations.revokeLink", { linkId: link.id });

    const started = await start();
    const [mail] = await agentMails();
    // invite_only: the closed mail, no link, and the agent sees pending.
    expect(mail?.mailCase).toBe("closed");
    expect(mail?.url).toBeUndefined();
    await expect(poll(started.requestId)).resolves.toEqual({
      state: "pending",
    });
    expect(await accountExists(INVITED)).toBe(false);
  });

  it("revoked between approval and completion, is refused under invite_only and nothing is made", async () => {
    const link = await invite();
    const started = await start();
    const [mail] = await agentMails();
    await decideAgentSignIn(deps(), {
      link: linkOf(mail),
      decision: { kind: "approve", number: started.number },
    });
    await callAction(asOwner(), "invitations.revokeLink", { linkId: link.id });

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await accountExists(INVITED)).toBe(false);
  });
});

describe("an invitation token (N6)", () => {
  it("joins with no mail and no page on an instance that cannot send mail", async () => {
    canSend = false;
    const link = await invite();
    const started = await start({ invitationToken: link.token });

    expect(await agentMails()).toEqual([]);
    await expect(poll(started.requestId)).resolves.toMatchObject({
      state: "signed_in",
      newWorkspace: false,
    });
    expect(await membershipsOf(INVITED)).toEqual([
      { workspace_id: workspaceId, status: "active" },
    ]);
  });

  it("ignores a shared workspace link", async () => {
    canSend = false;
    const shared = await callAction(
      asOwner(),
      "invitations.createWorkspaceLink",
      {},
    );
    await expect(
      start({ invitationToken: shared.token }),
    ).rejects.toBeInstanceOf(AgentSignInRefused);
    expect(await accountExists(INVITED)).toBe(false);
  });

  it("ignores a personal token issued to another address", async () => {
    canSend = false;
    const other = await invite("someone-else@example.org");
    await expect(
      start({ invitationToken: other.token }),
    ).rejects.toBeInstanceOf(AgentSignInRefused);
  });
});

/**
 * The invitation's raw token goes to whoever issued it
 * (`invitations.createPersonalLink` returns it), so it proves that somebody
 * was invited and never that the caller reads the invited mailbox. These are
 * what follows from that.
 */
describe("what an invitation token does not prove", () => {
  const RIVAL = "rival-0000-agent-invite";

  /** Another workspace on the same instance, whose owner issues invitations. */
  async function rivalWorkspace() {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ($1, 'Rival', 'rival@example.net')",
      [RIVAL],
    );
    const made = await provisionWorkspaceForUser(pool, {
      id: RIVAL,
      name: "Rival",
    });
    return {
      workspaceId: made.workspaceId,
      as: () => ({
        pool,
        workspaceId: made.workspaceId,
        actor: { kind: "human" as const, userId: RIVAL },
      }),
    };
  }

  async function tokensHeldBy(email: string): Promise<number> {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ held: string }>(
      `select count(*) as held from api_tokens t
         join workspace_members m on m.id = t.member_id
         join users u on u.id = m.user_id
        where lower(u.email) = $1`,
      [email],
    );
    return Number(rows[0]?.held);
  }

  it("never finishes through another workspace's invitation once its own is revoked", async () => {
    const rival = await rivalWorkspace();
    // The real invitation, from the workspace the person belongs in.
    await invite();
    // The rival invites the same address and keeps the token it is shown.
    const own = await callAction(rival.as(), "invitations.createPersonalLink", {
      email: INVITED,
    });
    const started = await start({ invitationToken: own.token });
    await callAction(rival.as(), "invitations.revokeLink", {
      linkId: own.id,
    });

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await accountExists(INVITED)).toBe(false);
    expect(await tokensHeldBy(INVITED)).toBe(0);
  });

  it("never makes an account of its own once the invitation is revoked, even on an open instance", async () => {
    await writeSettings(pool, ring, [
      { key: "registration.policy", value: "open" },
    ]);
    const link = await invite();
    const started = await start({ invitationToken: link.token });
    await callAction(asOwner(), "invitations.revokeLink", { linkId: link.id });

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await accountExists(INVITED)).toBe(false);
  });

  it("does not sign in an account that exists: the mailbox has to approve", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ('kofi-0000', 'Kofi', $1)",
      [INVITED],
    );
    const home = await provisionWorkspaceForUser(pool, {
      id: "kofi-0000",
      name: "Kofi",
    });
    const link = await invite();
    const started = await start({ invitationToken: link.token });

    // Nothing happens on the token alone.
    await expect(poll(started.requestId)).resolves.toEqual({
      state: "pending",
    });
    expect(await tokensHeldBy(INVITED)).toBe(0);
    expect(await membershipsOf(INVITED)).toEqual([
      { workspace_id: home.workspaceId, status: "active" },
    ]);

    // The mailbox was asked about that invitation, and approving it joins.
    const [mail] = await agentMails();
    expect(mail?.mailCase).toBe("join");
    await expect(
      decideAgentSignIn(deps(), {
        link: linkOf(mail),
        decision: { kind: "approve", number: started.number },
      }),
    ).resolves.toEqual({ outcome: "approved" });
    clock = new Date(T0.getTime() + 60_000);
    await expect(poll(started.requestId)).resolves.toMatchObject({
      state: "signed_in",
      newWorkspace: false,
    });
    expect(
      (await membershipsOf(INVITED)).map((row) => row.workspace_id).sort(),
    ).toEqual([home.workspaceId, workspaceId].sort());
  });

  it("does not sign in an account that appeared after the start", async () => {
    const link = await invite();
    const started = await start({ invitationToken: link.token });
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ('kofi-0000', 'Kofi', $1)",
      [INVITED],
    );

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await membershipsOf(INVITED)).toEqual([]);
    expect(await tokensHeldBy(INVITED)).toBe(0);
  });

  it("does not confirm the address of an account somebody else may have made", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email, email_verified) values ('kofi-0000', 'Kofi', $1, false)",
      [INVITED],
    );
    await invite();
    const started = await start();
    const [mail] = await agentMails();
    await decideAgentSignIn(deps(), {
      link: linkOf(mail),
      decision: { kind: "approve", number: started.number },
    });
    await expect(poll(started.requestId)).resolves.toMatchObject({
      state: "signed_in",
    });
    const { rowCount } = await wb.admin.query(
      "select 1 from outbox where topic = 'auth.confirm_invited_address'",
    );
    expect(rowCount).toBe(0);
  });
});

describe("an approval is for the invitation the page showed", () => {
  it("does not join a different workspace that invited the address afterwards", async () => {
    const wb = await workerDb();
    const link = await invite();
    const started = await start();
    const [mail] = await agentMails();
    await decideAgentSignIn(deps(), {
      link: linkOf(mail),
      decision: { kind: "approve", number: started.number },
    });
    await wb.admin.query(
      "insert into users (id, name, email) values ('late-0000', 'Late', 'late@example.net')",
    );
    const late = await provisionWorkspaceForUser(pool, {
      id: "late-0000",
      name: "Late",
    });
    await callAction(
      {
        pool,
        workspaceId: late.workspaceId,
        actor: { kind: "human" as const, userId: "late-0000" },
      },
      "invitations.createPersonalLink",
      { email: INVITED },
    );
    await callAction(asOwner(), "invitations.revokeLink", { linkId: link.id });

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await accountExists(INVITED)).toBe(false);
  });
});

describe("a full workspace", () => {
  it("refuses the join, and tells the invited person and the inviter by mail", async () => {
    await invite();
    const started = await start();
    const [mail] = await agentMails();
    await decideAgentSignIn(deps(), {
      link: linkOf(mail),
      decision: { kind: "approve", number: started.number },
    });
    // One seat, held by the owner. The invitation's own seat is the one the
    // invited person would take, so it is not counted against them.
    const wb = await workerDb();
    await wb.admin.query(
      "insert into tenants (workspace_id, state, region, seats) values ($1, 'active', 'local', 1)",
      [workspaceId],
    );

    await expect(poll(started.requestId)).resolves.toEqual({
      state: "refused",
    });
    expect(await accountExists(INVITED)).toBe(false);

    const mails = await agentMails();
    const full = mails.filter((row) => row.mailCase === "workspace_full");
    const inviter = mails.filter(
      (row) => row.mailCase === "workspace_full_inviter",
    );
    expect(full).toHaveLength(1);
    expect(full[0]?.to).toBe(INVITED);
    expect(full[0]?.url).toBeUndefined();
    expect(inviter).toHaveLength(1);
    expect(inviter[0]?.to).toBe(OWNER_EMAIL);
    expect(inviter[0]?.invitee).toBe(INVITED);

    const { rows } = await wb.admin.query<{ refusal: string }>(
      "select refusal from agent_sign_in_requests where id = $1",
      [started.requestId],
    );
    expect(rows[0]?.refusal).toBe("workspace_full");
  });
});

describe("the invitation mail", () => {
  it("says how to join from an agent, with the address to give it", () => {
    const built = invitationMail({
      mail: {
        name: "Northwind",
        color: null,
        locale: "en",
        words: mailWords("en"),
      },
      instanceName: "OpenOKR",
      baseUrl: BASE_URL,
      link: `${BASE_URL}/join/abc`,
      inviterName: "Amara",
      expiresAt: null,
      agentAddress: `${BASE_URL}/api/mcp?signin=email`,
    });
    expect(built.text).toContain("You can also join from your AI agent.");
    expect(built.text).toContain(`${BASE_URL}/api/mcp?signin=email`);
  });

  it("says nothing about agents when no address is given", () => {
    const built = invitationMail({
      mail: {
        name: "Northwind",
        color: null,
        locale: "en",
        words: mailWords("en"),
      },
      instanceName: "OpenOKR",
      baseUrl: BASE_URL,
      link: `${BASE_URL}/join/abc`,
      inviterName: null,
      expiresAt: null,
    });
    expect(built.text).not.toContain("AI agent");
  });
});
