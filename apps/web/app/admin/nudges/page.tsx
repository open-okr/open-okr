import { ACCESS_LEVELS, callAction } from "@openokr/core";
import { Card, CardBody, CardHeader, Chip } from "@openokr/ui";
import { resolveAccessLevelFor } from "../../../lib/access";
import { getPool } from "../../../lib/auth";
import { TRIGGER_NAME_KEYS } from "../../../lib/identifier-names.ts";
import { pageTitle } from "../../../lib/page-title.ts";
import { RulePreview } from "../../../lib/rule-preview";
import { getTranslations } from "../../../lib/translations";
import { requireWorkspace } from "../../../lib/workspace";
import { NudgeRuleCards } from "./rule-cards.tsx";

export const generateMetadata = pageTitle("pageTitle.adminNudges");

/**
 * The nudge volume card (UIUX-PLAN.md §4 S-36, P4-T04c).
 *
 * The screen that tells an administrator their product is annoying people. It
 * exists because §6.3 says noise has to be measurable rather than emergent, and
 * the only way that is true is if somebody can see it without asking an
 * engineer.
 *
 * **Suppressions are shown beside sends, not hidden.** A rule that fires two
 * hundred times and is suppressed a hundred and ninety of them is not a quiet
 * rule: it is a rule that would be unbearable if the guards were ever relaxed,
 * and that is exactly what an administrator should see before relaxing one.
 *
 * Behind `manage_coaching`, which is `full`. The numbers name members, and who
 * is being nudged the most is not a fact everybody in a workspace needs.
 */

const REASON_LABEL_KEYS: Record<string, string> = {
  dedup: "admin.nudges.reason.dedup",
  quiet_hours: "admin.nudges.reason.quietHours",
  snooze: "admin.nudges.reason.snooze",
  disabled: "admin.nudges.reason.disabled",
  ceiling: "admin.nudges.reason.ceiling",
  holiday: "admin.nudges.reason.holiday",
  leave: "admin.nudges.reason.leave",
  dormant: "admin.nudges.reason.dormant",
};

/**
 * The channels a rule can be routed to (P6-G21).
 *
 * The same set a member's own primary channel is chosen from, which is what
 * makes an override substitutable for it. Built here rather than in the card:
 * a client component that imports a value from `@openokr/core` pulls the
 * database layer into its bundle and the build fails on `dns`, which is
 * exactly what happened at P6-G13b.
 */
function nudgeChannels(t: (key: string) => string) {
  return [
    { value: "app", label: t("admin.nudges.inAppOnly") },
    { value: "email", label: t("channels.email") },
    { value: "slack", label: t("channels.slack") },
    { value: "teams", label: t("channels.teams") },
    { value: "whatsapp", label: t("channels.whatsapp") },
    { value: "telegram", label: t("channels.telegram") },
  ];
}

/**
 * The rule's name for the volume list, which linked its key (P8-G11d).
 *
 * Falls back to the key, so a trigger with no name still links somewhere
 * legible; the coverage test fails the build in that case.
 */
function ruleName(ruleKey: string, t: (key: string) => string): string {
  const named = TRIGGER_NAME_KEYS[ruleKey];
  return named === undefined ? ruleKey : t(named);
}

/** The group headings, in the shape the other settings pages use. */
const GROUP_HEADING =
  "text-xs font-semibold uppercase tracking-wide text-ink-4";
const GROUP_CHIP =
  "rounded-full bg-raised px-2 text-xs font-semibold normal-case tracking-normal text-ink-3";

