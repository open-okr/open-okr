/**
 * The waiting page's poll (docs/design/agent-sign-up.md §13, plan 0.12.0 S7).
 *
 * **The cookie is the credential.** The request id and the authorize
 * parameters come in the body, and the holder cookie set when the request
 * started decides whether this browser may see the request at all. A request
 * id from another browser reads as expired.
 *
 * **Issued means the code is already made.** The answer then carries the
 * client's own redirect with the code and the client's `state`, and the page
 * moves the browser there. The cookie is spent with it.
 *
 * **A post another site caused is refused with a 403**, and a caller polling
 * faster than the allowance is told to wait, as the approval page is.
 */
import {
  callerAddress,
  pollConsentSignIn,
  readAgentSignInSettings,
  redirectWith,
} from "@openokr/core";
import type { NextRequest } from "next/server";
import { agentSignInDeps } from "../../../../../lib/agent-sign-in-deps";
import { getAuth } from "../../../../../lib/auth";
import { instanceIssuer } from "../../../../../lib/issuer";
import { refuseCrossSite } from "../../../../../lib/same-origin";
import {
  CONSENT_HOLDER_COOKIE,
  oauthFrom,
  type WaitingState,
} from "../../email-state.ts";

export const dynamic = "force-dynamic";

const answer = (
  state: WaitingState,
  extra: Record<string, string> = {},
): Response =>
  Response.json(
    { state, ...extra },
    { headers: { "cache-control": "no-store" } },
  );

export async function POST(request: NextRequest): Promise<Response> {
  const crossSite = refuseCrossSite(request);
  if (crossSite) {
    return crossSite;
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body =
      typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
  } catch {
    return answer("expired");
  }
  const read = (name: string): string => {
    const value = body[name];
    return typeof value === "string" ? value : "";
  };

  const holder = request.cookies.get(CONSENT_HOLDER_COOKIE)?.value ?? "";
  const requestId = read("request").trim();
  if (holder.length < 16 || holder.length > 512 || requestId.length > 64) {
    return answer("expired");
  }

  const deps = agentSignInDeps();
  const settings = await readAgentSignInSettings(deps.pool);
  const limited = await deps.limiter.rateLimit(
    `agentSignIn:consentPoll:${callerAddress(request.headers)}`,
    settings.anonymousCallsPerMinute,
    60,
  );
  if (!limited.allowed) {
    return answer("limited");
  }

  const oauth = oauthFrom(read);
  const poll = await pollConsentSignIn(
    { ...deps, auth: getAuth() },
    { holder, requestId, oauth, issuer: instanceIssuer() },
  );

  if (poll.state === "issued") {
    const response = answer("issued", {
      location: redirectWith(oauth.redirectUri, {
        code: poll.code,
        state: oauth.state,
      }),
    });
    response.headers.append(
      "set-cookie",
      `${CONSENT_HOLDER_COOKIE}=; Path=/oauth/authorize; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
    return response;
  }
  // `slow_down` is the agent's word; to a page that polls on a timer it is
  // simply still waiting.
  return answer(poll.state === "slow_down" ? "pending" : poll.state);
}
