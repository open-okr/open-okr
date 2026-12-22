import { consoleMailRevealsContent } from "@openokr/adapters";
import {
  ACCESS_LEVELS,
  callAction,
  deploymentInstanceName,
  erasureDateFor,
  isCloudEnabled,
  isInstanceAdministrator,
  readAgentSignInSwitch,
  readInstanceName,
  readRegistrationPolicy,
  readUpdateCheck,
  resolveEmailConfirmation,
  resolveInstanceDefaultLanguage,
  resolveWorkspaceSettings,
  unresolvedCallersSeen,
} from "@openokr/core";
import { listTimezones } from "@openokr/formats";
import { resolveAccessLevelFor } from "../../../lib/access";
import { getPool } from "../../../lib/auth";
import { getBilling } from "../../../lib/billing";
import { EmailConfirmationCard } from "../../../lib/email-confirmation-card";
import { holdOf, readLifecycle } from "../../../lib/held-by";
import { saveSelfHostedLanguage } from "../../../lib/instance-language-action";
import { InstanceLanguageCard } from "../../../lib/instance-language-card";
import { getMailSettings } from "../../../lib/mail";
import { pageTitle } from "../../../lib/page-title.ts";
import { schedulerNotice } from "../../../lib/scheduler-status";
import { tenantFloor } from "../../../lib/tenant-floor";
import { getTranslations } from "../../../lib/translations";
import { requireWorkspace } from "../../../lib/workspace";
import { AgentSignInCard } from "./agent-sign-in-card";
import { CloseWorkspaceCard } from "./close-workspace-card";
import { ConsoleMailNotice } from "./console-mail-notice";
import { saveEmailConfirmation } from "./email-confirmation-actions";
import { GeneralSettingsForm } from "./general-settings-form";
import { InstanceHealthNotice } from "./instance-health-notice";
import { InstanceNameCard } from "./instance-name-card";
import { LimitsCard, type WorkspaceLimits } from "./limits-card";
import { RegistrationCard } from "./registration-card";
import { SampleCompanyCard } from "./sample-company-card";
import { SetupCard } from "./setup-card";
import { UpdateCheckCard } from "./update-check-card";
import { WorkspaceStateCard } from "./workspace-state-card";

export const generateMetadata = pageTitle("pageTitle.adminGeneral");

