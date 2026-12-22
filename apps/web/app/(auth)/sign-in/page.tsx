"use client";

import {
  Button,
  CodeInput,
  EmailInput,
  SecretInput,
  useTranslations,
} from "@openokr/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "../../../lib/auth-client";
import { DemoPill } from "../../../lib/demo-pill";
import { useInstanceName } from "../../../lib/instance-name-context";
import { safeNextPath } from "../../../lib/safe-next";
import { AuthCard, FormError } from "../auth-card";
import { ResendLink, useLinkHours } from "../resend-link";
import { VisitorLanguageMenu } from "../visitor-language-menu";

/**
 * What Better Auth answers a sign-in with while the account is being erased
 * (`ACCOUNT_BEING_DELETED_CODE` in core's `account-deletion.ts`). Written out
 * here because this page runs in the browser, which may not load core.
 */
const ACCOUNT_BEING_DELETED_CODE = "ACCOUNT_BEING_DELETED";

interface SSOProvider {
  id: string;
  displayName: string;
  /**
   * Which protocol, because the two start differently (P8-T07c-b).
   *
   * Absent on an instance that has not been upgraded, and `oidc` is the
   * right reading of that: every provider configured before the column
   * existed is one.
   */
  kind?: "oidc" | "saml";
}

/** One of the people a visitor may be on a demo instance (P8-T13c). */
interface DemoPersona {
  name: string;
  email: string;
  title: string;
}

/**
 * Sign in (screen S-35): password, passkey, SSO where configured, and the
 * one-time code challenge when a second factor is enrolled.
 */
