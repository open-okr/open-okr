"use server";

import { randomBytes } from "node:crypto";
import {
  AgentSignInRefused,
  callerAddress,
  startConsentSignIn,
} from "@openokr/core";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { agentSignInDeps } from "../../../lib/agent-sign-in-deps";
import { getInstanceName } from "../../../lib/instance-name";
import { instanceIssuer } from "../../../lib/issuer";
import { getTranslations } from "../../../lib/translations";
import {
  CONSENT_HOLDER_COOKIE,
  CONSENT_HOLDER_MAX_AGE_SECONDS,
  type EmailSignInResult,
  oauthFrom,
  waitingPath,
} from "./email-state.ts";

/**
 * "Continue with your email" on the consent screen (docs/design/
 * agent-sign-up.md §13, plan 0.12.0 S7).
 *
 * **The holder is a cookie this browser alone holds.** Random, HttpOnly,
 * SameSite=Lax and scoped to the consent screen's path. Only its digest is
 * stored, so the request id in the waiting page's address is useless in any
 * other browser, exactly as an MCP session id is on the agent path.
 *
 * **The same request as the agent's**, with its origin marked: the same
 * switch, the same limits, the same mail and the same answer for every
 * address. An enforced single sign-on domain is the one thing told back,
 * because the sign-in page already tells it for the domain.
 */
export async function startEmailSignIn(
  _previous: EmailSignInResult,
  form: FormData,
): Promise<EmailSignInResult> {
  const field = (name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const email = field("email");
  if (email === "" || email.length > 254) {
    return { kind: "invalid_email" };
  }
  const oauth = oauthFrom(field);

  const holder = randomBytes(32).toString("base64url");
  const deps = agentSignInDeps();
  const { locale } = await getTranslations();

  let started: Awaited<ReturnType<typeof startConsentSignIn>>;
  try {
    started = await startConsentSignIn(deps, {
      email,
      oauth,
      holder,
      callerAddress: callerAddress(await headers()),
      issuer: instanceIssuer(),
      instanceName: await getInstanceName(),
      language: locale,
    });
  } catch (error) {
    // Not an address. By name: zod is core's dependency, not this app's.
    if (error instanceof Error && error.name === "ZodError") {
      return { kind: "invalid_email" };
    }
    if (error instanceof AgentSignInRefused) {
      return error.reason === "limit"
        ? { kind: "limited", minutes: error.retryAfterMinutes ?? 1 }
        : { kind: "unavailable" };
    }
    console.error(
      "consent email sign-in: start failed:",
      error instanceof Error ? error.message : String(error),
    );
    return { kind: "failed" };
  }

  if (started.kind === "invalid") {
    return { kind: "refused_request", message: started.message };
  }
  if (started.kind === "sso") {
    return {
      kind: "sso",
      providerId: started.providerId,
      protocol: started.protocol,
      displayName: started.displayName,
    };
  }

  (await cookies()).set(CONSENT_HOLDER_COOKIE, holder, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(deps.baseUrl).protocol === "https:",
    path: "/oauth/authorize",
    maxAge: CONSENT_HOLDER_MAX_AGE_SECONDS,
  });
  redirect(waitingPath(oauth, started.requestId, started.number));
}
