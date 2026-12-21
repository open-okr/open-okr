/**
 * Signing up and signing in from an AI agent: the request service
 * (docs/design/agent-sign-up.md, plan 0.12.0 S3a).
 *
 * An agent that holds only a person's address starts a request. The person
 * gets one mail with a one-use link; the agent shows a two-digit number; the
 * person types the number on the approval page. The agent polls from the
 * same MCP session until the request is approved, refused or expired.
 *
 * **This file is start, status, cancel and decide.** Completion (creating or
 * finding the account, minting the token, binding the session) is S3b, so a
 * status poll on an approved request answers `approved` here and S3b turns
 * that into `signed_in`. No framework and no route: S4's page and S5's tools
 * call these.
 *
 * **The start answer is the same for every address** (D4, §5). Every case
 * writes one request row and one outbox row, and answers the same four keys.
 * Only the mail, which only the mailbox owner reads, says which case it is.
 * A request the policy refuses is stored with its `refusal` and no
 * `refused_at`, so the agent sees `pending` and then `expired`, as it would
 * for one nobody approved.
 *
 * **Every secret is a digest.** The link secret and the MCP session id are
 * stored as SHA-256; the address is an HMAC keyed with the auth secret; the
 * address, name and workspace name are envelope-encrypted. No log line and no
 * audit payload carries the address.
 *
 * **Outside the Operation pipeline**, like the device login's start: there is
 * no workspace and no acting member before approval, and nothing is granted
 * here. The instance chain records start, approval, refusal and cancellation
 * in the same transaction as the row.
 */

import { createHmac, randomBytes, randomInt } from "node:crypto";
import {
  type AgentSignInRefusal,
  type AgentSignInRequest,
  activeOnly,
  agentSignInRequests,
  apiTokens,
  auditEvents,
  enqueueOutbox,
  mcpSessions,
  TOKEN_SCOPES,
  type TokenScope,
  users,
  withAgentRequest,
  withContext,
  withUser,
  withWorkspace,
  workspaceMembers,
  workspaces,
} from "@openokr/db";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { z } from "zod";
import { SUPPORTED_PROTOCOL_VERSIONS } from "../api/mcp/sessions.ts";
import { hashSecret } from "../api/oauth/secrets.ts";
import { mintApiToken } from "../api/tokens.ts";
import { appendInstanceAuditInTx } from "../audit/instance-chain.ts";
import {
  AGENT_SIGN_IN_MAIL_TOPIC,
  type AgentSignInMailCase,
} from "../mail/agent-sign-in.ts";
import {
  environmentValue,
  getInstanceSetting,
} from "../secrets/instance-registry.ts";
import { readSetting, resolveSetting } from "../secrets/instance-settings.ts";
import {
  decryptSecret,
  encryptSecret,
  type KeyRing,
} from "../secrets/key-ring.ts";
import { withoutTrailingSlashes } from "../urls.ts";
import { provisionWorkspaceForUser } from "../workspaces/provisioning.ts";
import {
  COMPANY_EMAIL_MESSAGE,
  registrationRefusal,
} from "../workspaces/registration.ts";
import type { createAuth } from "./auth.ts";
import type { LimiterCache } from "./limiter-storage.ts";
import { resolveCanSendMail } from "./mail-capability.ts";
import { withProvisioningAuthority } from "./provisioning-authority.ts";
import { requiresSecondFactor } from "./second-factor.ts";
import {
  enforcedProviderForUser,
  verifiedEnforcedProviderForSignUp,
} from "./sso-enforcement.ts";

/**
 * How often an agent may poll. RFC 8628's interval, as the device login's.
 * Fixed in code rather than a setting (§9): a protocol parameter.
 */
export const AGENT_SIGN_IN_POLL_SECONDS = 5;

/** The third wrong number refuses the request (§3.2, §9). Fixed in code. */
const AGENT_SIGN_IN_MAX_WRONG_NUMBERS = 3;

/** What a client may call itself, at most. Untrusted text either way. */
const CLIENT_NAME_MAX = 120;

/** A name or workspace name, at most, as the sign-up form takes them. */
const NAME_MAX = 120;

const DEFAULT_SCOPES: readonly TokenScope[] = ["read", "write"];

// ---------------------------------------------------------------------------
// Settings

export interface AgentSignInSettings {
  readonly enabled: boolean;
  readonly linkMinutes: number;
  readonly collectMinutes: number;
  readonly perCallerPerHour: number;
  readonly openPerAddress: number;
  readonly openPerSession: number;
  readonly newWorkspacesPerHour: number;
  readonly anonymousCallsPerMinute: number;
  readonly sessionIdleHours: number;
  readonly tokenDays: number;
  readonly tokenUnusedDays: number;
  readonly stepUpMinutes: number;
}

async function instanceValue(pool: Pool, key: string): Promise<unknown> {
  const definition = getInstanceSetting(key);
  if (!definition) {
    throw new Error(`${key} is not declared in the instance registry`);
  }
  const stored = await readSetting(pool, key);
  return resolveSetting(
    stored,
    environmentValue(definition, process.env),
    definition.fallback,
  ).value;
}

/** A whole number of at least 1, or the registry's fallback. */
async function positive(pool: Pool, key: string): Promise<number> {
  const value = Number(await instanceValue(pool, key));
  if (Number.isInteger(value) && value >= 1) {
    return value;
  }
  return Number(getInstanceSetting(key)?.fallback);
}

