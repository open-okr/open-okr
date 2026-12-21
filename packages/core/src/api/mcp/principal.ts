/**
 * Who is calling the agent endpoint (AI-NATIVE-PLAN.md §8.1, completeness
 * review M-12).
 *
 * **Two ways in, and one principal out.** A hosted agent arrives with an OAuth
 * access token, minted after a person approved it on the consent screen. A
 * local agent that cannot open a browser, such as a coding agent or a desktop
 * assistant configured from a file, arrives with an agent token instead: an API
 * token the member minted for the `mcp` audience on their own tokens screen.
 * §8.1 names both: OAuth for the HTTP transport, and "scoped tokens remain for
 * local and scripted use".
 *
 * **The audiences stay apart.** A REST token presented here is refused, and an
 * agent token presented at the REST surface is refused there. That is read from
 * the stored row, not from the token's text, so a caller cannot talk its way
 * through a door by renaming its token. The prefix only chooses which table to
 * look in, and a lookup in the wrong table finds nothing.
 *
 * **Both carry the same authority.** One member in one workspace, narrowed by
 * `read`, `write` and `destructive`, the same three words for both. Scope is
 * checked before a tool runs and `can()` runs inside it, exactly as for a
 * grant, so an agent token is never a wider door than the consent screen.
 * Membership and suspension are read on every request for both.
 */

import { TOKEN_SCOPES } from "@openokr/db";
import type { Pool } from "pg";
import { type AccessRejection, resolveAccessToken } from "../oauth/resolve.ts";
import {
  audienceFromText,
  resolveApiToken,
  resolveApiTokenById,
  stampTokenUse,
  type TokenRejection,
} from "../tokens.ts";
import {
  closeSessionFor,
  type SessionRecord,
  sessionFor,
  stepUpScopesHeld,
} from "./sessions.ts";

interface PrincipalBase {
  readonly kind: "ok";
  readonly workspaceId: string;
  readonly memberId: string;
  /** The global user the actor is. A token is never its own principal. */
  readonly userId: string;
  readonly scopes: readonly string[];
}

/** A hosted agent, holding what a person approved on the consent screen. */
export interface GrantPrincipal extends PrincipalBase {
  readonly via: "grant";
  readonly grantId: string;
}

/** A local agent, holding a token its member minted for the agent endpoint. */
export interface AgentTokenPrincipal extends PrincipalBase {
  readonly via: "token";
  readonly tokenId: string;
  /**
   * Set when a session bound to this token carried the request (T5). Such a
   * session may ask for more, and `scopes` above already includes what a
   * person approved for it until `stepUpUntil`.
   */
  readonly session?: {
    readonly tokenScopes: readonly string[];
    readonly stepUpUntil: Date | null;
    /** What the client called itself, which a step-up request is named after. */
    readonly clientName: string | null;
  };
}

export type AgentRejection = AccessRejection | TokenRejection;

export type AgentPrincipal =
  | GrantPrincipal
  | AgentTokenPrincipal
  | { readonly kind: "rejected"; readonly reason: AgentRejection };

/**
 * Turns whatever bearer arrived at the agent endpoint into a principal.
 *
 * An API token, of either audience, is resolved as one and must be for `mcp`.
 * Anything else is resolved as an OAuth access token, which refuses every
 * string that is not one. Neither path can succeed with the other's secret.
 */
export async function resolveAgentPrincipal(
  pool: Pool,
  input: {
    readonly raw: string;
    /** The protected resource a grant must be bound to. */
    readonly resource: string;
    readonly now: Date;
  },
): Promise<AgentPrincipal> {
  if (audienceFromText(input.raw) !== null) {
    const resolved = await resolveApiToken(pool, {
      raw: input.raw,
      audience: "mcp",
      now: input.now,
    });
    if (resolved.kind === "rejected") {
      return resolved;
    }
    // The same stamp the REST surface leaves, so the tokens screen can say
    // which of somebody's tokens is still in an agent's configuration.
    await stampTokenUse(pool, {
      workspaceId: resolved.workspaceId,
      tokenId: resolved.tokenId,
      now: input.now,
    });
    return {
      kind: "ok",
      via: "token",
      tokenId: resolved.tokenId,
      workspaceId: resolved.workspaceId,
      memberId: resolved.memberId,
      userId: resolved.userId,
      scopes: resolved.scopes,
    };
  }

  const resolved = await resolveAccessToken(pool, input);
  if (resolved.kind === "rejected") {
    return resolved;
  }
  return {
    kind: "ok",
    via: "grant",
    grantId: resolved.grantId,
    workspaceId: resolved.workspaceId,
    memberId: resolved.memberId,
    userId: resolved.userId,
    scopes: resolved.scopes,
  };
}

