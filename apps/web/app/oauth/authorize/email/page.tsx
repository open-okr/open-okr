import type { Metadata } from "next";
import Link from "next/link";
import { getInstanceName } from "../../../../lib/instance-name";
import { getTranslations } from "../../../../lib/translations";
import { AuthCard } from "../../../(auth)/auth-card";
import { VisitorLanguageMenu } from "../../../(auth)/visitor-language-menu";
import { authorizeQuery, oauthFrom } from "../email-state.ts";
import { WaitingForApproval } from "./waiting.tsx";

// The request's state changes while the person reads the mail.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return {
    title: t("pageTitle.consentEmailWaiting"),
    robots: { index: false, follow: false },
  };
}

/**
 * The waiting page of the consent screen's email sign-in (docs/design/
 * agent-sign-up.md §13, plan 0.12.0 S7).
 *
 * **It shows the number and polls.** The person opens the mail, types the
 * number on the approval page and approves; this tab then moves to the
 * client's redirect with a code. Nothing here signs anybody in (D17).
 *
 * The address carries the authorize parameters, the request id and the
 * number. None is a secret: only the browser holding the cookie set at the
 * start can see the request, and the number is what it is for.
 */
export default async function ConsentEmailWaitingPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getTranslations();
  const params = await searchParams;
  const one = (key: string): string => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const oauth = oauthFrom(one);
  const requestId = one("request");
  const number = Number(one("number"));
  const authorizePath = `/oauth/authorize?${authorizeQuery(oauth)}`;
  const signInPath = `/sign-in?next=${encodeURIComponent(authorizePath)}`;
  const valid =
    /^[0-9a-f-]{36}$/i.test(requestId) &&
    Number.isInteger(number) &&
    number >= 10 &&
    number <= 99;

  return (
    <AuthCard
      title={t("oauth.authorize.email.waitingHeading")}
      footer={
        <div className="flex flex-col gap-3">
          <Link
            href={signInPath}
            className="font-medium text-brand-text hover:underline"
          >
            {t("oauth.authorize.email.passwordInstead")}
          </Link>
          <VisitorLanguageMenu />
        </div>
      }
    >
      {valid ? (
        <WaitingForApproval
          requestId={requestId}
          number={number}
          oauth={oauth}
          authorizePath={authorizePath}
          instanceName={await getInstanceName()}
        />
      ) : (
        <div className="flex flex-col gap-3 text-sm text-ink-2">
          <p role="alert" data-testid="consent-email-outcome">
            {t("oauth.authorize.email.expired")}
          </p>
          <Link
            href={authorizePath}
            className="font-medium text-brand-text hover:underline"
          >
            {t("oauth.authorize.email.startAgain")}
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