export default function SignInPage() {
  const { t } = useTranslations();
  // The instance this is, not the software it runs (M-33).
  const instanceName = useInstanceName();

  const [error, setError] = useState("");
  // A sign-in hold, in whole minutes, kept apart from `error` because its
  // message carries a link to the reset page (account-lockout.md D12).
  const [heldMinutes, setHeldMinutes] = useState<number | null>(null);
  // The address Better Auth said waits to be confirmed, which it says only
  // after the password matched, so a new link can be offered for it
  // (plan 0.8.0 S3).
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const linkHours = useLinkHours();
  const clearError = () => {
    setError("");
    setHeldMinutes(null);
    setUnconfirmed(null);
  };
  const [pending, setPending] = useState(false);
  // The passkey or provider button that started a call, so only it spins. Set
  // before the call and cleared after it: Back from a provider can restore this
  // page from the browser cache, and a key left set would show a stuck button.
  const [acting, setActing] = useState<string | null>(null);
  const [challenge, setChallenge] = useState(false);
  const [code, setCode] = useState("");
  const [ssoProviders, setSsoProviders] = useState<SSOProvider[]>([]);
  const [personas, setPersonas] = useState<DemoPersona[]>([]);
  const [demoPassword, setDemoPassword] = useState<string | null>(null);
  // The instance says it is a demonstration, whether or not it lists anybody
  // to sign in as (plan 0.8.0 D1).
  const [demo, setDemo] = useState(false);
  // A change-of-email link opened signed out sends the person here, and it
  // works only inside their session (account-self-service.md D19, plan 0.8.0
  // Y4). Read from the address bar once, after the first render, so the page
  // needs no suspense boundary for it.
  const [openLinkAgain, setOpenLinkAgain] = useState(false);
  // A deletion was just asked for, and this is the day it runs (account-
  // deletion.md §3.1, plan 0.8.0 Y7). Read the same way, for the same reason.
  const [deletionOn, setDeletionOn] = useState<string | null>(null);
  // Where the person was going before the proxy sent them here, when that is
  // a path on this instance (lib/safe-next.ts). Kept for the sign-up link.
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setNext(safeNextPath(query.get("next")));
    setOpenLinkAgain(query.get("notice") === "email-change");
    const on = query.get("on");
    setDeletionOn(
      query.get("notice") === "deletion" && on && /^\d{4}-\d{2}-\d{2}$/.test(on)
        ? on
        : null,
    );
  }, []);

  // Load SSO providers for buttons. Non-blocking: the password form renders
  // immediately and the buttons appear when the fetch completes.
  //
  // **Asked again once an address is typed** (completeness review H-03). On
  // the managed cloud the instance lists nothing to a visitor who has said
  // nothing, because every customer shares this page; given an address it
  // answers with the provider for that domain. A self-hosted instance lists
  // its own providers either way.
  const loadProviders = (email?: string) => {
    const query = email ? `?email=${encodeURIComponent(email)}` : "";
    fetch(`/api/sso-providers${query}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.providers)) {
          setSsoProviders(data.providers);
        }
      })
      .catch(() => {
        // SSO buttons simply do not appear if the fetch fails.
      });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the first load only; a typed address reloads through the field's blur.
  useEffect(() => {
    loadProviders();
  }, []);

  /**
   * Who a visitor may sign in as, on a demo instance (P8-T13c).
   *
   * Empty on every other kind of instance, and the panel then does not render
   * at all. Non-blocking, like the provider list above: the password form is
   * what this page is for and it must not wait on anything.
   */
  useEffect(() => {
    fetch("/api/demo-personas")
      .then((r) => r.json())
      .then((data) => {
        setDemo(data?.demo === true);
        if (Array.isArray(data?.personas) && data.personas.length > 0) {
          setPersonas(data.personas);
          setDemoPassword(
            typeof data.password === "string" ? data.password : null,
          );
        }
      })
      .catch(() => {
        // Not a demo, or the instance could not say. Either way, no panel.
      });
  }, []);

  /**
   * Fills the form rather than signing in, so the visitor sees what it did.
   *
   * Not named `usePersona`: the hook rule reads a `use` prefix as a hook and
   * refuses it inside a callback, which is right about the convention and
   * wrong about this function.
   */
  const fillForPersona = (email: string) => {
    const form = document.querySelector("form");
    const address = form?.querySelector<HTMLInputElement>(
      'input[name="email"]',
    );
    const secret = form?.querySelector<HTMLInputElement>(
      'input[name="password"]',
    );
    if (address) {
      address.value = email;
    }
    if (secret && demoPassword) {
      secret.value = demoPassword;
    }
    secret?.focus();
  };

  // Every sign-in, password, code, passkey, SSO or social, lands on the
  // continue route, which applies the chosen language, notices a deletion
  // just cancelled and checks `next` on the server. The value only ever sits
  // after `?` here, so the browser never navigates to it directly.
  const continuePath = next
    ? `/sign-in/continue?next=${encodeURIComponent(next)}`
    : "/sign-in/continue";

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearError();
    setPending(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));

    const { data, error: failure } = await authClient.signIn.email({
      email,
      password: String(form.get("password")),
    });
    setPending(false);

    if (failure) {
      // Held: too many wrong passwords for this address. The wait comes in
      // the body, and the same answer is given whether or not the account
      // exists (account-lockout.md D12).
      if (failure.status === 429 && failure.code === "SIGN_IN_HELD") {
        const seconds = Number(
          (failure as { retryAfterSeconds?: unknown }).retryAfterSeconds,
        );
        setHeldMinutes(
          Math.max(
            1,
            Math.ceil((Number.isFinite(seconds) ? seconds : 60) / 60),
          ),
        );
        return;
      }
      if (failure.code === "EMAIL_NOT_VERIFIED") {
        setUnconfirmed(email);
      }
      // The run is erasing the account (account-deletion.md §3.3). Said only
      // after the password matched, so it confirms nothing to a guesser.
      if (failure.code === ACCOUNT_BEING_DELETED_CODE) {
        setError(t("auth.signIn.accountBeingDeleted"));
        return;
      }
      // Deliberately the same message whether the address is unknown or the
      // password is wrong: saying which would confirm who has an account.
      setError(
        failure.status === 429
          ? t("auth.signIn.tooManyAttempts")
          : // Better Auth answers this only after the password matched, so
            // saying it confirms nothing to somebody guessing (BUG-028).
            failure.code === "EMAIL_NOT_VERIFIED"
            ? t("auth.signIn.confirmYourEmailFirst")
            : t("auth.signIn.thoseDetailsDidNotMatch"),
      );
      return;
    }

    if ((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
      setChallenge(true);
      return;
    }
    // A full load, not router.push: the root layout holds <html lang dir> and
    // the catalogue, and a soft navigation keeps the signed-out one. The
    // continue route decides where to land, on the server.
    window.location.assign(continuePath);
  };

  // Called by the code field once its sixth digit is in, and by Verify.
  // A wrong code empties the cells, so the next attempt starts at the first.
  const verify = async (entered: string) => {
    clearError();
    setPending(true);
    const { error: failure } = await authClient.twoFactor.verifyTotp({
      code: entered,
    });
    setPending(false);

    if (failure) {
      setCode("");
      setError(
        failure.code === ACCOUNT_BEING_DELETED_CODE
          ? t("auth.signIn.accountBeingDeleted")
          : t("auth.signIn.thatCodeWasNotRight"),
      );
      return;
    }
    // A full load, not router.push: the root layout holds <html lang dir> and
    // the catalogue, and a soft navigation keeps the signed-out one. The
    // continue route decides where to land, on the server.
    window.location.assign(continuePath);
  };

  const signInWithPasskey = async () => {
    clearError();
    setActing("passkey");
    const result = await authClient.signIn.passkey();
    setActing(null);
    if (result?.error) {
      setError(
        "code" in result.error &&
          result.error.code === ACCOUNT_BEING_DELETED_CODE
          ? t("auth.signIn.accountBeingDeleted")
          : t("auth.signIn.thatPasskeyDidNotWork"),
      );
      return;
    }
    // A full load, not router.push: the root layout holds <html lang dir> and
    // the catalogue, and a soft navigation keeps the signed-out one. The
    // continue route decides where to land, on the server.
    window.location.assign(continuePath);
  };

  if (challenge) {
    return (
      <AuthCard
        title={t("auth.signIn.enterYourCode")}
        description={t("auth.signIn.openYourAuthenticatorApp")}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            verify(code);
          }}
          className="flex flex-col gap-3"
        >
          <CodeInput
            label={t("auth.signIn.sixDigitCode")}
            groups={[6]}
            characters="digits"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={setCode}
            onComplete={verify}
            busy={pending}
            error={error || null}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={code.length < 6}
            pending={pending}
          >
            {pending ? t("auth.signIn.checking") : t("auth.signIn.verify")}
          </Button>
        </form>
        <p className="text-sm text-ink-3">
          {t("auth.signIn.lostYourPhoneUse")}{" "}
          <Link
            href={
              next
                ? `/backup-code?next=${encodeURIComponent(next)}`
                : "/backup-code"
            }
            className="font-medium text-brand-text hover:underline"
          >
            {t("auth.signIn.backupCodePage")}
          </Link>
          .
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.signIn.heading", { instanceName })}
      badge={demo ? <DemoPill /> : undefined}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={
              next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"
            }
            className="font-medium text-brand-text hover:underline"
          >
            {t("common.createAnAccount")}
          </Link>
          <VisitorLanguageMenu />
        </div>
      }
    >
      <div role="status" aria-live="polite" className="contents">
        {deletionOn ? (
          <p
            data-testid="deletion-requested"
            className="mb-3 rounded-md bg-info-bg px-2.5 py-1.5 text-xs font-medium text-info"
          >
            {t("auth.signIn.deletionRequested", {
              date: new Date(`${deletionOn}T00:00:00Z`).toLocaleDateString(
                undefined,
                {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                },
              ),
            })}
          </p>
        ) : null}
        {openLinkAgain ? (
          <p
            data-testid="open-link-again"
            className="mb-3 rounded-md bg-info-bg px-2.5 py-1.5 text-xs font-medium text-info"
          >
            {t("auth.signIn.openTheLinkAgain")}
          </p>
        ) : null}
      </div>
      <form onSubmit={signIn} className="flex flex-col gap-3">
        <EmailInput
          label={t("people.detail.profileForm.email")}
          name="email"
          autoComplete="username webauthn"
          required
          onBlur={(event) => {
            const address = event.currentTarget.value.trim();
            if (address.includes("@")) {
              loadProviders(address);
            }
          }}
        />
        <SecretInput
          label={t("auth.signIn.password")}
          name="password"
          autoComplete="current-password"
          required
        />
        <Link
          href="/forgot-password"
          className="self-end text-sm font-medium text-brand-text hover:underline"
        >
          {t("auth.signIn.forgotYourPassword")}
        </Link>
        <Button
          type="submit"
          variant="primary"
          disabled={acting !== null}
          pending={pending}
        >
          {pending ? t("auth.signIn.signingIn") : t("setup.account.signIn")}
        </Button>
      </form>
      <Button
        type="button"
        variant="default"
        disabled={acting !== null}
        pending={acting === "passkey"}
        onClick={signInWithPasskey}
      >
        {t("auth.signIn.signInWithA")}
      </Button>

      {ssoProviders.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-ink/10 pt-3">
          <p className="text-center text-xs text-ink-3">
            {t("auth.signIn.orSignInWith")}
          </p>
          {ssoProviders.map((provider) => (
            <Button
              key={provider.id}
              type="button"
              variant="default"
              disabled={acting !== null}
              pending={acting === `sso:${provider.id}`}
              onClick={async () => {
                clearError();
                setActing(`sso:${provider.id}`);
                // **Two protocols, two calls** (P8-T07c-b). SAML starts at
                // `signIn.sso`, and sending it to `signIn.social` reached a
                // provider `genericOAuth` had never been given, which failed
                // with nothing a person could act on.
                // Cleared in a `finally`, so a call that rejects never leaves
                // every sign-in button disabled.
                let result: Awaited<
                  ReturnType<
                    | typeof authClient.signIn.sso
                    | typeof authClient.signIn.social
                  >
                >;
                try {
                  result =
                    provider.kind === "saml"
                      ? await authClient.signIn.sso({
                          providerId: provider.id,
                          callbackURL: continuePath,
                        })
                      : await authClient.signIn.social({
                          provider: provider.id as "github",
                          callbackURL: continuePath,
                        });
                } finally {
                  setActing(null);
                }
                if (result?.error) {
                  setError(
                    t("auth.signIn.providerCouldNotBeReached", {
                      provider: provider.displayName,
                    }),
                  );
                }
              }}
            >
              {provider.displayName}
            </Button>
          ))}
        </div>
      )}

      {personas.length > 0 && (
        <div
          className="flex flex-col gap-2 border-t border-ink/10 pt-3"
          data-testid="demo-personas"
        >
          <p className="text-xs text-ink-3">
            {t("auth.signIn.thisIsADemonstrationInstance")}
          </p>
          <div className="flex flex-col gap-1">
            {personas.map((persona) => (
              <button
                key={persona.email}
                type="button"
                data-testid={`persona-${persona.email}`}
                onClick={() => fillForPersona(persona.email)}
                className="flex flex-col gap-0.5 rounded-md border border-line px-2.5 py-1.5 text-start hover:border-ink-4"
              >
                <span className="text-xs font-semibold text-ink">
                  {persona.name}
                </span>
                <span className="text-xs text-ink-3">
                  {persona.title} · {persona.email}
                </span>
              </button>
            ))}
          </div>
          {demoPassword ? (
            <p className="text-xs text-ink-3">
              {t("auth.signIn.thePasswordIsForAllOfThem", {
                password: demoPassword,
              })}
            </p>
          ) : null}
        </div>
      )}

      <FormError>
        {heldMinutes !== null ? (
          <>
            {heldMinutes === 1
              ? t("auth.signIn.heldForAMinute")
              : t("auth.signIn.heldForMinutes", { minutes: heldMinutes })}{" "}
            <Link href="/forgot-password" className="underline">
              {t("auth.signIn.resetYourPassword")}
            </Link>
          </>
        ) : (
          error
        )}
      </FormError>
      {unconfirmed !== null && linkHours !== null ? (
        <ResendLink email={unconfirmed} hours={linkHours} wording="direct" />
      ) : null}
    </AuthCard>
  );
}
