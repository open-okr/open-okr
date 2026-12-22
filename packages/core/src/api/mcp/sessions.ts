/**
 * The session an external agent holds, recorded (P5-T09b).
 *
 * **A session is a record, never an authority.** Every request presents its own
 * access token and is resolved from scratch, so a session whose grant was
 * revoked a second ago is refused a second ago. What this table buys is that a
 * person can see what is connected, and that a support question about which
 * protocol version a client agreed to has an answer.
 *
 * **The identifier is hashed like every other secret here.** It is not a
 * credential and must never become one; storing the digest costs nothing and
 * means a table of live sessions is not a table of ways to attach to somebody's
 * stream if the transport ever comes to trust it.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  activeOnly,
  mcpSessions,
  type TokenScope,
  type WorkspaceTx,
  withOAuthSecret,
  withWorkspace,
} from "@openokr/db";
import { eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { hashSecret } from "../oauth/secrets.ts";

/**
 * The versions of the protocol this server speaks.
 *
 * Newest first, which is what a negotiation walks. Listed rather than taken
 * from the SDK so that upgrading the library cannot silently change what an
 * instance claims to support.
 */
export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

/** The version to answer with, or null when nothing overlaps. */
export function negotiateVersion(asked: string | null): string | null {
  if (!asked) {
    // A client that names none gets the oldest, which is what the
    // specification says a version-less request means.
    return SUPPORTED_PROTOCOL_VERSIONS[
      SUPPORTED_PROTOCOL_VERSIONS.length - 1
    ] as string;
  }
  return (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(asked)
    ? asked
    : null;
}

/**
 * The version an `initialize` answers with: the client's own when this server
 * speaks it, this server's newest otherwise.
 *
 * **The protocol library answers `initialize` with any version the library
 * knows**, which is a longer list than this server's. A client on a newer
 * release asked for 2025-11-25, was told 2025-11-25, sent it in the version
 * header on its next request, and was refused by `negotiateVersion` above:
 * every current agent failed to connect after a successful handshake (found
 * by the MCP test against the UAT instance, 9 October 2026). Settling the
 * version here, before the library sees the request, is the specification's
 * own rule: a server that does not support the requested version answers
 * with one it does support.
 */
export function initializeVersion(asked: unknown): string {
  return typeof asked === "string" &&
    (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(asked)
    ? asked
    : SUPPORTED_PROTOCOL_VERSIONS[0];
}

/**
 * Whether an origin header may open a session here.
 *
 * **This is the rebinding defence and it is not optional.** An agent runtime
 * often runs a local HTTP server; a page in a browser can be made to resolve a
 * name to a loopback address and then talk to it. The protocol's own guidance is
 * to validate `Origin`, and the only origin that has business here is the
 * instance's own. A request with no origin at all is a program rather than a
 * page, which is the ordinary case for an agent.
 */
export function originAllowed(origin: string | null, issuer: string): boolean {
  if (origin === null || origin === "") {
    return true;
  }
  try {
    return new URL(origin).origin === new URL(issuer).origin;
  } catch {
    return false;
  }
}

/**
 * What a session is bound to: the OAuth grant, or the agent token
 * (agent-sign-up.md D13, D14). Exactly one, which the table checks too.
 */
export type SessionBinding =
  | { readonly grantId: string; readonly apiTokenId?: undefined }
  | { readonly apiTokenId: string; readonly grantId?: undefined };

/** Records a session the transport just started. */
export async function recordSession(
  tx: WorkspaceTx,
  input: SessionBinding & {
    readonly workspaceId: string;
    readonly sessionId: string;
    readonly protocolVersion: string;
    readonly clientName?: string | null;
    readonly clientVersion?: string | null;
    readonly now: Date;
  },
): Promise<void> {
  // openokr:allow-mutation: the calling Operation's own transaction.
  await tx
    .insert(mcpSessions)
    .values({
      workspaceId: input.workspaceId,
      grantId: input.grantId ?? null,
      apiTokenId: input.apiTokenId ?? null,
      sessionHash: hashSecret(input.sessionId),
      protocolVersion: input.protocolVersion,
      clientName: input.clientName ?? null,
      clientVersion: input.clientVersion ?? null,
      lastSeenAt: input.now,
      createdAt: input.now,
      updatedAt: input.now,
    })
    // A transport that re-initialises an identifier it already used is one
    // session, not two.
    .onConflictDoNothing();
}

/** Marks a session closed, which a client asks for with a DELETE. */
export async function closeSession(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly sessionId: string;
    readonly now: Date;
  },
): Promise<void> {
  // openokr:allow-mutation: the calling Operation's own transaction.
  await tx
    .update(mcpSessions)
    .set({ closedAt: input.now, updatedAt: input.now })
    .where(
      activeOnly(
        mcpSessions,
        eq(mcpSessions.workspaceId, input.workspaceId),
        eq(mcpSessions.sessionHash, hashSecret(input.sessionId)),
        isNull(mcpSessions.closedAt),
      ),
    );
}

/** Records a session against a grant or a token, in its own transaction. */
export async function recordSessionFor(
  pool: Pool,
  input: SessionBinding & {
    readonly workspaceId: string;
    readonly sessionId: string;
    readonly protocolVersion: string;
    readonly clientName?: string | null;
    readonly clientVersion?: string | null;
    readonly now: Date;
  },
): Promise<void> {
  await withWorkspace(drizzle(pool), input.workspaceId, (tx) =>
    recordSession(tx, input),
  );
}

/** Closes one, the same way. */
export async function closeSessionFor(
  pool: Pool,
  input: {
    readonly workspaceId: string;
    readonly sessionId: string;
    readonly now: Date;
  },
): Promise<void> {
  await withWorkspace(drizzle(pool), input.workspaceId, (tx) =>
    closeSession(tx, input),
  );
}

export interface SessionRecord {
  /** The row's own id, which a step-up request names (T5). */
  readonly id: string;
  readonly workspaceId: string;
  /** Null for a session bound to an agent token (migration 0178, D13). */
  readonly grantId: string | null;
  /** The agent token the session is bound to, or null for a grant's. */
  readonly apiTokenId: string | null;
  readonly protocolVersion: string;
  /** What the client called itself at `initialize`. */
  readonly clientName: string | null;
  readonly lastSeenAt: Date;
  readonly closedAt: Date | null;
  /** What a person approved beyond the token, and until when (T5). */
  readonly stepUpScopes: readonly TokenScope[] | null;
  readonly stepUpUntil: Date | null;
}

/**
 * The session one identifier names, read before a workspace is known.
 *
 * Uses the same pre-tenant key the OAuth secrets do. Nothing authenticates from
 * this: it is here so a transport can find which workspace a resumed stream
 * belonged to, and the token on that request still decides everything.
 */
export async function sessionFor(
  pool: Pool,
  sessionId: string,
): Promise<SessionRecord | null> {
  const hash = hashSecret(sessionId);
  const row = await withOAuthSecret(drizzle(pool), hash, async (tx) => {
    const [found] = await tx
      .select({
        id: mcpSessions.id,
        workspaceId: mcpSessions.workspaceId,
        grantId: mcpSessions.grantId,
        apiTokenId: mcpSessions.apiTokenId,
        protocolVersion: mcpSessions.protocolVersion,
        clientName: mcpSessions.clientName,
        lastSeenAt: mcpSessions.lastSeenAt,
        closedAt: mcpSessions.closedAt,
        stepUpScopes: mcpSessions.stepUpScopes,
        stepUpUntil: mcpSessions.stepUpUntil,
      })
      .from(mcpSessions)
      .where(activeOnly(mcpSessions, eq(mcpSessions.sessionHash, hash)))
      .limit(1);
    return found;
  });
  return row ?? null;
}

/**
 * The scopes a step-up still gives this session at `now`, or none (T5,
 * agent-sign-up.md §14). Read on every request, so the moment `until` passes
 * the session is back to its token's scopes.
 */
export function stepUpScopesHeld(
  session: Pick<SessionRecord, "stepUpScopes" | "stepUpUntil">,
  now: Date,
): readonly TokenScope[] {
  if (
    !session.stepUpScopes ||
    !session.stepUpUntil ||
    session.stepUpUntil.getTime() <= now.getTime()
  ) {
    return [];
  }
  return session.stepUpScopes;
}

/**
 * Stamps a session as seen, so a person can tell live from abandoned.
 *
 * Best effort and deliberately outside the request's own work, exactly as a
 * token's use stamp is: a failed stamp must never fail a call that was
 * otherwise fine.
 */
export async function stampSessionUse(
  pool: Pool,
  input: {
    readonly workspaceId: string;
    readonly sessionId: string;
    readonly now: Date;
  },
): Promise<void> {
  try {
    await withWorkspace(drizzle(pool), input.workspaceId, async (tx) => {
      // openokr:allow-mutation: a use stamp, not domain state. Nothing reads it
      // to decide anything, which is why it does not go through the Operation
      // pipeline.
      await tx
        .update(mcpSessions)
        .set({ lastSeenAt: input.now })
        .where(
          activeOnly(
            mcpSessions,
            eq(mcpSessions.workspaceId, input.workspaceId),
            eq(mcpSessions.sessionHash, hashSecret(input.sessionId)),
          ),
        );
    });
  } catch {
    // Deliberately swallowed.
  }
}

/** The key session identifiers are signed with, derived from the auth secret. */
function sessionKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("openokr:mcp-session").digest();
}

function sessionMac(secret: string, nonce: string): string {
  return createHmac("sha256", sessionKey(secret))
    .update(nonce)
    .digest("base64url");
}

/**
 * A new session identifier, which the route hands back in the header:
 * `<32 random bytes>.<HMAC>`, keyed from `BETTER_AUTH_SECRET`
 * (agent-sign-up.md section 7.2).
 *
 * Generated here rather than by the transport, because the transport is
 * stateless and the session is this product's record rather than its memory.
 * **Signed** because a session at `?signin=email` has no row until somebody
 * signs in: the signature is the only way to tell an identifier this server
 * issued from one a caller made up.
 */
export function newSessionId(secret: string): string {
  const nonce = randomBytes(32).toString("base64url");
  return `${nonce}.${sessionMac(secret, nonce)}`;
}

/** Whether this server issued an identifier, by its signature alone. */
export function sessionIdIssued(secret: string, sessionId: string): boolean {
  const parts = sessionId.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1] || sessionId.length > 200) {
    return false;
  }
  const expected = Buffer.from(sessionMac(secret, parts[0]));
  const presented = Buffer.from(parts[1]);
  return (
    expected.length === presented.length && timingSafeEqual(expected, presented)
  );
}
