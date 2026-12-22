"use client";

import { Button, TextInput, useTranslations } from "@openokr/ui";
import { useActionState, useEffect, useState } from "react";
import { authClient } from "../../../lib/auth-client";
import { startEmailSignIn } from "./email-actions.ts";
import { EMAIL_SIGN_IN_IDLE, OAUTH_FIELDS } from "./email-state.ts";

/**
 * "Continue with your email", the consent screen's first choice for somebody
 * nobody has signed in (docs/design/agent-sign-up.md §13, plan 0.12.0 S7).
 *
 * One field, the address. The action answers the same way for every address
 * and moves the browser to the waiting page; the only exception is a domain
 * that enforces single sign-on, which is sent to its provider and comes back
 * here, as the sign-in page does.
 */
export function EmailSignInForm({
  params,
  continuePath,
}: {
  /** The authorize parameters by their address names. */
  readonly params: Readonly<Record<string, string>>;
  /** Where a single sign-on returns to: this consent screen. */
  readonly continuePath: string;
}) {
  const { t } = useTranslations();
  const [state, formAction, pending] = useActionState(
    startEmailSignIn,
    EMAIL_SIGN_IN_IDLE,
  );
  const [ssoFailed, setSsoFailed] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind !== "sso") {
      return;
    }
    const go = async () => {
      const result =
        state.protocol === "saml"
          ? await authClient.signIn.sso({
              providerId: state.providerId,
              callbackURL: continuePath,
            })
          : await authClient.signIn.social({
              provider: state.providerId as "github",
              callbackURL: continuePath,
            });
      if (result?.error) {
        setSsoFailed(state.displayName);
      }
    };
    void go();
  }, [state, continuePath]);

  const problem =
    state.kind === "invalid_email"
      ? t("oauth.authorize.email.invalidEmail")
      : state.kind === "limited"
        ? t("oauth.authorize.email.limited", { minutes: state.minutes })
        : state.kind === "unavailable"
          ? t("oauth.authorize.email.unavailable")
          : state.kind === "refused_request"
            ? state.message
            : state.kind === "failed"
              ? t("oauth.authorize.email.failed")
              : ssoFailed
                ? t("auth.signIn.providerCouldNotBeReached", {
                    provider: ssoFailed,
                  })
                : null;

  return (
    <form
      action={formAction}
      aria-busy={pending}
      className="flex flex-col gap-3"
      data-testid="consent-email-form"
    >
      {OAUTH_FIELDS.map(([, name]) => (
        <input
          key={name}
          type="hidden"
          name={name}
          value={params[name] ?? ""}
        />
      ))}
      <TextInput
        label={t("oauth.authorize.email.label")}
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        description={t("oauth.authorize.email.description")}
        error={problem}
      />
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        pending={pending || state.kind === "sso"}
      >
        {t("oauth.authorize.email.continue")}
      </Button>
    </form>
  );
}
