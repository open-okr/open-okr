import type { OkrKind, ResolvedThresholds } from "@openokr/method";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  type ConfidenceDisplay,
  ConfidenceInput,
  formatMeasure,
  MetricInput,
  SelectInput,
} from "@openokr/ui";
import Link from "next/link";
import { getTranslations } from "../../lib/translations";
import { ActionForm } from "../cycle/action-form.tsx";
import { publishCheckIn } from "./actions.ts";
import { ConfidenceRange } from "./confidence-range.tsx";
import { NarrativeField } from "./narrative-field.tsx";
import { VotePanel, type VoteState } from "./vote-panel.tsx";

/**
 * The check-in composer (UIUX-PLAN.md §4 S-15, P3-T07).
 *
 * Status, a confidence dial, a required narrative, and every key result
 * pre-populated with the value it holds so the difference is visible before
 * anything is typed. Publishing is what advances the cadence, notifies subscribers
 * and creates the reviewer's obligation; all three happen in the action, not here.
 *
 * **The ✨ narrative draft is deliberately absent.** S-15 asks for one, and it
 * needs the AI provider, the prompt registry and the usage accounting, which are
 * Phase 4. A button that did nothing, or that invented a narrative locally, would
 * be worse than no button: the rule is that every AI affordance is hidden when the
 * provider is off, and today it is always off.
 */

export interface ComposerKeyResult {
  readonly id: string;
  readonly title: string;
  readonly unit: string | null;
  readonly direction: string;
  readonly baselineValue: number;
  /** Null until somebody sets it (P9-T13-b-a). */
  readonly targetValue: number | null;
  readonly currentValue: number;
  readonly progressPct: number;
  readonly confidence: number | null;
  readonly kpiId: string | null;
  /** Metric, maintain, milestone or baseline (METHOD.md §2.10, P9-T12c-a). */
  readonly kind: "metric" | "maintain" | "milestone" | "baseline";
  readonly doneAt: string | null;
}

