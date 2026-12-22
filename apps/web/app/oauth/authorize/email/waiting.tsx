"use client";

import type { ConsentOAuthParams } from "@openokr/core";
import { useTranslations } from "@openokr/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { OAUTH_FIELDS, type WaitingState } from "../email-state.ts";

/** RFC 8628's interval, as the agent path polls (`AGENT_SIGN_IN_POLL_SECONDS`). */
const POLL_MS = 5_500;

/**
 * The number, and the poll that follows the request until it ends
 * (plan 0.12.0 S7). On `issued` the browser goes to the client's own address
 * with the code; every other ending is said here, with a way to start again.
 */
export function WaitingForApproval({
  requestId,
  number,
  oauth,
  authorizePath,
  instanceName,
}: {
  readonly requestId: string;
  readonly number: number;
  readonly oauth: ConsentOAuthParams;
  readonly authorizePath: string;
  readonly instanceName: string;
}) {
  const { t } = useTranslations();
  const [state, setState] = useState<WaitingState | "error">("pending");

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const body: Record<string, string> = { request: requestId };
    for (const [key, name] of OAUTH_FIELDS) {
      body[name] = oauth[key];
    }

    const poll = async () => {
      let next: WaitingState | "error" = "error";
      let location = "";
      try {
        const response = await fetch("/oauth/authorize/email/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        });
        if (response.ok) {
          const answer = (await response.json()) as {
            state?: WaitingState;
            location?: string;
          };
          next = answer.state ?? "error";
          location = answer.location ?? "";
        }
      } catch {
        next = "error";
      }
      if (stopped) {
        return;
      }
      if (next === "issued" && location !== "") {
        setState("issued");
        // The client's own address, which the server checked against the
        // addresses it registered before making the code.
        window.location.assign(location);
        return;
      }
      setState(next);
      if (next === "pending" || next === "limited" || next === "error") {
        timer = setTimeout(poll, POLL_MS);
      }
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [requestId, oauth]);

  const ended =
    state === "refused" || state === "expired" || state === "cancelled";

  return (
    <div className="flex flex-col gap-3 text-sm text-ink-2">
      <p>
        {t("oauth.authorize.email.openTheMail", { instance: instanceName })}
      </p>
      <p
        className="text-center text-4xl font-bold tabular-nums text-ink"
        data-testid="consent-email-number"
      >
        {number}
      </p>
      <p className="text-ink-3">{t("oauth.authorize.email.guard")}</p>
      <p
        role="status"
        aria-live="polite"
        data-testid="consent-email-outcome"
        className={
          ended || state === "error"
            ? "rounded-md bg-bad-bg px-2.5 py-2 text-bad"
            : "text-ink-3"
        }
      >
        {state === "issued"
          ? t("oauth.authorize.email.issued")
          : state === "refused"
            ? t("oauth.authorize.email.refused")
            : state === "expired" || state === "cancelled"
              ? t("oauth.authorize.email.expired")
              : state === "error"
                ? t("oauth.authorize.email.pollFailed")
                : t("oauth.authorize.email.waiting")}
      </p>
      {ended ? (
        <Link
          href={authorizePath}
          className="font-medium text-brand-text hover:underline"
        >
          {t("oauth.authorize.email.startAgain")}
        </Link>
      ) : null}
    </div>
  );
}
