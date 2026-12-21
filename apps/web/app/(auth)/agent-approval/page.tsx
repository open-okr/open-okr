import { resolveLegalLinks, viewAgentSignInRequest } from "@openokr/core";
import { intlTagFor, withoutTrailingSlashes } from "@openokr/formats";
import { Chip } from "@openokr/ui";
import type { Metadata } from "next";
import { agentSignInDeps } from "../../../lib/agent-sign-in-deps";
import { getInstanceName } from "../../../lib/instance-name";
import { getTranslations } from "../../../lib/translations";
import { AuthCard } from "../auth-card";
import { VisitorLanguageMenu } from "../visitor-language-menu";
import { decideApproval } from "./actions.ts";
import { ApprovalForm } from "./approval-form.tsx";
import { OutcomeSentence } from "./outcome-sentence.tsx";

/**
 * S-52, the page a person opens from the mail their AI agent caused
 * (docs/design/agent-sign-up.md §8, plan 0.12.0 S4).
 *
 * **Public, and it signs nobody in** (D17). The link's secret is the only
 * credential; `proxy.ts` lets the path through without a session and adds
 * no-referrer, no-store and noindex to the answer.
 *
 * **The GET reads and changes nothing**, because mail scanners open links.
 * The POST, `decideApproval`, decides and spends the link.
 *
 * **What the agent asked is shown as text**: its own name for itself, the
 * time, the address, what will happen and the scopes. There is no control
 * that widens any of it; the way to grant less is "This was not me".
 */

// A link's state changes while the person reads the mail.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return {
    title: t("pageTitle.agentApproval"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

const SCOPE_KEYS: Readonly<Record<string, string>> = {
  read: "agentApproval.scope.read",
  write: "agentApproval.scope.write",
  destructive: "agentApproval.scope.destructive",
};

export default async function AgentApprovalPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly k?: string | string[] }>;
}) {
  const { t, locale } = await getTranslations();
  const { k } = await searchParams;
  const link = typeof k === "string" ? k.trim() : "";
  const deps = agentSignInDeps();
  const deviceUrl = `${withoutTrailingSlashes(deps.baseUrl)}/account/device`;

  const view = await viewAgentSignInRequest(deps, { link });

  if (view.state !== "open") {
    return (
      <AuthCard
        title={t("agentApproval.heading")}
        footer={<VisitorLanguageMenu />}
      >
        <OutcomeSentence
          result={
            view.state === "blocked"
              ? { kind: "blocked", reason: view.reason }
              : { kind: view.state }
          }
          deviceUrl={deviceUrl}
          focus={false}
        />
      </AuthCard>
    );
  }

  const askedAt = new Intl.DateTimeFormat(intlTagFor(locale), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(view.askedAt);
  const only = view.workspaces.length === 1 ? view.workspaces[0] : undefined;
  const legal = await resolveLegalLinks(deps.pool);

  return (
    <AuthCard
      title={t("agentApproval.heading")}
      footer={<VisitorLanguageMenu />}
      description={t("agentApproval.whoAsked", {
        client: view.clientName,
        time: askedAt,
        address: view.email,
      })}
    >
      <p className="text-sm text-ink" data-testid="agent-approval-what">
        {view.mailCase === "step_up"
          ? t("agentApproval.whatStepUp", {
              workspace: view.stepUpWorkspace ?? "",
              minutes: view.stepUpMinutes ?? 60,
            })
          : view.mailCase === "create"
            ? t("agentApproval.whatCreate")
            : view.mailCase === "join"
              ? t("agentApproval.whatJoin", {
                  workspace: view.joinWorkspace ?? "",
                })
              : only
                ? t("agentApproval.whatConnect", { workspace: only.name })
                : t("agentApproval.whatConnectPick")}
      </p>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink-2">
          {t("agentApproval.whatItCanDo")}
        </span>
        <ul className="flex flex-col gap-1 text-sm text-ink">
          {view.scopes.map((scope) => (
            <li
              key={scope}
              data-scope={scope}
              className="flex flex-wrap items-center gap-1.5"
            >
              {scope === "destructive" ? (
                <Chip tone="bad">{t("agentApproval.scope.warning")}</Chip>
              ) : null}
              <span>{t(SCOPE_KEYS[scope] ?? scope)}</span>
            </li>
          ))}
        </ul>
      </div>

      {legal.termsUrl || legal.privacyUrl ? (
        <p
          className="flex flex-wrap gap-x-2 text-ink-3 text-xs"
          data-testid="agent-approval-terms"
        >
          <span>{t("agentApproval.agreement")}</span>
          {legal.termsUrl ? (
            <a
              className="text-brand-text hover:underline"
              href={legal.termsUrl}
              rel="noreferrer"
              target="_blank"
            >
              {t("auth.signUp.signUpForm.terms")}
            </a>
          ) : null}
          {legal.privacyUrl ? (
            <a
              className="text-brand-text hover:underline"
              href={legal.privacyUrl}
              rel="noreferrer"
              target="_blank"
            >
              {t("auth.signUp.signUpForm.privacy")}
            </a>
          ) : null}
        </p>
      ) : null}

      <ApprovalForm
        action={decideApproval}
        link={link}
        mailCase={view.mailCase}
        workspaces={view.workspaces}
        {...(view.name ? { name: view.name } : {})}
        {...(view.workspaceName ? { workspaceName: view.workspaceName } : {})}
        triesLeft={view.triesLeft}
        deviceUrl={deviceUrl}
        instanceName={await getInstanceName()}
      />
    </AuthCard>
  );
}