/** Every §9 setting, resolved: stored, then environment, then default. */
export async function readAgentSignInSettings(
  pool: Pool,
): Promise<AgentSignInSettings> {
  const prefix = "auth.agentSignIn";
  const [
    enabled,
    linkMinutes,
    collectMinutes,
    perCallerPerHour,
    openPerAddress,
    openPerSession,
    newWorkspacesPerHour,
    anonymousCallsPerMinute,
    sessionIdleHours,
    tokenDays,
    tokenUnusedDays,
    stepUpMinutes,
  ] = await Promise.all([
    instanceValue(pool, prefix),
    positive(pool, `${prefix}.linkMinutes`),
    positive(pool, `${prefix}.collectMinutes`),
    positive(pool, `${prefix}.perCallerPerHour`),
    positive(pool, `${prefix}.openPerAddress`),
    positive(pool, `${prefix}.openPerSession`),
    positive(pool, `${prefix}.newWorkspacesPerHour`),
    positive(pool, `${prefix}.anonymousCallsPerMinute`),
    positive(pool, `${prefix}.sessionIdleHours`),
    positive(pool, `${prefix}.tokenDays`),
    positive(pool, `${prefix}.tokenUnusedDays`),
    positive(pool, `${prefix}.stepUpMinutes`),
  ]);
  return {
    // Anything but an explicit `off` is on: the switch defaults on (N5), and a
    // mistyped value must not silently close the path or open it wider.
    enabled: String(enabled).trim().toLowerCase() !== "off",
    linkMinutes,
    collectMinutes,
    perCallerPerHour,
    openPerAddress,
    openPerSession,
    newWorkspacesPerHour,
    anonymousCallsPerMinute,
    sessionIdleHours,
    tokenDays,
    tokenUnusedDays,
    stepUpMinutes,
  };
}

// ---------------------------------------------------------------------------
// Refusals the agent is told about

/**
 * Why a start was refused before anything was written. Each sentence is the
 * same for every address (§5, §9, §15), so none says anything about one.
 */
export type AgentSignInRefusalReason = "off" | "no_mail" | "limit";

export class AgentSignInRefused extends Error {
  readonly reason: AgentSignInRefusalReason;
  /** Set for `limit`: whole minutes until the window that refused resets. */
  readonly retryAfterMinutes?: number;

  constructor(
    reason: AgentSignInRefusalReason,
    message: string,
    retryAfterMinutes?: number,
  ) {
    super(message);
    this.name = "AgentSignInRefused";
    this.reason = reason;
    if (retryAfterMinutes !== undefined) {
      this.retryAfterMinutes = retryAfterMinutes;
    }
  }
}

export const AGENT_SIGN_IN_OFF_MESSAGE =
  "This instance does not take sign-ins from AI agents.";

function agentSignInNoMailMessage(baseUrl: string): string {
  const origin = withoutTrailingSlashes(baseUrl);
  return `This instance cannot send mail, so it cannot confirm an address from an agent. Connect through your browser: ${origin}/api/mcp (OAuth) or okr login.`;
}

function agentSignInLimitMessage(minutes: number): string {
  return `Too many sign-in requests. Try again in ${minutes} minutes.`;
}

// ---------------------------------------------------------------------------
// Dependencies and digests

export interface AgentSignInDeps {
  readonly pool: Pool;
  readonly ring: KeyRing;
  /** `BETTER_AUTH_SECRET`, the key the address HMAC is derived from. */
  readonly authSecret: string;
  /** The instance's public origin, where the approval page lives. */
  readonly baseUrl: string;
  /** The cache port's rate limit, shared across replicas. */
  readonly limiter: LimiterCache;
  readonly now?: () => Date;
  /**
   * Whether the instance can deliver mail. Defaults to the transport rule
   * (`resolveCanSendMail`); a test or a caller that already knows passes it.
   */
  readonly canSendMail?: () => Promise<boolean>;
}

/** Details the mail and the account need, sealed on the row. */
interface RequestDetails {
  readonly email: string;
  readonly name?: string;
  readonly workspaceName?: string;
  readonly language?: string;
}

/** A link secret or a session id, digested the way `mcp_sessions` does. */
const hashAgentSignInSecret = (raw: string): string => hashSecret(raw);

function macKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("openokr:agent-sign-in").digest();
}

function mac(secret: string, value: string): string {
  return createHmac("sha256", macKey(secret)).update(value).digest("hex");
}

/** The address as the limits and the lookups know it. Never shown. */
function agentSignInEmailHmac(secret: string, email: string): string {
  return mac(secret, `email:${normaliseEmail(email)}`);
}

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function sealDetails(ring: KeyRing, details: RequestDetails) {
  return encryptSecret(ring, JSON.stringify(details));
}

/**
 * Opens a row's details. A row that cannot be opened, after a root key was
 * retired without a rotation, reads as null and is treated as expired (§3.2).
 */
function openDetails(
  ring: KeyRing,
  row: Pick<
    AgentSignInRequest,
    "detailsCiphertext" | "detailsDataKey" | "detailsKeyId"
  >,
): RequestDetails | null {
  try {
    const parsed: unknown = JSON.parse(
      decryptSecret(ring, {
        ciphertext: row.detailsCiphertext,
        dataKey: row.detailsDataKey,
        keyId: row.detailsKeyId,
      }),
    );
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as { email?: unknown }).email === "string"
    ) {
      return parsed as RequestDetails;
    }
    return null;
  } catch {
    return null;
  }
}

const trimTo = (value: string | undefined, max: number): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
};

// ---------------------------------------------------------------------------
// The case, decided privately (§4)

interface Classified {
  readonly mailCase: AgentSignInMailCase;
  /** Set when this request can never be approved this way. */
  readonly refusal: AgentSignInRefusal | null;
  /** For `closed`: which rule refused. */
  readonly closedRule?: "invited" | "company";
  /** The account, when one exists. */
  readonly userId?: string;
  /** The account's active workspaces, for the page and for approval. */
  readonly activeWorkspaceIds: readonly string[];
  /** Named in the mail when there is exactly one. */
  readonly workspaceName?: string;
}

async function workspaceName(
  pool: Pool,
  workspaceId: string,
): Promise<string | undefined> {
  const [row] = await withWorkspace(drizzle(pool), workspaceId, (tx) =>
    tx
      .select({ name: workspaces.name })
      // openokr:allow-raw-read: the workspace's own name, inside its own
      // tenant transaction, for a mail to a member of it. No member context
      // exists yet: the person asking has not signed in.
      .from(workspaces)
      .where(activeOnly(workspaces, eq(workspaces.id, workspaceId)))
      .limit(1),
  );
  return row?.name;
}

/**
 * Which case an address is, at this moment. Asked at start and again at
 * approval, because the world can change in fifteen minutes (§4).
 */
