/**
 * The consent screen signs in by email (docs/design/agent-sign-up.md §13,
 * plan 0.12.0 S7).
 *
 * A hosted chat client can only do OAuth. Without this, a person nobody has
 * signed in at `/oauth/authorize` needs a password, and a new person the
 * whole of sign-up, before they can consent. Here they type their address
 * instead: the same request the agent path starts, with its origin marked
 * `consent_screen`, its holder the waiting browser's cookie and the authorize
 * parameters kept on the row.
 *
 * **Approval is the consent.** The approval page names the client, the scopes
 * and the workspace. Once approved, the waiting tab's poll issues the
 * authorisation code through the same functions the consent screen uses and
 * the browser goes to the client's redirect. No browser session is created
 * (D17) and no agent token is minted: the client gets its grant the OAuth way.
 *
 * **The parameters must not move.** The poll carries the authorize
 * parameters the waiting tab holds, and any that differ from the row's
 * refuse the code, so a changed redirect or challenge gets nothing.
 *
 * Start, the limits, the mail, approval and the audit of each are the agent
 * path's own (`agent-sign-in.ts`); this file adds the start's OAuth checks
 * and the completion that ends in a code.
 */

import {
  type AgentSignInRefusal,
  activeOnly,
  agentSignInRequests,
  auditEvents,
  enqueueOutbox,
  TOKEN_SCOPES,
  type TokenScope,
  withAgentRequest,
  withContext,
  withWorkspace,
  workspaceMembers,
} from "@openokr/db";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import {
  approveAuthorisation,
  checkAuthoriseRequest,
  checkAuthoriseRequestForVisitor,
} from "../api/oauth/consent.ts";
import { resourceIdentifier } from "../api/oauth/discovery.ts";
import { hashSecret } from "../api/oauth/secrets.ts";
import { appendInstanceAuditInTx } from "../audit/instance-chain.ts";
import { AGENT_SIGN_IN_MAIL_TOPIC } from "../mail/agent-sign-in.ts";
import { provisionWorkspaceForUser } from "../workspaces/provisioning.ts";
import {
  type AgentSignInCompletionDeps,
  type AgentSignInDeps,
  agentSignInStatus,
  classifyAgentSignIn,
  createAgentAccount,
  finishedState,
  NEW_WORKSPACES_KEY,
  openDetails,
  readAgentSignInSettings,
  startAgentSignIn,
} from "./agent-sign-in.ts";
import { verifiedEnforcedProviderForSignUp } from "./sso-enforcement.ts";

/** The authorize request as the consent screen received it. */
export interface ConsentOAuthParams {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: string;
  readonly scope: string;
  readonly state: string;
  readonly resource: string;
}

/** Every key kept on the row and compared on completion (§13). */
const OAUTH_KEYS = [
  "clientId",
  "redirectUri",
  "codeChallenge",
  "codeChallengeMethod",
  "scope",
  "state",
  "resource",
] as const satisfies readonly (keyof ConsentOAuthParams)[];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asRecord(params: ConsentOAuthParams): Record<string, string> {
  return Object.fromEntries(OAUTH_KEYS.map((key) => [key, params[key]]));
}

function sameParams(
  stored: Record<string, string> | null,
  given: ConsentOAuthParams,
): boolean {
  if (stored === null) {
    return false;
  }
  return OAUTH_KEYS.every((key) => (stored[key] ?? "") === given[key]);
}

// ---------------------------------------------------------------------------
// start

const emailInput = z.string().trim().email().max(254);

export type ConsentSignInStarted =
  | {
      readonly kind: "started";
      readonly requestId: string;
      readonly number: number;
      readonly expiresAt: string;
      readonly pollSeconds: number;
    }
  /** An enforced single sign-on domain goes to its provider (§13). */
  | {
      readonly kind: "sso";
      readonly providerId: string;
      readonly protocol: "oidc" | "saml";
      readonly displayName: string;
    }
  /** The authorize request itself is refused; nothing was written. */
  | { readonly kind: "invalid"; readonly message: string };

/**
 * Starts a consent screen request. Throws `AgentSignInRefused` for the
 * switch, an instance without mail and the limits, exactly as the agent
 * path does, and a `ZodError` for something that is not an address.
 *
 * The authorize request is checked again first: the screen checked it to
 * decide what to draw, and the form's fields travelled through a browser.
 */
export async function startConsentSignIn(
  deps: AgentSignInDeps,
  input: {
    readonly email: string;
    readonly oauth: ConsentOAuthParams;
    /** The waiting browser's cookie, raw. Stored as a digest. */
    readonly holder: string;
    readonly callerAddress: string;
    readonly issuer: string;
    readonly instanceName?: string;
    readonly language?: string;
  },
): Promise<ConsentSignInStarted> {
  const email = emailInput.parse(input.email);
  const check = await checkAuthoriseRequestForVisitor(deps.pool, {
    request: { ...input.oauth, responseType: "code" },
    issuer: input.issuer,
    ...(input.instanceName ? { instanceName: input.instanceName } : {}),
  });
  if (check.kind === "refused") {
    return {
      kind: "invalid",
      message:
        check.refusal.kind === "show"
          ? check.refusal.message
          : check.refusal.description,
    };
  }

  // The same domain rule the sign-in page shows its provider for. Domain
  // level only, so it says nothing about whether the address has an account.
  const provider = await verifiedEnforcedProviderForSignUp(deps.pool, email);
  if (provider) {
    return {
      kind: "sso",
      providerId: provider.providerId,
      protocol: provider.kind,
      displayName: provider.displayName,
    };
  }

  const scopes = check.scopes.filter((scope): scope is TokenScope =>
    (TOKEN_SCOPES as readonly string[]).includes(scope),
  );
  const started = await startAgentSignIn(deps, {
    email,
    clientName: check.clientName,
    holder: input.holder,
    callerAddress: input.callerAddress,
    origin: "consent_screen",
    oauthParams: asRecord(input.oauth),
    ...(scopes.length > 0 ? { scopes } : {}),
    ...(input.language ? { language: input.language } : {}),
  });
  return { kind: "started", ...started };
}

