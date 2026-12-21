import {
  agentSignInEnabled,
  COMPANY_EMAIL_MESSAGE,
  EMAIL_VERIFICATION_LINK_SECONDS,
  inviteTokenFromCookies,
  REGISTRATION_CLOSED_MESSAGE,
  registrationOpenOrInvited,
  registrationRefusal,
  resolveLegalLinks,
} from "@openokr/core";
import { headers } from "next/headers";
import Link from "next/link";
import { getPool } from "../../../lib/auth";
import { getInstanceName } from "../../../lib/instance-name";
import { pageTitle } from "../../../lib/page-title.ts";
import { safeNextPath } from "../../../lib/safe-next";
import { getTranslations } from "../../../lib/translations";
import { AuthCard } from "../auth-card";
import { VisitorLanguageMenu } from "../visitor-language-menu";
import { SignUpForm } from "./sign-up-form";

export const generateMetadata = pageTitle("pageTitle.signUp");

/**
 * Registration (screen S-35), which the plan describes as available "where
 * enabled". The policy is set on Admin → General: invitation only, company
 * addresses, or anyone (docs/design/registration-policy.md).
 *
 * Showing the form on a closed instance would be a form that cannot succeed,
 * so the page asks first. The endpoint refuses independently: this is the
 * courtesy, not the control.
 */

// Registration opens and closes while the instance runs, so this page cannot
// be prerendered into a build artifact that says whichever was true that day.
export const dynamic = "force-dynamic";

export default async function SignUpPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly next?: string | string[] }>;
}) {
  // Where the person was going before sign-in sent them here (W1). Only a
  // path on this instance survives (lib/safe-next.ts).
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(Array.isArray(rawNext) ? rawNext[0] : rawNext);
  const { t } = await getTranslations();

  // **The invitation counts here too, and it did not until P6-G06b.** This
  // asked `isRegistrationOpen`, which is the narrower question, so a closed
  // instance told an invitee "Registration is closed" and never rendered a
  // form that Better Auth's own hook would have accepted: the invitation was
  // redeemable and unreachable at the same time. One function answers for both
  // now. The end-to-end spec found it by pressing the button and waiting for a
  // name field that was never going to appear.
  const cookieHeader = (await headers()).get("cookie");
  if (!(await registrationOpenOrInvited(getPool(), cookieHeader))) {
    return (
      <AuthCard
        title={t("auth.signUp.registrationIsClosed")}
        footer={
          // The picker shows here too: a visitor told registration is
          // closed should be able to read that in their own language.
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/sign-in"
              className="font-medium text-brand-text hover:underline"
            >
              {t("common.backToSignIn")}
            </Link>
            <VisitorLanguageMenu />
          </div>
        }
      >
        <p className="text-sm text-ink-2">{REGISTRATION_CLOSED_MESSAGE}</p>
      </AuthCard>
    );
  }

  // Open to company addresses only: a free address would be refused, so the
  // form says so up front. Not for an invitee, whom the invitation admits
  // whatever their address.
  const companyOnly =
    inviteTokenFromCookies(cookieHeader) === null &&
    (await registrationRefusal(
      getPool(),
      cookieHeader,
      "someone@gmail.com",
    )) === COMPANY_EMAIL_MESSAGE;

  return (
    <SignUpForm
      companyOnly={companyOnly}
      // Offered only while the instance takes sign-ins from agents
      // (agent-sign-up.md S9). The switch is read here, on the server.
      agentSignUp={await agentSignInEnabled(getPool())}
      legal={await resolveLegalLinks(getPool())}
      linkHours={EMAIL_VERIFICATION_LINK_SECONDS / 3600}
      instanceName={await getInstanceName()}
      next={next}
    />
  );
}