async function classifyAgentSignIn(
  pool: Pool,
  email: string,
): Promise<Classified> {
  const address = normaliseEmail(email);

  // An unclaimed instance is claimed by its setup code, never by an address
  // alone (setup-code.md). The setup code on this path is S8; until then an
  // unclaimed instance answers as a closed one.
  const claimed = await pool.query("select 1 from users limit 1");
  if (claimed.rowCount === 0) {
    return {
      mailCase: "closed",
      refusal: "policy",
      closedRule: "invited",
      activeWorkspaceIds: [],
    };
  }

  // `users` is Better Auth's own table and carries no tenant column.
  const [account] = await drizzle(pool)
    .select({ id: users.id, twoFactorEnabled: users.twoFactorEnabled })
    .from(users)
    .where(sql`lower(${users.email}) = ${address}`)
    .limit(1);

  if (account) {
    const memberships = await withUser(drizzle(pool), account.id, (tx) =>
      tx
        .select({
          workspaceId: workspaceMembers.workspaceId,
          status: workspaceMembers.status,
        })
        // openokr:allow-raw-read: the account's own memberships through the
        // `app.user_id` key, before any workspace is chosen. Nothing about
        // another person is read.
        .from(workspaceMembers)
        .where(
          activeOnly(workspaceMembers, eq(workspaceMembers.userId, account.id)),
        ),
    );
    const active = memberships
      .filter((row) => row.status === "active")
      .map((row) => row.workspaceId);

    if (active.length > 0) {
      const name =
        active.length === 1
          ? await workspaceName(pool, active[0] as string)
          : undefined;
      const base = {
        mailCase: "connect" as const,
        userId: account.id,
        activeWorkspaceIds: active,
        ...(name ? { workspaceName: name } : {}),
      };
      // D18: an identity provider or a second factor is not bypassed by a
      // mailbox. The mail still links to the page, which explains.
      if (await enforcedProviderForUser(pool, account.id)) {
        return { ...base, refusal: "sso" };
      }
      if (account.twoFactorEnabled) {
        return { ...base, refusal: "second_factor" };
      }
      const required = await Promise.all(
        active.map((id) => requiresSecondFactor(pool, id)),
      );
      if (required.every(Boolean)) {
        return { ...base, refusal: "second_factor" };
      }
      return { ...base, refusal: null };
    }

    if (memberships.some((row) => row.status === "suspended")) {
      return {
        mailCase: "cannot",
        refusal: "suspended",
        userId: account.id,
        activeWorkspaceIds: [],
      };
    }
    // An account with no membership at all is treated as a new address
    // under the policy (Q6 a). Its account is reused at completion (S3b).
  }

  const refusal = await registrationRefusal(pool, null, address);
  if (refusal !== null) {
    return {
      mailCase: "closed",
      refusal: "policy",
      closedRule: refusal === COMPANY_EMAIL_MESSAGE ? "company" : "invited",
      activeWorkspaceIds: [],
      ...(account ? { userId: account.id } : {}),
    };
  }
  if (await verifiedEnforcedProviderForSignUp(pool, address)) {
    return {
      mailCase: "create",
      refusal: "sso",
      activeWorkspaceIds: [],
      ...(account ? { userId: account.id } : {}),
    };
  }
  return {
    mailCase: "create",
    refusal: null,
    activeWorkspaceIds: [],
    ...(account ? { userId: account.id } : {}),
  };
}

// ---------------------------------------------------------------------------
// start

const startInput = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().max(500).optional(),
  workspaceName: z.string().max(500).optional(),
  language: z.string().max(20).optional(),
  scopes: z.array(z.enum(TOKEN_SCOPES)).max(3).optional(),
  clientName: z.string().max(500),
  /** The MCP session id that started this, raw. Stored as a digest. */
  holder: z.string().min(16).max(512),
  /** The caller's network address, as `callerAddress()` reads it. */
  callerAddress: z.string().max(100),
});

export type StartAgentSignInInput = z.input<typeof startInput>;

export interface StartedAgentSignIn {
  readonly requestId: string;
  readonly number: number;
  readonly expiresAt: string;
  readonly pollSeconds: number;
}

/** The limits of §9, checked before anything is written. */
async function checkLimits(
  deps: AgentSignInDeps,
  settings: AgentSignInSettings,
  keys: {
    readonly caller: string;
    readonly holder: string;
    readonly email: string;
  },
): Promise<void> {
  const linkWindow = settings.linkMinutes * 60;
  const checks: ReadonlyArray<readonly [string, number, number]> = [
    [`agentSignIn:caller:${keys.caller}`, settings.perCallerPerHour, 3600],
    // "Open" is counted as started within one link's lifetime: a cache
    // counter cannot see a row close, and counting a cancelled request until
    // its link would have died is the stricter reading.
    [`agentSignIn:session:${keys.holder}`, settings.openPerSession, linkWindow],
    [`agentSignIn:address:${keys.email}`, settings.openPerAddress, linkWindow],
  ];
  for (const [key, limit, window] of checks) {
    const result = await deps.limiter.rateLimit(key, limit, window);
    if (!result.allowed) {
      const minutes = Math.max(1, Math.ceil(result.resetSeconds / 60));
      throw new AgentSignInRefused(
        "limit",
        agentSignInLimitMessage(minutes),
        minutes,
      );
    }
  }
}

/**
 * Starts a request (§2 step 4). Throws `AgentSignInRefused` for the switch,
 * an instance without mail and the limits, with the same sentence for every
 * address; a `ZodError` for input that is not an address.
 */