export async function Composer({
  checkInId,
  goalTitle,
  kind,
  thresholds,
  display,
  lastConfidence,
  keyResults,
  nextGoalId,
  update = false,
  goalId,
}: {
  readonly checkInId: string;
  readonly goalTitle: string;
  /** The objective's kind, for §3.2's committed floor (P9-T11b-c). */
  readonly kind: OkrKind;
  readonly thresholds: ResolvedThresholds;
  /** The workspace's "Confidence shown as" (METHOD.md §12). */
  readonly display: ConfidenceDisplay;
  /** The last published check-in's objective confidence, null before one. */
  readonly lastConfidence: number | null;
  readonly keyResults: readonly ComposerKeyResult[];
  /** The goal the walker moves to after this one, when there is one. */
  readonly nextGoalId: string | null;
  /**
   * An extra update on a goal that is not due yet (OKRGoal UX review, H1):
   * it leaves the due date where it is, so the note under Publish says that
   * rather than that the cadence advances.
   */
  readonly update?: boolean;
  /** Where an extra update returns to once it is published. */
  readonly goalId?: string;
}) {
  const { t } = await getTranslations();

  return (
    <Card>
      <CardHeader className="justify-between">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-bold text-ink">{t("common.checkIn")}</h2>
          <p className="text-xs text-ink-3">{goalTitle}</p>
        </div>
        <Chip tone="brand">{t("checkIn.composer.draft")}</Chip>
      </CardHeader>
      <CardBody>
        <ActionForm action={publishCheckIn} className="flex flex-col gap-3.5">
          <input type="hidden" name="checkInId" value={checkInId} />
          {update && goalId ? (
            <input
              type="hidden"
              name="then"
              value={`/check-in?goal=${goalId}`}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              label={t("checkIn.composer.status")}
              id="status"
              name="status"
              defaultValue="on_track"
              inputClassName="w-auto text-xs text-ink-2"
            >
              <option value="on_track">{t("common.onTrack")}</option>
              <option value="caution">{t("common.caution")}</option>
              <option value="off_track">{t("common.offTrack")}</option>
            </SelectInput>

            {/* guided-inputs §4.8: shown the way the workspace's practice
                says, "7 in 10" by default, with its §3.2 band beside it, and
                posted as the stored 0.0 to 1.0. The slider this replaces
                never showed its value. */}
            <ConfidenceInput
              // The walker moves between goals on one page, and the field
              // keeps its own value, so each draft gets a new one.
              key={checkInId}
              id="confidence"
              label={t("common.confidence")}
              name="confidence"
              // The contract needs a value, so a first check-in starts at
              // 0.5, as the goal drawer does.
              defaultValue={lastConfidence ?? 0.5}
              display={display}
              thresholds={thresholds}
            />
          </div>

          {keyResults.length === 0 ? (
            <div className="flex flex-col items-start gap-1 text-sm">
              <p className="text-ink-3">
                {t("checkIn.composer.thisGoalHasNo")}
              </p>
              {goalId ? (
                <Link
                  href={`/goals/${goalId}`}
                  className="font-medium text-brand-text hover:underline"
                >
                  {t("checkIn.composer.addAKeyResult")}
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {keyResults.map((keyResult) => (
                <li
                  key={keyResult.id}
                  className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <span className="flex min-w-0 flex-col">
                      <span dir="auto" className="text-sm text-ink">
                        {keyResult.title}
                      </span>
                      <span className="text-xs text-ink-3">
                        {/* A milestone and a baseline have no numbers to
                            move between, so their kind is the summary. */}
                        {keyResult.kind === "milestone"
                          ? t("keyResultKind.milestone")
                          : keyResult.kind === "baseline"
                            ? t("keyResultKind.baseline")
                            : t("common.toNow", {
                                direction: keyResult.direction,
                                baselineValue: formatMeasure(
                                  keyResult.baselineValue,
                                ),
                                targetValue:
                                  keyResult.targetValue === null
                                    ? t("common.noTargetYet")
                                    : formatMeasure(keyResult.targetValue),
                                unit: keyResult.unit
                                  ? ` ${keyResult.unit}`
                                  : "",
                                progressPct: Math.round(keyResult.progressPct),
                              })}
                      </span>
                    </span>
                    <span className="flex flex-none items-center gap-1.5">
                      <span className="text-xs text-ink-4">
                        {t("checkIn.composer.was", {
                          currentValue: formatMeasure(keyResult.currentValue),
                        })}
                      </span>
                      {keyResult.kind === "milestone" ? (
                        // §2.10: done or not done. The hidden field says the
                        // question was on the form, because an unticked box
                        // posts nothing at all.
                        <label className="flex items-center gap-1.5 text-xs text-ink-2">
                          <input
                            type="hidden"
                            name={`asked:${keyResult.id}`}
                            value="done"
                          />
                          <input
                            type="checkbox"
                            name={`done:${keyResult.id}`}
                            defaultChecked={keyResult.doneAt !== null}
                            aria-label={t("keyResultKind.doneOf", {
                              title: keyResult.title,
                            })}
                            className="size-3.5 accent-brand"
                          />
                          {t("keyResultKind.done")}
                        </label>
                      ) : keyResult.kpiId ? (
                        <Chip tone="info">{t("common.fromAKpi")}</Chip>
                      ) : (
                        <MetricInput
                          id={`value-${keyResult.id}`}
                          label={t("common.newValueFor", {
                            title: keyResult.title,
                          })}
                          hideLabel
                          name={`value:${keyResult.id}`}
                          unit={keyResult.unit}
                          baseline={keyResult.baselineValue}
                          target={keyResult.targetValue}
                          // A baseline nobody has recorded starts empty,
                          // so the first value typed is the one it found.
                          defaultValue={
                            keyResult.kind === "baseline" &&
                            keyResult.doneAt === null
                              ? null
                              : keyResult.currentValue
                          }
                          // Nine digits fit. A measure in rupiah or
                          // impressions reaches them and `w-24` hid half.
                          inputClassName="h-auto w-32 px-2 py-1 text-xs"
                        />
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ConfidenceRange
                      id={`confidence-${keyResult.id}`}
                      label={t("checkIn.composer.confidenceIn", {
                        title: keyResult.title,
                      })}
                      name={`confidence:${keyResult.id}`}
                      // A confidence nobody gave is not invented (release 0.12.0
                      // W7): unrated starts empty and posts nothing.
                      defaultValue={keyResult.confidence}
                      kind={kind}
                      thresholds={thresholds}
                      display={display}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* The compact editor (guided-inputs §4.7). Required, which the
              action says before the round trip, since an editor cannot carry
              the browser's own `required`. Keyed to the draft because an
              editor keeps its own text through a form reset, which a
              textarea did not: a new draft starts empty. */}
          <NarrativeField
            key={checkInId}
            label={t("checkIn.composer.whatMovedWhatIs")}
            placeholder={t("checkIn.composer.statusLivesInThe")}
          />

          <div className="flex items-center gap-2.5">
            <Button type="submit" variant="primary">
              {t("checkIn.composer.publish")}
            </Button>
            <span className="text-xs text-ink-4">
              {update
                ? t("checkIn.composer.publishingAnUpdate")
                : t("checkIn.composer.publishingAdvancesTheCadenceAnd", {
                    goal: nextGoalId
                      ? " The walker moves to your next due goal."
                      : "",
                  })}
            </span>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

/** The private votes on this goal's key results, and the reveal (§6.6). */
export async function Votes({
  votes,
  canReveal,
  display,
}: {
  readonly votes: readonly VoteState[];
  readonly canReveal: boolean;
  readonly display: ConfidenceDisplay;
}) {
  const { t } = await getTranslations();

  if (votes.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-bold text-ink">
          {t("checkIn.composer.teamConfidence")}
        </h2>
      </CardHeader>
      <CardBody className="flex flex-col gap-2.5">
        <p className="text-xs text-ink-3">
          {t("checkIn.composer.privateUntilTheReveal")}
        </p>
        {votes.map((vote) => (
          <VotePanel
            key={vote.keyResultId}
            vote={vote}
            canReveal={canReveal}
            display={display}
          />
        ))}
      </CardBody>
    </Card>
  );
}