/** What a session identifier presented without a token resolves to. */
export type SessionPrincipal =
  | AgentTokenPrincipal
  /** A signed identifier with no row: nobody has signed in through it yet. */
  | { readonly kind: "unbound" }
  | {
      readonly kind: "rejected";
      readonly reason: AgentRejection | "closed";
    };

/**
 * Resolves a session that carries no `Authorization` header, through the
 * agent token it is bound to (agent-sign-up.md D13, section 7.3).
 *
 * **From scratch on every request, as a header token is.** The session holds
 * the token's id, never its secret, and the token is then judged by every rule
 * a presented one meets: revoked, expired, unused too long, the member
 * suspended. A session bound to a grant is refused here, because a grant's
 * access token is short-lived and must be presented itself. A session idle
 * past `idleHours` is closed on the spot and refused.
 */
export async function resolveSessionPrincipal(
  pool: Pool,
  input: {
    readonly sessionId: string;
    readonly idleHours: number;
    readonly now: Date;
  },
): Promise<SessionPrincipal> {
  const session = await sessionFor(pool, input.sessionId);
  if (!session) {
    return { kind: "unbound" };
  }
  if (session.closedAt !== null || session.apiTokenId === null) {
    return { kind: "rejected", reason: "closed" };
  }
  const idleFor = input.now.getTime() - session.lastSeenAt.getTime();
  if (idleFor > input.idleHours * 3_600_000) {
    await closeSessionFor(pool, {
      workspaceId: session.workspaceId,
      sessionId: input.sessionId,
      now: input.now,
    });
    return { kind: "rejected", reason: "closed" };
  }
  const resolved = await resolveApiTokenById(pool, {
    workspaceId: session.workspaceId,
    tokenId: session.apiTokenId,
    audience: "mcp",
    now: input.now,
  });
  if (resolved.kind === "rejected") {
    return resolved;
  }
  await stampTokenUse(pool, {
    workspaceId: resolved.workspaceId,
    tokenId: resolved.tokenId,
    now: input.now,
  });
  return withSessionScopes(
    {
      kind: "ok",
      via: "token",
      tokenId: resolved.tokenId,
      workspaceId: resolved.workspaceId,
      memberId: resolved.memberId,
      userId: resolved.userId,
      scopes: resolved.scopes,
    },
    session,
    input.now,
  );
}

/**
 * An agent token's principal as one of its sessions holds it (T5,
 * agent-sign-up.md §14): the token's scopes, plus what a person approved for
 * this session alone while that approval lasts.
 *
 * **Never wider than the approval, and never on the token.** Another session
 * with the same token reads its own row and gets nothing from this one. The
 * union is computed per request, so every call, and every call nested in it
 * through the scope ceiling, is checked against what the session holds at
 * that moment.
 */
export function withSessionScopes(
  principal: AgentTokenPrincipal,
  session: Pick<SessionRecord, "stepUpScopes" | "stepUpUntil" | "clientName">,
  now: Date,
): AgentTokenPrincipal {
  const extra = stepUpScopesHeld(session, now);
  const held = new Set<string>([...principal.scopes, ...extra]);
  return {
    ...principal,
    // In the canonical order, so a refusal or a list names them the same way
    // a token's own scopes are named.
    scopes: TOKEN_SCOPES.filter((scope) => held.has(scope)),
    session: {
      tokenScopes: principal.scopes,
      stepUpUntil: extra.length > 0 ? session.stepUpUntil : null,
      clientName: session.clientName,
    },
  };
}

/**
 * The key one principal's rate limit is counted under.
 *
 * Per grant rather than per access token, because an access token lives an hour
 * and is replaced on refresh, and a limit that reset on every refresh would
 * limit nothing. Per agent token rather than per member, for the reason the
 * REST surface gives: two agents sharing one person's authority should not be
 * able to starve each other by accident.
 */
export function agentRateKey(
  principal: GrantPrincipal | AgentTokenPrincipal,
): string {
  return principal.via === "grant"
    ? `mcp:grant:${principal.grantId}`
    : `mcp:token:${principal.tokenId}`;
}