// ---------------------------------------------------------------------------
// poll and complete

export type ConsentSignInPoll =
  | {
      readonly state:
        | "pending"
        | "slow_down"
        | "refused"
        | "expired"
        | "cancelled";
    }
  /** Approved and completed: the code for the client's redirect. */
  | { readonly state: "issued"; readonly code: string };

/**
 * One poll from the waiting tab. Pending until the person approves on the
 * page; the first poll after that completes, once, and answers the code.
 */
export async function pollConsentSignIn(
  deps: AgentSignInCompletionDeps,
  input: {
    readonly holder: string;
    readonly requestId: string;
    readonly oauth: ConsentOAuthParams;
    readonly issuer: string;
  },
): Promise<ConsentSignInPoll> {
  const status = await agentSignInStatus(deps, input);
  if (status.state === "stepped_up") {
    // A step-up is a signed-in session's (T5), never a waiting browser's.
    return { state: "expired" };
  }
  if (status.state !== "approved") {
    return status;
  }
  return completeConsentSignIn(deps, input);
}

/**
 * Completes an approved consent screen request, once (D5): decided again,
 * claimed, the account and workspace found or made as on the agent path,
 * then the grant and the code in one transaction with the audit row.
 */
async function completeConsentSignIn(
  deps: AgentSignInCompletionDeps,
  input: {
    readonly holder: string;
    readonly requestId: string;
    readonly oauth: ConsentOAuthParams;
    readonly issuer: string;
  },
): Promise<ConsentSignInPoll> {
  const now = deps.now?.() ?? new Date();
  if (!UUID.test(input.requestId) || input.holder.length < 16) {
    return { state: "expired" };
  }
  const holderHash = hashSecret(input.holder);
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
  if (row?.origin !== "consent_screen") {
    return { state: "expired" };
  }
  const finished = finishedState(row, now);
  if (finished) {
    return finished.state === "approved" || finished.state === "stepped_up"
      ? { state: "expired" }
      : finished;
  }
  if (row.approvedAt === null) {
    return { state: "pending" };
  }
  // A changed redirect, challenge or client gets nothing. The row is left
  // as it is: the tab that holds the real parameters may still finish it.
  if (!sameParams(row.oauthParams, input.oauth)) {
    return { state: "refused" };
  }
  const details = openDetails(deps.ring, row);
  if (!details) {
    return { state: "expired" };
  }

  const refuse = async (
    refusal: AgentSignInRefusal,
  ): Promise<ConsentSignInPoll> => {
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
    return { state: "refused" };
  };

  // Decided again (§4), as the agent path does at completion.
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

  // The claim: only the poll that sets `consumed_at` goes on.
  const claimed = await withContext(
    drizzle(deps.pool),
    {
      agentRequestHash: holderHash,
      ...(row.workspaceId !== null ? { workspaceId: row.workspaceId } : {}),
    },
    async (tx) => {
      // openokr:allow-mutation: claiming the request is what makes "two
      // polls issue once" a property of the database.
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

  let userId: string;
  let workspaceId: string;
  let newAccount = false;
  let newWorkspace = false;
  if (connecting) {
    userId = row.approvedUserId as string;
    workspaceId = row.workspaceId as string;
  } else {
    const name = details.name ?? (details.email.split("@")[0] as string);
    if (current.userId) {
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
    const provisioned = await provisionWorkspaceForUser(
      deps.pool,
      { id: userId, name },
      details.workspaceName ? { name: details.workspaceName } : {},
    );
    workspaceId = provisioned.workspaceId;
    newWorkspace = true;
  }

  return withWorkspace(
    drizzle(deps.pool),
    workspaceId,
    async (tx): Promise<ConsentSignInPoll> => {
      // Checked again: the client may have been revoked, or its redirect
      // edited, while the person read the mail.
      const check = await checkAuthoriseRequest(tx, {
        request: { ...input.oauth, responseType: "code" },
        issuer: input.issuer,
      });
      if (check.kind === "refused") {
        return { state: "refused" };
      }
      const [member] = await tx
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
        .limit(1);
      if (!member) {
        return { state: "refused" };
      }
      const issued = await approveAuthorisation(tx, {
        workspaceId,
        memberId: member.id,
        clientRowId: check.clientRowId,
        scopes: check.scopes,
        redirectUri: input.oauth.redirectUri,
        challenge: input.oauth.codeChallenge,
        challengeMethod: input.oauth.codeChallengeMethod,
        resource: resourceIdentifier(input.issuer),
        now,
      });
      // openokr:allow-mutation: the workspace chain's record of the sign-in
      // (§10), in the transaction that made the grant. There is no Operation
      // here: the person has no session and gets none (D17).
      await tx.insert(auditEvents).values({
        workspaceId,
        seq: null,
        actorMemberId: member.id,
        actorOperatorUserId: null,
        actorKind: "human",
        action: "agent_sign_in.completed",
        targetType: "oauth_grant",
        targetId: issued.grantId,
        payload: {
          requestId: row.id,
          memberId: member.id,
          grantId: issued.grantId,
          newAccount,
          newWorkspace,
          joinedInvitation: false,
          channel: "oauth",
        },
        at: now,
        prevHash: null,
        rowHash: null,
      });
      return { state: "issued", code: issued.code };
    },
  );
}
