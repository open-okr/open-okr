"use client";

/**
 * The Coach on the goal page (METHOD.md §4, P4-T06c).
 *
 * The quality panel on the cycle screen judges a goal while it is being
 * drafted. This is the same verdict where the goal actually lives afterwards,
 * because a rule nobody sees again is a rule nobody fixes: a goal is written
 * once and read all quarter.
 *
 * **Stored verdicts, not a fresh evaluation.** P4-T02a writes the score and the
 * flags inside the transaction that changed the text, so this shows what the
 * product committed to. Re-evaluating here could put two different answers on
 * one screen.
 *
 * **With no provider the assist explains rather than disappearing.** A control
 * that vanished would leave a writer wondering whether the product had one; the
 * strip says the rules still apply and only the suggestion needs a provider.
 */
import {
  AgentFace,
  type AgentMood,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  useTranslations,
} from "@openokr/ui";
import { useCallback, useState, useTransition } from "react";
import { RulePreview } from "../../../lib/rule-preview";
import { applyRewrite, rewriteKeyResultAction } from "./actions";

export interface CoachStripKeyResult {
  readonly id: string;
  readonly title: string;
  readonly qualityFlags: readonly string[];
}

interface Suggestion {
  readonly keyResultId: string;
  readonly ruleId: string;
  readonly text: string;
  readonly nowPassing: readonly string[];
  readonly fixesTheRule: boolean;
}