export async function startAgentSignIn(
  deps: AgentSignInDeps,
  raw: StartAgentSignInInput,
): Promise<StartedAgentSignIn> {
  const input = startInput.parse(raw);
  const now = deps.now?.() ?? new Date();
  const settings = await readAgentSignInSettings(deps.pool);
  if (!settings.enabled) {
    throw new AgentSignInRefused("off", AGENT_SIGN_IN_OFF_MESSAGE);
  }
  const canSend = await (
    deps.canSendMail ?? (() => resolveCanSendMail(deps.pool))
  )();
  if (!canSend) {
    throw new AgentSignInRefused(
      "no_mail",
      agentSignInNoMailMessage(deps.baseUrl),
    );
  }

  const email = normaliseEmail(input.email);
  const emailHmac = agentSignInEmailHmac(deps.authSecret, email);
  const holderHash = hashAgentSignInSecret(input.holder);
  await checkLimits(deps, settings, {
    caller: mac(deps.authSecret, `caller:${input.callerAddress}`),
    holder: holderHash,
    email: emailHmac,
  });

  const classified = await classifyAgentSignIn(deps.pool, email);

  const scopes = [...new Set(input.scopes ?? DEFAULT_SCOPES)].sort(
    (a, b) => TOKEN_SCOPES.indexOf(a) - TOKEN_SCOPES.indexOf(b),
  );
  const finalScopes = scopes.length > 0 ? scopes : [...DEFAULT_SCOPES];
  const clientName =
    trimTo(input.clientName, CLIENT_NAME_MAX) ?? "an unnamed client";
  const name = trimTo(input.name, NAME_MAX);
  const newWorkspaceName = trimTo(input.workspaceName, NAME_MAX);
  const language = trimTo(input.language, 20);
  const sealed = sealDetails(deps.ring, {
    email,
    ...(name ? { name } : {}),
    ...(newWorkspaceName ? { workspaceName: newWorkspaceName } : {}),
    ...(language ? { language } : {}),
  });

  const linkSecret = randomBytes(32).toString("base64url");
  const linkHash = hashAgentSignInSecret(linkSecret);
  // 10 to 99: `randomInt`'s upper bound is exclusive.
  const number = randomInt(10, 100);
  const expiresAt = new Date(now.getTime() + settings.linkMinutes * 60_000);
  const withLink =
    classified.mailCase === "create" || classified.mailCase === "connect";

  const requestId = await withContext(
    drizzle(deps.pool),
    { agentRequestHash: linkHash, instanceAdmin: true },
    async (tx) => {
      // openokr:allow-mutation: there is no Operation to run this through. The
      // pipeline needs a workspace and an actor, and a request is written
      // before either exists. Nothing is granted by it; the instance chain
      // row below records it in the same transaction.
      const [row] = await tx
        .insert(agentSignInRequests)
        .values({
          purpose: "sign_in",
          origin: "mcp",
          linkHash,
          holderHash,
          emailHmac,
          detailsCiphertext: sealed.ciphertext,
          detailsDataKey: sealed.dataKey,
          detailsKeyId: sealed.keyId,
          number,
          clientName,
          requestedScopes: finalScopes,
          refusal: classified.refusal,
          expiresAt,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: agentSignInRequests.id });
      const id = (row as { id: string }).id;

      await enqueueOutbox(tx, {
        topic: AGENT_SIGN_IN_MAIL_TOPIC,
        payload: {
          to: email,
          mailCase: classified.mailCase,
          clientName,
          at: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
          scopes: finalScopes,
          linkMinutes: settings.linkMinutes,
          ...(withLink
            ? {
                url: `${withoutTrailingSlashes(deps.baseUrl)}/agent-approval?k=${encodeURIComponent(linkSecret)}`,
              }
            : {}),
          ...(classified.workspaceName
            ? { workspaceName: classified.workspaceName }
            : {}),
          ...(classified.closedRule
            ? { closedRule: classified.closedRule }
            : {}),
          ...(language ? { language } : {}),
        },
        idempotencyKey: `${AGENT_SIGN_IN_MAIL_TOPIC}:${id}`,
      });

      await appendInstanceAuditInTx(tx, {
        action: "agent_sign_in.started",
        payload: {
          requestId: id,
          emailHmac,
          clientName,
          origin: "mcp",
          purpose: "sign_in",
        },
      });
      return id;
    },
  );

  return {
    requestId,
    number,
    expiresAt: expiresAt.toISOString(),
    pollSeconds: AGENT_SIGN_IN_POLL_SECONDS,
  };
}

// ---------------------------------------------------------------------------
// status and cancel, from the session that started the request

/**
 * What a poll answers. `approved` is S3b's to complete into `signed_in`; the
 * agent never sees it as such.
 */
