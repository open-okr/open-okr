import type { ConsentOAuthParams } from "@openokr/core";

/**
 * What the consent screen's email sign-in shares between its form, its
 * action, its waiting page and its status route (plan 0.12.0 S7). Not a
 * server action file, so it may export constants.
 */

/** The cookie that holds the request (agent-sign-up.md §13). */
export const CONSENT_HOLDER_COOKIE = "openokr-consent-holder";

/**
 * An hour: longer than a link (15 minutes) and the wait after approval (15
 * minutes) together, so the cookie never dies before the request does.
 */
export const CONSENT_HOLDER_MAX_AGE_SECONDS = 3600;

/** Each authorize parameter, with the name it has in the address. */
export const OAUTH_FIELDS: readonly (readonly [
  keyof ConsentOAuthParams,
  string,
])[] = [
  ["clientId", "client_id"],
  ["redirectUri", "redirect_uri"],
  ["codeChallenge", "code_challenge"],
  ["codeChallengeMethod", "code_challenge_method"],
  ["scope", "scope"],
  ["state", "state"],
  ["resource", "resource"],
];

/** The authorize address again, with every parameter it arrived with. */
export function authorizeQuery(oauth: ConsentOAuthParams): string {
  const query = new URLSearchParams({ response_type: "code" });
  for (const [key, name] of OAUTH_FIELDS) {
    if (oauth[key] !== "") {
      query.set(name, oauth[key]);
    }
  }
  return query.toString();
}

/** The waiting page for one request. The number is not a secret (§3.2). */
export function waitingPath(
  oauth: ConsentOAuthParams,
  requestId: string,
  number: number,
): string {
  return `/oauth/authorize/email?${authorizeQuery(oauth)}&request=${encodeURIComponent(requestId)}&number=${number}`;
}

/** Reads the authorize parameters from a query or a form. */
export function oauthFrom(read: (name: string) => string): ConsentOAuthParams {
  const value = (name: string) => read(name).trim().slice(0, 2048);
  return {
    clientId: value("client_id"),
    redirectUri: value("redirect_uri"),
    codeChallenge: value("code_challenge"),
    codeChallengeMethod: value("code_challenge_method") || "S256",
    scope: value("scope"),
    state: value("state"),
    resource: value("resource"),
  };
}

export type EmailSignInResult =
  | { readonly kind: "idle" }
  | { readonly kind: "invalid_email" }
  | { readonly kind: "limited"; readonly minutes: number }
  /** The switch is off or the instance cannot send mail. */
  | { readonly kind: "unavailable" }
  | { readonly kind: "refused_request"; readonly message: string }
  | { readonly kind: "failed" }
  | {
      readonly kind: "sso";
      readonly providerId: string;
      readonly protocol: "oidc" | "saml";
      readonly displayName: string;
    };

export const EMAIL_SIGN_IN_IDLE: EmailSignInResult = { kind: "idle" };

/** What the status route answers the waiting page. */
export type WaitingState =
  "pending" | "refused" | "expired" | "cancelled" | "limited" | "issued";