export function CoachStrip({
  goalId,
  score,
  flags,
  keyResults,
  drafting,
  canEdit,
  bands,
}: {
  readonly goalId: string;
  readonly score: number | null;
  readonly flags: readonly string[];
  readonly keyResults: readonly CoachStripKeyResult[];
  readonly drafting: boolean;
  readonly canEdit: boolean;
  /**
   * The workspace's `quality.strengthScoreBands` (completeness review H-17).
   * They were 75 and 45 written here, so a workspace that moved them saw the
   * canon's colours on the goal page and its own in the Draft Coach.
   */
  readonly bands: { readonly red: number; readonly green: number };
}) {
  const { t } = useTranslations();

  const [pending, startTransition] = useTransition();
  // Which button started the call in flight (a suggestion for one rule, or the
  // apply), so only that one spins.
  const [acting, setActing] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const ask = useCallback(
    (keyResultId: string, ruleId: string) => {
      setActing(`suggest:${keyResultId}:${ruleId}`);
      setProblem(null);
      setSuggestion(null);
      startTransition(async () => {
        try {
          const result = await rewriteKeyResultAction(keyResultId, ruleId);
          if (!result) {
            setProblem(t("goals.detail.coachStrip.noSuggestionCameBack"));
            return;
          }
          setSuggestion({ keyResultId, ruleId, ...result });
        } catch {
          setProblem(t("goals.detail.coachStrip.assistNotReached"));
        }
      });
    },
    [t],
  );

  const apply = useCallback(
    (chosen: Suggestion) => {
      setActing("apply");
      setProblem(null);
      startTransition(async () => {
        const result = await applyRewrite(
          goalId,
          chosen.keyResultId,
          chosen.text,
        );
        if (result.error) {
          setProblem(result.error);
          return;
        }
        // The page revalidates, so the strip re-renders from the stored
        // verdict. Clearing the suggestion here stops a stale preview sitting
        // beside a flag that has already gone.
        setSuggestion(null);
      });
    },
    [goalId],
  );

  const failing = keyResults.filter((kr) => kr.qualityFlags.length > 0);

  // Thinking at rest: the strip only shows when a rule is not met, and the
  // Coach asks the question rather than judging the goal (METHOD.md §4). A
  // suggestion the catalogue says fixes the rule is the one good news here.
  const mood: AgentMood =
    problem !== null ? "sad" : suggestion?.fixesTheRule ? "happy" : "thinking";

  if (flags.length === 0 && failing.length === 0) {
    return null;
  }

  return (
    // Named, so it is a landmark a screen reader can jump to and a test can
    // scope to. A card with no accessible name is a div.
    <Card role="region" aria-labelledby="coach-strip-heading">
      <CardHeader>
        <span className="flex flex-wrap items-center gap-2">
          {/* Live only while a suggestion is being drafted. Applying one
              keeps the face it had, which is not a mood to loop. */}
          <AgentFace
            agent="coach"
            mood={mood}
            live={pending && mood === "thinking"}
          />
          <h2 id="coach-strip-heading" className="text-sm font-bold text-ink">
            {t("goals.detail.coachStrip.whatTheCoachSees")}
          </h2>
          {score === null ? null : (
            <Chip
              tone={
                score >= bands.green ? "ok" : score < bands.red ? "bad" : "warn"
              }
            >
              {Math.round(score)}%
            </Chip>
          )}
        </span>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        {flags.length === 0 ? null : (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink-3">
              {t("goals.detail.coachStrip.thisObjective")}
            </span>
            <span className="flex flex-wrap gap-1.5">
              {flags.map((rule) => (
                // Every verdict links to the rule, so a writer can read it and
                // disagree with it rather than guessing what it wants. Resting
                // on it previews the rule, because "KR-3" alone says nothing.
                <RulePreview key={rule} ruleKey={rule}>
                  <Chip tone="warn">{rule}</Chip>
                </RulePreview>
              ))}
            </span>
          </div>
        )}

        {failing.map((kr) => (
          <div key={kr.id} className="flex flex-col gap-1">
            <span dir="auto" className="text-xs font-medium text-ink-3">
              {kr.title}
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
              {kr.qualityFlags.map((rule) => (
                <span key={rule} className="flex items-center gap-1">
                  <RulePreview ruleKey={rule}>
                    <Chip tone="warn">{rule}</Chip>
                  </RulePreview>
                  {/* The assist is an `edit` action, so offering it to a
                      reader would produce a refusal rather than a suggestion. */}
                  {drafting && canEdit ? (
                    <Button
                      type="button"
                      disabled={pending}
                      pending={pending && acting === `suggest:${kr.id}:${rule}`}
                      onClick={() => ask(kr.id, rule)}
                    >
                      {t("goals.detail.coachStrip.suggestAFix")}
                    </Button>
                  ) : null}
                </span>
              ))}
            </span>
          </div>
        ))}

        {drafting ? null : (
          <p className="text-xs text-ink-4">
            {t("goals.detail.coachStrip.theRulesAboveAre")}
          </p>
        )}

        {problem === null ? null : (
          <p className="text-sm text-bad">{problem}</p>
        )}

        {suggestion === null ? null : (
          <div className="flex flex-col gap-1.5 rounded-md border border-line bg-raised p-2">
            <span className="text-xs font-medium text-ink-3">
              {t("goals.detail.coachStrip.suggestedFor", {
                ruleId: suggestion.ruleId,
              })}
            </span>
            <span className="text-sm text-ink">{suggestion.text}</span>
            {suggestion.fixesTheRule ? (
              <span className="text-xs text-ok">
                {t("goals.detail.coachStrip.checkedAgainstTheCatalogueThis", {
                  nowPassing: suggestion.nowPassing.join(", "),
                })}
              </span>
            ) : (
              // The model's claim is not the product's claim. §4 was run over
              // the suggestion and disagreed, and saying so is the honest
              // outcome rather than presenting it as a fix.
              <span className="text-xs text-warn">
                {t("goals.detail.coachStrip.checkedAgainstTheCatalogueThis2", {
                  ruleId: suggestion.ruleId,
                })}
              </span>
            )}
            {canEdit ? (
              <span className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  disabled={pending}
                  pending={pending && acting === "apply"}
                  onClick={() => apply(suggestion)}
                >
                  {t("goals.detail.coachStrip.useThisWording")}
                </Button>
                <span className="text-xs text-ink-4">
                  {t("goals.detail.coachStrip.nothingIsSavedUntil")}
                </span>
              </span>
            ) : (
              <span className="text-xs text-ink-4">
                {t("goals.detail.coachStrip.nothingHasBeenSaved")}
              </span>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