export type AgentSignInStatus =
  | { readonly state: "pending" | "slow_down" | "refused" | "expired" }
  | { readonly state: "cancelled" }
  | { readonly state: "approved"; readonly requestId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The state a finished row reads as, or null when it is still open. */
function finishedState(
  row: AgentSignInRequest,
  now: Date,
): AgentSignInStatus | null {
  if (row.consumedAt !== null) {
    // Collected already: a token is handed over once.
    return { state: "expired" };
  }
  if (row.cancelledAt !== null) {
    return { state: "cancelled" };
  }
  if (row.refusedAt !== null) {
    return { state: "refused" };
  }
  if (row.expiresAt.getTime() <= now.getTime()) {
    return { state: "expired" };
  }
  return null;
}

/**
 * One poll (§2 step 7). A request id from another session reads as an
 * unknown one, which reads as expired: nothing tells the caller it exists.
 */
export async function agentSignInStatus(
  deps: AgentSignInDeps,
  input: { readonly holder: string; readonly requestId: string },
): Promise<AgentSignInStatus> {
  const now = deps.now?.() ?? new Date();
  if (!UUID.test(input.requestId) || input.holder.length < 16) {
    return { state: "expired" };
  }
  const holderHash = hashAgentSignInSecret(input.holder);
  return withAgentRequest(drizzle(deps.pool), holderHash, async (tx) => {
    const [row] = await tx
      .select()
      .from(agentSignInRequests)
      .where(
        activeOnly(
          agentSignInRequests,
          and(
            eq(agentSignInRequests.id, input.requestId),
            eq(agentSignInRequests.holderHash, holderHash),
          ),
        ),
      )
      .limit(1);
    if (!row) {
      return { state: "expired" } as const;
    }
    const finished = finishedState(row, now);
    if (finished) {
      return finished;
    }
    const since = row.lastPolledAt
      ? now.getTime() - row.lastPolledAt.getTime()
      : Number.POSITIVE_INFINITY;
    if (since < AGENT_SIGN_IN_POLL_SECONDS * 1000) {
      return { state: "slow_down" } as const;
    }
    if (row.approvedAt !== null) {
      return { state: "approved", requestId: row.id } as const;
    }
    // openokr:allow-mutation: the poll stamp, so the interval above can be
    // enforced at all. Not domain state.
    await tx
      .update(agentSignInRequests)
      .set({ lastPolledAt: now })
      .where(
        activeOnly(agentSignInRequests, eq(agentSignInRequests.id, row.id)),
      );
    return { state: "pending" } as const;
  });
}

/**
 * Cancels a pending request this session started (§7.4). Anything already
 * decided answers with its own state and is left alone.
 */
export async function cancelAgentSignIn(
  deps: AgentSignInDeps,
  input: { readonly holder: string; readonly requestId: string },
): Promise<AgentSignInStatus> {
  const now = deps.now?.() ?? new Date();
  if (!UUID.test(input.requestId) || input.holder.length < 16) {
    return { state: "expired" };
  }
  const holderHash = hashAgentSignInSecret(input.holder);
  return withContext(
    drizzle(deps.pool),
    { agentRequestHash: holderHash, instanceAdmin: true },
    async (tx) => {
      const [row] = await tx
        .select()
        .from(agentSignInRequests)
        .where(
          activeOnly(
            agentSignInRequests,
            and(
              eq(agentSignInRequests.id, input.requestId),
              eq(agentSignInRequests.holderHash, holderHash),
            ),
          ),
        )
        .limit(1);
      if (!row) {
        return { state: "expired" } as const;
      }
      const finished = finishedState(row, now);
      if (finished) {
        return finished;
      }
      if (row.approvedAt !== null) {
        return { state: "approved", requestId: row.id } as const;
      }
      // openokr:allow-mutation: ending a request nothing was granted by,
      // recorded on the instance chain in the same transaction.
      await tx
        .update(agentSignInRequests)
        .set({ cancelledAt: now, updatedAt: now })
        .where(
          activeOnly(agentSignInRequests, eq(agentSignInRequests.id, row.id)),
        );
      await appendInstanceAuditInTx(tx, {
        action: "agent_sign_in.cancelled",
        payload: { requestId: row.id },
      });
      return { state: "cancelled" } as const;
    },
  );
}

// ---------------------------------------------------------------------------
// decide, from the approval page (S4)

export type AgentSignInDecision =
  | {
      readonly kind: "approve";
      readonly number: number;
      /** The workspace picked, when the account has several. */
      readonly workspaceId?: string;
      /** A new person's name and workspace name, edited on the page. */
      readonly name?: string;
      readonly workspaceName?: string;
    }
  | { readonly kind: "refuse" };

export type AgentSignInDecided =
  | { readonly outcome: "approved" | "refused" | "expired" | "used" }
  | { readonly outcome: "wrong_number"; readonly triesLeft: number }
  /** D18 and the rest: this link cannot approve. Nothing changed. */
  | {
      readonly outcome: "blocked";
      readonly reason: AgentSignInRefusal;
    }
  /** Several workspaces and none, or one not the person's, picked. */
  | { readonly outcome: "choose_workspace" };

/**
 * The page's POST (§8). A GET changes nothing; this decides. Approval
 * creates nothing (D5): it records who approved, for which workspace, and
 * gives the agent `collectMinutes` to collect.
 */
export async function decideAgentSignIn(
  deps: AgentSignInDeps,
  input: { readonly link: string; readonly decision: AgentSignInDecision },
): Promise<AgentSignInDecided> {
  const now = deps.now?.() ?? new Date();
  if (input.link.length < 16 || input.link.length > 512) {
    return { outcome: "expired" };
  }
  const linkHash = hashAgentSignInSecret(input.link);
  const settings = await readAgentSignInSettings(deps.pool);

  return withContext(
    drizzle(deps.pool),
    { agentRequestHash: linkHash, instanceAdmin: true },
    async (tx): Promise<AgentSignInDecided> => {
      const [row] = await tx
        .select()
        .from(agentSignInRequests)
        .where(
          activeOnly(
            agentSignInRequests,
            eq(agentSignInRequests.linkHash, linkHash),
          ),
        )
        .limit(1);
      if (!row) {
        return { outcome: "expired" };
      }
      if (
        row.consumedAt !== null ||
        row.approvedAt !== null ||
        row.refusedAt !== null ||
        row.cancelledAt !== null
      ) {
        return { outcome: "used" };
      }
      if (row.expiresAt.getTime() <= now.getTime()) {
        return { outcome: "expired" };
      }

      const refuse = async (refusal: AgentSignInRefusal) => {
        // openokr:allow-mutation: a refusal grants nothing and spends the
        // link; the instance chain records it in the same transaction.
        await tx
          .update(agentSignInRequests)
          .set({ refusedAt: now, refusal, updatedAt: now })
          .where(
            activeOnly(agentSignInRequests, eq(agentSignInRequests.id, row.id)),
          );
        await appendInstanceAuditInTx(tx, {
          action: "agent_sign_in.refused",
          payload: { requestId: row.id, refusal },
        });
      };

      if (input.decision.kind === "refuse") {
        await refuse("person");
        return { outcome: "refused" };
      }
      if (row.refusal !== null) {
        return { outcome: "blocked", reason: row.refusal };
      }

      if (input.decision.number !== row.number) {
        const wrong = row.wrongNumbers + 1;
        if (wrong >= AGENT_SIGN_IN_MAX_WRONG_NUMBERS) {
          // openokr:allow-mutation: the last wrong number is counted before
          // the refusal below records it. Not domain state.
          await tx
            .update(agentSignInRequests)
            .set({ wrongNumbers: wrong })
            .where(
              activeOnly(
                agentSignInRequests,
                eq(agentSignInRequests.id, row.id),
              ),
            );
          await refuse("wrong_number");
          return { outcome: "refused" };
        }
        // openokr:allow-mutation: counting a wrong number, so the third one
        // refuses. Not domain state.
        await tx
          .update(agentSignInRequests)
          .set({ wrongNumbers: wrong, updatedAt: now })
          .where(
            activeOnly(agentSignInRequests, eq(agentSignInRequests.id, row.id)),
          );
        return {
          outcome: "wrong_number",
          triesLeft: AGENT_SIGN_IN_MAX_WRONG_NUMBERS - wrong,
        };
      }

      const details = openDetails(deps.ring, row);
      if (!details) {
        return { outcome: "expired" };
      }
      // Decided again at approval (§4): the policy, a second factor or a
      // suspension may have arrived since the mail.
      const current = await classifyAgentSignIn(deps.pool, details.email);
      if (current.refusal !== null) {
        await refuse(current.refusal);
        return { outcome: "blocked", reason: current.refusal };
      }

      let workspaceId: string | null = null;
      if (current.mailCase === "connect") {
        const picked = input.decision.workspaceId;
        if (picked !== undefined) {
          if (!current.activeWorkspaceIds.includes(picked)) {
            return { outcome: "choose_workspace" };
          }
          workspaceId = picked;
        } else if (current.activeWorkspaceIds.length === 1) {
          workspaceId = current.activeWorkspaceIds[0] as string;
        } else {
          return { outcome: "choose_workspace" };
        }
      }

      const name = trimTo(input.decision.name, NAME_MAX) ?? details.name;
      const newWorkspaceName =
        trimTo(input.decision.workspaceName, NAME_MAX) ?? details.workspaceName;
      const resealed =
        current.mailCase === "create"
          ? sealDetails(deps.ring, {
              email: details.email,
              ...(name ? { name } : {}),
              ...(newWorkspaceName ? { workspaceName: newWorkspaceName } : {}),
              ...(details.language ? { language: details.language } : {}),
            })
          : null;

      if (workspaceId !== null) {
        // The row is about to carry a workspace, so the policy's check
        // clause needs that workspace set for the update to be allowed: the
        // branch that admits a workspace-less row no longer applies. The
        // device login learned this the same way.
        await tx.execute(
          sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
        );
      }
      // openokr:allow-mutation: approval records who approved and for which
      // workspace. Nothing is created until the agent collects (D5).
      await tx
        .update(agentSignInRequests)
        .set({
          approvedAt: now,
          approvedUserId:
            current.mailCase === "connect" ? current.userId : null,
          workspaceId,
          expiresAt: new Date(now.getTime() + settings.collectMinutes * 60_000),
          updatedAt: now,
          ...(resealed
            ? {
                detailsCiphertext: resealed.ciphertext,
                detailsDataKey: resealed.dataKey,
                detailsKeyId: resealed.keyId,
              }
            : {}),
        })
        .where(
          activeOnly(agentSignInRequests, eq(agentSignInRequests.id, row.id)),
        );
      await appendInstanceAuditInTx(tx, {
        action: "agent_sign_in.approved",
        payload: {
          requestId: row.id,
          ...(current.mailCase === "connect" && current.userId
            ? { userId: current.userId }
            : {}),
        },
      });
      return { outcome: "approved" };
    },
  );
}

// ---------------------------------------------------------------------------
// view, for the approval page's GET (S4)

/** What the approval page draws for a link (§8). */
export type AgentSignInView =
  /** Unknown, past its time, or never approvable for a reason not told. */
  | { readonly state: "expired" }
  /** Approved, refused, cancelled or collected already. */
  | { readonly state: "used" }
  /** D18: a second factor or single sign-on. No Approve button. */
  | { readonly state: "blocked"; readonly reason: "second_factor" | "sso" }
  | {
      readonly state: "open";
      readonly clientName: string;
      readonly askedAt: Date;
      readonly email: string;
      readonly mailCase: "create" | "connect";
      /** The account's active workspaces; a picker when more than one. */
      readonly workspaces: readonly {
        readonly id: string;
        readonly name: string;
      }[];
      /** A new person's name and workspace name, as the agent gave them. */
      readonly name?: string;
      readonly workspaceName?: string;
      readonly scopes: readonly TokenScope[];
      readonly triesLeft: number;
    };

/**
 * The page's GET (§8). **Reads and changes nothing**, because mail scanners
 * open links. The case is decided again here, read-only, so a second factor
 * added since the mail shows the D18 sentence rather than a form that the
 * POST would then refuse.
 *
 * A policy or suspension refusal reads as expired, which is what the agent
 * sees for it too: those mails carry no link, so only a link from another
 * request could get here, and it is told nothing.
 */
export async function viewAgentSignInRequest(
  deps: Pick<AgentSignInDeps, "pool" | "ring" | "now">,
  input: { readonly link: string },
): Promise<AgentSignInView> {
  const now = deps.now?.() ?? new Date();
  if (input.link.length < 16 || input.link.length > 512) {
    return { state: "expired" };
  }
  const linkHash = hashAgentSignInSecret(input.link);
  const [row] = await withAgentRequest(drizzle(deps.pool), linkHash, (tx) =>
    tx
      .select()
      .from(agentSignInRequests)
      .where(
        activeOnly(
          agentSignInRequests,
          eq(agentSignInRequests.linkHash, linkHash),
        ),
      )
      .limit(1),
  );
  if (!row) {
    return { state: "expired" };
  }
  if (
    row.consumedAt !== null ||
    row.approvedAt !== null ||
    row.refusedAt !== null ||
    row.cancelledAt !== null
  ) {
    return { state: "used" };
  }
  if (row.expiresAt.getTime() <= now.getTime()) {
    return { state: "expired" };
  }
  const details = openDetails(deps.ring, row);
  if (!details) {
    return { state: "expired" };
  }
  const current = await classifyAgentSignIn(deps.pool, details.email);
  const refusal = row.refusal ?? current.refusal;
  if (refusal === "second_factor" || refusal === "sso") {
    return { state: "blocked", reason: refusal };
  }
  if (
    refusal !== null ||
    (current.mailCase !== "create" && current.mailCase !== "connect")
  ) {
    return { state: "expired" };
  }
  const named = await Promise.all(
    current.activeWorkspaceIds.map(async (id) => ({
      id,
      name: (await workspaceName(deps.pool, id)) ?? "",
    })),
  );
  return {
    state: "open",
    clientName: row.clientName,
    askedAt: row.createdAt,
    email: details.email,
    mailCase: current.mailCase,
    workspaces: named.filter((workspace) => workspace.name !== ""),
    ...(details.name ? { name: details.name } : {}),
    ...(details.workspaceName ? { workspaceName: details.workspaceName } : {}),
    scopes: row.requestedScopes,
    triesLeft: AGENT_SIGN_IN_MAX_WRONG_NUMBERS - row.wrongNumbers,
  };
}

// ---------------------------------------------------------------------------
// complete, on the first poll after approval (S3b)

/** The Better Auth instance, injected by whoever holds one. */
type Auth = ReturnType<typeof createAuth>;

export interface AgentSignInCompletionDeps extends AgentSignInDeps {
  readonly auth: Auth;
}

/** What the session that started the request says about itself. */
export interface AgentSignInSession {
  /** The protocol version `initialize` agreed. The newest when absent. */
  readonly protocolVersion?: string;
  readonly clientVersion?: string;
}

/** The answer the agent gets once, with the token (§2). */
export interface AgentSignedIn {
  readonly state: "signed_in";
  readonly token: string;
  readonly tokenExpiresAt: string;
  readonly scopes: readonly TokenScope[];
  readonly workspace: string;
  readonly member: string;
  readonly newWorkspace: boolean;
}

export type AgentSignInPoll =
  Exclude<AgentSignInStatus, { readonly state: "approved" }> | AgentSignedIn;

/**
 * One poll as the agent tool makes it: the status, and on the first poll
 * after approval the completion (D5). S5's `account.signInStatus` calls this.
 */
export async function pollAgentSignIn(
  deps: AgentSignInCompletionDeps,
  input: {
    readonly holder: string;
    readonly requestId: string;
    readonly session?: AgentSignInSession;
  },
): Promise<AgentSignInPoll> {
  const status = await agentSignInStatus(deps, input);
  if (status.state !== "approved") {
    return status;
  }
  return completeAgentSignIn(deps, input);
}

/** The instance-wide counter `newWorkspacesPerHour` is kept under. */
const NEW_WORKSPACES_KEY = "agentSignIn:newWorkspaces";

/**
 * Completes an approved request, once (D5): creates or finds the account,
 * makes or finds the workspace, mints the agent token and binds the MCP
 * session to it, in that order.
 *
 * **Decided again first** (§4). A policy closed, a second factor turned on,
 * a suspension or the new-workspace ceiling since approval refuses the
 * request, and nothing is made.
 *
 * **Claimed before anything is made.** Better Auth creates an account in a
 * transaction of its own and the after hook makes the workspace in another,
 * so the account cannot share one with the claim. The claim therefore comes
 * first, conditioned on `consumed_at is null`, and only the poll that won it
 * goes on: two polls racing mint one token. A failure after the claim leaves
 * a spent request and whatever Better Auth had made; the account is then
 * found again by the next request for the address, as any account is.
 */
export async function completeAgentSignIn(
  deps: AgentSignInCompletionDeps,
  input: {
    readonly holder: string;
    readonly requestId: string;
    readonly session?: AgentSignInSession;
  },
): Promise<AgentSignInPoll> {
  const now = deps.now?.() ?? new Date();
  if (!UUID.test(input.requestId) || input.holder.length < 16) {
    return { state: "expired" };
  }
  const holderHash = hashAgentSignInSecret(input.holder);
  const settings = await readAgentSignInSettings(deps.pool);

  const row = await withAgentRequest(drizzle(deps.pool), holderHash, (tx) =>
    tx
      .select()
      .from(agentSignInRequests)
      .where(
        activeOnly(
          agentSignInRequests,
          and(
            eq(agentSignInRequests.id, input.requestId),
            eq(agentSignInRequests.holderHash, holderHash),
          ),
        ),
      )
      .limit(1)
      .then((rows) => rows[0]),
  );
  if (!row) {
    return { state: "expired" };
  }
  const finished = finishedState(row, now);
  if (finished) {
    return finished as AgentSignInPoll;
  }
  if (row.approvedAt === null) {
    return { state: "pending" };
  }
  const details = openDetails(deps.ring, row);
  if (!details) {
    return { state: "expired" };
  }

  /** Refuses the request at completion, in the holder's own transaction. */
  const refuse = async (refusal: AgentSignInRefusal) => {
    await withContext(
      drizzle(deps.pool),
      { agentRequestHash: holderHash, instanceAdmin: true },
      async (tx) => {
        if (row.workspaceId !== null) {
          // The check clause needs the row's workspace once it has one.
          await tx.execute(
            sql`select set_config('app.workspace_id', ${row.workspaceId}, true)`,
          );
        }
        // openokr:allow-mutation: a refusal grants nothing; the instance
        // chain records it in the same transaction.
        await tx
          .update(agentSignInRequests)
          .set({ refusedAt: now, refusal, updatedAt: now })
          .where(
            activeOnly(
              agentSignInRequests,
              eq(agentSignInRequests.id, row.id),
              isNull(agentSignInRequests.consumedAt),
            ),
          );
        await appendInstanceAuditInTx(tx, {
          action: "agent_sign_in.refused",
          payload: { requestId: row.id, refusal },
        });
        if (refusal === "workspace_limit") {
          await enqueueOutbox(tx, {
            topic: AGENT_SIGN_IN_MAIL_TOPIC,
            payload: {
              to: details.email,
              mailCase: "workspace_limit",
              clientName: row.clientName,
              at: now.toISOString(),
              expiresAt: row.expiresAt.toISOString(),
              scopes: row.requestedScopes,
              linkMinutes: settings.linkMinutes,
              ...(details.language ? { language: details.language } : {}),
            },
            idempotencyKey: `${AGENT_SIGN_IN_MAIL_TOPIC}:${row.id}:workspace_limit`,
          });
        }
      },
    );
    return { state: "refused" } as const;
  };

  const current = await classifyAgentSignIn(deps.pool, details.email);
  if (current.refusal !== null) {
    return refuse(current.refusal);
  }
  const connecting = row.approvedUserId !== null;
  if (connecting) {
    if (
      current.mailCase !== "connect" ||
      current.userId !== row.approvedUserId ||
      row.workspaceId === null ||
      !current.activeWorkspaceIds.includes(row.workspaceId)
    ) {
      return refuse("suspended");
    }
  } else {
    if (current.mailCase !== "create") {
      // An account with a workspace appeared for this address after the
      // person approved a new one. Approving that account is its own
      // request; this one makes nothing.
      return refuse("policy");
    }
    const ceiling = await deps.limiter.rateLimit(
      NEW_WORKSPACES_KEY,
      settings.newWorkspacesPerHour,
      3600,
    );
    if (!ceiling.allowed) {
      return refuse("workspace_limit");
    }
  }

  // The claim. Only the poll that sets `consumed_at` goes on.
  const claimed = await withContext(
    drizzle(deps.pool),
    {
      agentRequestHash: holderHash,
      ...(row.workspaceId !== null ? { workspaceId: row.workspaceId } : {}),
    },
    async (tx) => {
      // openokr:allow-mutation: claiming the request is what makes "two
      // polls mint once" a property of the database.
      const rows = await tx
        .update(agentSignInRequests)
        .set({ consumedAt: now, updatedAt: now })
        .where(
          activeOnly(
            agentSignInRequests,
            eq(agentSignInRequests.id, row.id),
            isNull(agentSignInRequests.consumedAt),
            isNotNull(agentSignInRequests.approvedAt),
          ),
        )
        .returning({ id: agentSignInRequests.id });
      return rows.length === 1;
    },
  );
  if (!claimed) {
    return { state: "expired" };
  }

  // The account and the workspace.
  let userId: string;
  let workspaceId: string;
  let memberId: string;
  let newAccount = false;
  let newWorkspace = false;
  if (connecting) {
    userId = row.approvedUserId as string;
    workspaceId = row.workspaceId as string;
    const [member] = await withWorkspace(
      drizzle(deps.pool),
      workspaceId,
      (tx) =>
        tx
          .select({ id: workspaceMembers.id })
          // openokr:allow-raw-read: the approver's own membership of the
          // workspace they picked, in that workspace's tenant transaction.
          .from(workspaceMembers)
          .where(
            activeOnly(
              workspaceMembers,
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, userId),
              eq(workspaceMembers.status, "active"),
            ),
          )
          .limit(1),
    );
    if (!member) {
      return { state: "refused" };
    }
    memberId = member.id;
  } else {
    const name = details.name ?? (details.email.split("@")[0] as string);
    if (current.userId) {
      // An account with no workspace left (Q6 a): it gets one of its own.
      userId = current.userId;
    } else {
      userId = await createAgentAccount(deps.auth, {
        email: details.email,
        name,
        ...(details.workspaceName
          ? { workspaceName: details.workspaceName }
          : {}),
      });
      newAccount = true;
    }
    // Finds the workspace the after hook made, or makes it when the hook
    // could not, which is the web's own repair path.
    const provisioned = await provisionWorkspaceForUser(
      deps.pool,
      { id: userId, name },
      details.workspaceName ? { name: details.workspaceName } : {},
    );
    workspaceId = provisioned.workspaceId;
    memberId = provisioned.memberId;
    newWorkspace = true;
  }

  const minted = mintApiToken("mcp");
  const tokenExpiresAt = new Date(
    now.getTime() + settings.tokenDays * 86_400_000,
  );
  const protocolVersion =
    input.session?.protocolVersion ?? SUPPORTED_PROTOCOL_VERSIONS[0];
  await withWorkspace(drizzle(deps.pool), workspaceId, async (tx) => {
    // openokr:allow-mutation: the token this request exists to issue. The
    // person's approval on the page is the authority, as a device approval
    // is for `okr login`; no token-authenticated caller can reach this.
    const [token] = await tx
      .insert(apiTokens)
      .values({
        workspaceId,
        memberId,
        name: `Agent sign-in: ${row.clientName}`,
        audience: "mcp",
        tokenHash: minted.hash,
        prefix: minted.prefix,
        scopes: [...row.requestedScopes],
        expiresAt: tokenExpiresAt,
        unusedExpiryDays: settings.tokenUnusedDays,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: apiTokens.id });
    const tokenId = (token as { id: string }).id;
    // openokr:allow-mutation: the session binding (D13), in the same
    // transaction as the token it names.
    await tx
      .insert(mcpSessions)
      .values({
        workspaceId,
        apiTokenId: tokenId,
        sessionHash: holderHash,
        protocolVersion,
        clientName: row.clientName,
        clientVersion: input.session?.clientVersion ?? null,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    // openokr:allow-mutation: the workspace chain's record of the sign-in
    // (§10), written in the transaction it describes. There is no Operation
    // here: the actor had no session until this row was written.
    await tx.insert(auditEvents).values({
      workspaceId,
      seq: null,
      actorMemberId: memberId,
      actorOperatorUserId: null,
      actorKind: "human",
      action: "agent_sign_in.completed",
      targetType: "api_token",
      targetId: tokenId,
      payload: {
        requestId: row.id,
        memberId,
        tokenId,
        newAccount,
        newWorkspace,
        joinedInvitation: false,
        channel: "mcp",
      },
      at: now,
      prevHash: null,
      rowHash: null,
    });
  });

  const [account] = await drizzle(deps.pool)
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return {
    state: "signed_in",
    token: minted.raw,
    tokenExpiresAt: tokenExpiresAt.toISOString(),
    scopes: [...row.requestedScopes],
    workspace: (await workspaceName(deps.pool, workspaceId)) ?? "",
    member: account?.name ?? "",
    newWorkspace,
  };
}

/**
 * Creates the account through Better Auth (D7), under the `agent_sign_in`
 * authority, so the one hook that decides who may have an account sees it
 * and the after hook makes the workspace as it does on the web. Verified,
 * because the approved link proved the mailbox. A random password nobody is
 * given, so Forgot password works later and nothing else does.
 */
async function createAgentAccount(
  auth: Auth,
  input: {
    readonly email: string;
    readonly name: string;
    readonly workspaceName?: string;
  },
): Promise<string> {
  const context = await auth.$context;
  const created = await withProvisioningAuthority(
    {
      kind: "agent_sign_in",
      ...(input.workspaceName ? { workspaceName: input.workspaceName } : {}),
    },
    () =>
      context.internalAdapter.createUser<{ id: string }>(
        { email: input.email, name: input.name, emailVerified: true },
        { method: "agent_sign_in" },
      ),
  );
  const hashed = await context.password.hash(
    randomBytes(32).toString("base64url"),
  );
  await context.internalAdapter.createAccount({
    userId: created.id,
    providerId: "credential",
    accountId: created.id,
    password: hashed,
  });
  return created.id;
}