export default async function GeneralSettingsPage() {
  const { t, locale } = await getTranslations();

  const { session, workspace } = await requireWorkspace();
  const read = await callAction(
    {
      pool: getPool(),
      workspaceId: workspace.workspaceId,
      actor: { kind: "human", userId: session.user.id },
    },
    "settings.readWorkspaceSettings",
    {},
  );

  // Read rather than assumed: the transport can come from the environment or
  // from a stored row, and this screen should say what the instance will
  // actually do rather than what its default would be. Never fatal to the
  // page: an admin screen that would not render because mail could not be
  // resolved would hide the very settings somebody came here to fix.
  const mail = await getMailSettings().catch(() => ({
    transport: "smtp" as const,
  }));
  // Neither is fatal to the page either, for the same reason.
  const floor = await tenantFloor().catch(() => "enforced" as const);
  // The instance's own name (M-33). Not offered on a managed cloud, where it
  // is the operator's rather than any customer's, and not fatal when the
  // settings cannot be read: the card is left out rather than the page.
  const cloud = await isCloudEnabled(getPool()).catch(() => true);
  // Every instance card is for an instance administrator only: a `full`
  // member of the instance's first workspace (agent-sign-up.md §19 Q4). The
  // owner of any other workspace sees the workspace half of this page and
  // none of the instance group, because each card's action would refuse them.
  const instanceCardsShown =
    !cloud &&
    (await isInstanceAdministrator(getPool(), session.user.id).catch(
      () => false,
    ));
  const instanceName = !instanceCardsShown
    ? null
    : await readInstanceName(getPool()).catch(() => null);
  const instanceLanguage = !instanceCardsShown
    ? null
    : await resolveInstanceDefaultLanguage(getPool()).catch(() => null);
  // Who may register (docs/design/registration-policy.md). Absent on a cloud
  // like the name, and left out rather than failing the page.
  const registration = !instanceCardsShown
    ? null
    : await readRegistrationPolicy(getPool()).catch(() => null);
  // docs/design/version-footer.md §4. Absent on a managed cloud, like the
  // name, and left out rather than failing the page when it cannot be read.
  const updateCheck = !instanceCardsShown
    ? null
    : await readUpdateCheck(getPool()).catch(() => null);
  // Plan 0.12.0 S8 (agent-sign-up.md §9). Beside Registration, for the
  // instance administrator only, and left out rather than failing the page.
  const agentSignIn = !instanceCardsShown
    ? null
    : await readAgentSignInSwitch(getPool()).catch(() => null);
  // Plan 0.8.0 S4. On a cloud the operator decides (Q12), so absent there.
  const emailConfirmation = !instanceCardsShown
    ? null
    : await resolveEmailConfirmation(getPool()).catch(() => null);

  // Where the workspace stands with its provider (docs/design/workspace-erasure.md
  // §8). Null on every self-hosted instance, which shows neither card's cloud half.
  const lifecycle = await readLifecycle(workspace.workspaceId);
  const hold = await holdOf(workspace.workspaceId, lifecycle);
  const day = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(date);
  // Closing is the owner's, as the server says: `full` on the workspace.
  const owns =
    lifecycle !== null &&
    (await resolveAccessLevelFor(workspace.workspaceId, workspace.memberId)) >=
      ACCESS_LEVELS.full;
  // The limits card (plan 0.7.0 B10). A key nobody stored reads as the
  // registry's default, which is what the product enforces for it.
  const defaults = resolveWorkspaceSettings({});
  const limitOf = (key: keyof WorkspaceLimits): number => {
    const stored = read.settings[key];
    return typeof stored === "number" ? stored : Number(defaults[key]);
  };
  const limits: WorkspaceLimits = {
    storageQuotaBytes: limitOf("storageQuotaBytes"),
    exportInlineRowLimit: limitOf("exportInlineRowLimit"),
    importRowLimit: limitOf("importRowLimit"),
    messageLogRetentionDays: limitOf("messageLogRetentionDays"),
    agentRunCostCapUsd: limitOf("agentRunCostCapUsd"),
    agentToolCallRetentionDays: limitOf("agentToolCallRetentionDays"),
  };
  const canManage =
    (await resolveAccessLevelFor(workspace.workspaceId, workspace.memberId)) >=
    ACCESS_LEVELS.full;
  // Drawn only while a sample is there to remove (design S13), and only for
  // somebody the removal would answer. A failed read hides the card rather
  // than the page: it is an offer, and the dialog reads afresh anyway.
  const sampleOpen = canManage
    ? await callAction(
        {
          pool: getPool(),
          workspaceId: workspace.workspaceId,
          actor: { kind: "human", userId: session.user.id },
        },
        "workspace.sampleRemovalPreview",
        {},
      )
        .then((plan) => plan.loadIds.length > 0)
        .catch(() => false)
    : false;
  const closeCard = !owns ? null : hold?.kind === "closed" ? (
    <CloseWorkspaceCard
      mode="closed"
      closedOn={day(hold.closedAt)}
      eraseOn={hold.eraseOn ? day(hold.eraseOn) : null}
      mayReopen={hold.ownerMayReopen}
    />
  ) : hold?.kind === "provider" ? null : (
    <CloseWorkspaceCard
      mode="open"
      slug={workspace.slug}
      eraseIfClosedToday={
        await erasureDateFor(getPool(), new Date()).then((date) =>
          date ? day(date) : null,
        )
      }
      mayReopenAfter={hold === null}
      billingOn={(await getBilling().catch(() => null)) !== null}
    />
  );

  const instanceCards =
    instanceName ||
    instanceLanguage ||
    registration ||
    agentSignIn ||
    emailConfirmation ||
    updateCheck;
  const groupHeading =
    "text-xs font-semibold uppercase tracking-wide text-ink-4";
  const chip =
    "rounded-full bg-raised px-2 text-xs font-semibold normal-case tracking-normal text-ink-3";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-bold text-ink">
          {t("admin.general.general")}
        </h1>
        <p className="max-w-prose text-sm text-ink-3">
          {t("admin.general.intro")}
        </p>
      </div>
      {/*
       * **Shown whenever the transport is console, with no grace period**
       * (P7-T08d). A threshold was the first design and it was wrong: an
       * operator on day one also needs to know their invitations are going
       * to the log rather than to anybody, and a warning that waits a week
       * is a week of invitations nobody received. The notice says what is
       * happening rather than scolding, so it costs a legitimate evaluation
       * nothing to read it.
       */}
      <InstanceHealthNotice
        tenantFloorBypassed={floor === "bypassed"}
        scheduler={await schedulerNotice()}
        unplacedCallers={unresolvedCallersSeen()}
        cloud={cloud}
      />
      {mail.transport === "console" ? (
        <ConsoleMailNotice revealsContent={consoleMailRevealsContent()} />
      ) : null}
      <h2 className={groupHeading}>{t("admin.general.group.workspace")}</h2>
      <GeneralSettingsForm settings={read.settings} zones={listTimezones()} />
      <LimitsCard
        limits={limits}
        providerSetsTwo={cloud}
        canManage={canManage}
      />
      {instanceCards ? (
        <>
          <h2 className={`flex items-center gap-2 ${groupHeading}`}>
            {t("admin.general.group.instance")}
            <span className={chip}>
              {t("admin.general.group.selfHostedOnly")}
            </span>
          </h2>
          {instanceName ? (
            <InstanceNameCard
              name={instanceName.value}
              source={instanceName.source}
              deploymentName={deploymentInstanceName()}
            />
          ) : null}
          {instanceLanguage !== null ? (
            <InstanceLanguageCard
              language={instanceLanguage}
              save={saveSelfHostedLanguage}
            />
          ) : null}
          {registration ? (
            <RegistrationCard
              policy={registration.value}
              source={registration.source}
            />
          ) : null}
          {agentSignIn ? (
            <AgentSignInCard
              enabled={agentSignIn.enabled}
              source={agentSignIn.source}
            />
          ) : null}
          {emailConfirmation ? (
            <EmailConfirmationCard
              confirmation={emailConfirmation}
              save={saveEmailConfirmation}
              settingsLayout
            />
          ) : null}
          {updateCheck ? <UpdateCheckCard enabled={updateCheck.value} /> : null}
        </>
      ) : null}
      <h2 className={`flex items-center gap-2 ${groupHeading}`}>
        {t("admin.general.group.actions")}
        <span className={chip}>{t("common.appliesAtOnce")}</span>
      </h2>
      {/*
       * S-34 offered again (completeness review L-08). The registry's default
       * for `onboardingDone` is true, so only a stored `false` is pending.
       */}
      <SetupCard done={read.settings.onboardingDone !== false} />
      {sampleOpen ? <SampleCompanyCard /> : null}
      {/*
       * The freeze switch (P6-G25). `workspace.setState` shipped at P2-T09 and
       * no screen ever called it, so P6-T07's rehearsal runbook asked an
       * operator to press something that did not exist.
       */}
      <WorkspaceStateCard state={workspace.state} heldBy={hold?.kind ?? null} />
      {closeCard}
    </div>
  );
}