export default async function NudgeVolumePage() {
  const { t } = await getTranslations();

  const { session, workspace } = await requireWorkspace();
  const level = await resolveAccessLevelFor(
    workspace.workspaceId,
    workspace.memberId,
  );

  if (level < ACCESS_LEVELS.full) {
    // Said rather than hidden. Somebody who cannot see this should know it
    // exists and who to ask, which is what a permission-denied state is for.
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-lg font-bold text-ink">
          {t("admin.nudges.nudgeVolume")}
        </h1>
        <Card>
          <CardBody>
            <p className="text-sm text-ink-2">
              {t("admin.nudges.howOftenTheProduct")}
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const context = {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };
  const [volume, rules] = await Promise.all([
    callAction(context, "nudges.volume", { days: 30 }),
    // Every §6.4 rule with what this workspace decided about it (P6-G21).
    callAction(context, "nudges.rules", {}),
  ]);

  const total = volume.rules.reduce(
    (sum, rule) => sum + rule.sent + rule.suppressed,
    0,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-bold text-ink">
          {t("admin.nudges.nudgeVolume")}
        </h1>
        <p className="text-sm text-ink-3">
          {t("admin.nudges.theLastDaysNoiseIs", {
            windowDays: volume.windowDays,
          })}
        </p>
      </div>

      <h2 className={GROUP_HEADING}>
        {t("admin.nudges.group.lastDays", { windowDays: volume.windowDays })}
      </h2>

      <Card>
        <CardHeader className="justify-between">
          <h2 className="text-sm font-bold text-ink">
            {t("admin.nudges.theNoisiestRules")}
          </h2>
          <Chip tone="neutral">{t("admin.nudges.inTheWindow", { total })}</Chip>
        </CardHeader>
        <CardBody className="p-0">
          {volume.rules.length === 0 ? (
            <p className="p-3 text-sm text-ink-3">
              {t("admin.nudges.nothingHasFiredYet")}
            </p>
          ) : (
            <ul
              // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll region must be focusable to scroll by keyboard
              tabIndex={0}
              aria-label={t("admin.nudges.theNoisiestRules")}
              // Scrolls inside the card after about five rows, because it
              // lists every rule that has ever fired.
              className="relative flex max-h-[220px] flex-col overflow-y-auto pe-1.5 overscroll-contain"
            >
              {volume.rules.map((rule) => (
                <li
                  key={rule.ruleKey}
                  className="flex flex-wrap items-center justify-between gap-2 border-line border-b px-3 py-2 last:border-b-0"
                >
                  <RulePreview
                    ruleKey={rule.ruleKey}
                    className="text-sm text-brand-text hover:underline"
                  >
                    {ruleName(rule.ruleKey, t)}
                  </RulePreview>
                  <span className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="text-ink">
                      {t("admin.nudges.sent", { sent: rule.sent })}
                    </span>
                    {rule.suppressed > 0 ? (
                      <span className="text-ink-3">
                        {t("common.held", { suppressed: rule.suppressed })}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-bold text-ink">
            {t("admin.nudges.whyItStayedQuiet")}
          </h2>
        </CardHeader>
        <CardBody className="flex flex-col gap-1.5">
          {volume.suppressionReasons.length === 0 ? (
            <p className="text-sm text-ink-3">
              {t("admin.nudges.nothingHasBeenHeld")}
            </p>
          ) : (
            volume.suppressionReasons.map((reason) => (
              <div
                key={reason.reason}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="text-ink-2">
                  {REASON_LABEL_KEYS[reason.reason] === undefined
                    ? reason.reason
                    : t(REASON_LABEL_KEYS[reason.reason] as string)}
                </span>
                <span className="tabular-nums text-ink-3">{reason.count}</span>
              </div>
            ))
          )}
          <p className="text-xs text-ink-4">
            {t("admin.nudges.aRuleThatFires")}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="justify-between">
          <h2 className="text-sm font-bold text-ink">
            {t("admin.nudges.overTheWeeklyCeiling")}
          </h2>
          <Chip tone={volume.loudestMembers.length > 0 ? "warn" : "ok"}>
            {t("admin.nudges.perMemberPerWeek", {
              ceilingPerWeek: volume.ceilingPerWeek,
            })}
          </Chip>
        </CardHeader>
        <CardBody>
          {volume.loudestMembers.length === 0 ? (
            <p className="text-sm text-ok">
              {t("admin.nudges.nobodyIsOverThe")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {volume.loudestMembers.map((member) => (
                <li
                  key={member.memberId}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="text-ink">{member.name}</span>
                  <span className="tabular-nums text-bad">
                    {t("admin.nudges.thisWeek", {
                      sentThisWeek: member.sentThisWeek,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <h2 className={`flex items-center gap-2 ${GROUP_HEADING}`}>
        {t("admin.nudges.group.controls")}
        <span className={GROUP_CHIP}>{t("common.appliesAtOnce")}</span>
      </h2>
      <NudgeRuleCards
        rules={rules.rules}
        quietMode={rules.quietMode}
        channels={nudgeChannels(t)}
      />
    </div>
  );
}
