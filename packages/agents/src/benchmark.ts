/**
 * The drafting benchmark (plan 0.11.0 B2, docs/plans/ai-drafting-quality-benchmark.md).
 *
 * Sends each fixed request to `draftObjective`, runs the drafted objective and
 * its key results through the quality canon, and counts a pass as no check at
 * Block and none at Warn. It reads no database and stores nothing: the caller
 * prints the result. Never part of CI, because a live run costs real money.
 */
import type { AIProvider } from "@openokr/adapters";
import {
  costOfUsage,
  type DraftedObjective,
  type findSeededModel,
} from "@openokr/core";
import {
  applyEnforcement,
  defaultPractice,
  evaluateKeyResults,
  evaluateObjective,
  type QualityStatus,
  resolveThresholds,
} from "@openokr/method";
import { createProviderDrafter } from "./drafter.ts";
import {
  BENCHMARK_REQUESTS,
  type BenchmarkRequest,
} from "./evaluation/benchmark-requests.ts";
import { Counting } from "./measure.ts";

/**
 * The fields a drafted objective cannot carry. Fixed, so the structural checks
 * that need a cycle, an owner or a due date read as met and only the wording
 * and the numbers are judged.
 */
const SUPPLIED_OWNER = "benchmark-owner";
const SUPPLIED_DUE_ON = "2027-03-31";

type ModelRates = Parameters<typeof costOfUsage>[0];

/** A status that fails the benchmark: Block (`fail`) or Warn. */
const FAILING: ReadonlySet<QualityStatus> = new Set(["fail", "warn"]);

export interface BenchmarkOutcome {
  readonly id: string;
  /** False when the model returned no draft at all. */
  readonly drafted: boolean;
  readonly passed: boolean;
  /** Rule keys that came back at Block or Warn, once each, in canon order. */
  readonly failingRules: readonly string[];
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface BenchmarkResult {
  readonly model: string;
  readonly outcomes: readonly BenchmarkOutcome[];
  readonly passed: number;
  readonly total: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Zero when no prices were given (the mock). */
  readonly costUsd: number;
}

/** The failing rule keys for one draft, through the same canon the form uses. */
export function failingRulesOf(
  request: BenchmarkRequest,
  draft: DraftedObjective,
): readonly string[] {
  const thresholds = resolveThresholds();
  const verdicts = [
    ...evaluateObjective(
      {
        title: draft.title,
        hasCycle: true,
        hasTimeframe: true,
        championId: SUPPLIED_OWNER,
        reviewerId: null,
        objectivesInUnit: request.input.existingTitles.length + 1,
        level: request.level,
      },
      thresholds,
    ),
    ...evaluateKeyResults(
      {
        keyResults: draft.keyResults.map((keyResult) => ({
          text: keyResult.title,
          baseline: keyResult.baseline,
          target: keyResult.target,
          dueOn: SUPPLIED_DUE_ON,
          ownerId: SUPPLIED_OWNER,
          indicatorType: keyResult.indicatorType,
          direction: keyResult.direction,
          confidence: null,
        })),
      },
      thresholds,
    ),
  ];
  // Each check at the level a fresh workspace gives it (METHOD.md §4, §12),
  // as the coach shows it: an Info check such as KR-4 never fails a draft.
  return applyEnforcement(verdicts, defaultPractice())
    .filter((verdict) => FAILING.has(verdict.status))
    .map((verdict) => verdict.id);
}

export async function runBenchmark(input: {
  readonly provider: AIProvider;
  readonly providerKind: Parameters<typeof findSeededModel>[0];
  readonly model: string;
  /** Prices for the cost line. Left out, the cost reads zero. */
  readonly rates?: ModelRates;
  readonly requests?: readonly BenchmarkRequest[];
  readonly onOutcome?: (outcome: BenchmarkOutcome) => void;
}): Promise<BenchmarkResult> {
  const counting = new Counting(input.provider);
  const drafter = createProviderDrafter({
    provider: counting,
    providerName: input.providerKind,
    model: input.model,
    // A measurement, not a budget.
    costCapUsd: 1_000,
    costInPerMillion: input.rates?.costInPerMillion ?? 0,
    costOutPerMillion: input.rates?.costOutPerMillion ?? 0,
    ...(input.rates?.costCachedInPerMillion === undefined
      ? {}
      : { costCachedInPerMillion: input.rates.costCachedInPerMillion }),
  });

  const outcomes: BenchmarkOutcome[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedInputTokens = 0;
  for (const request of input.requests ?? BENCHMARK_REQUESTS) {
    counting.reset();
    const draft = (await drafter.draftObjective?.(request.input)) ?? null;
    const failingRules =
      draft === null ? [] : [...new Set(failingRulesOf(request, draft))];
    const outcome: BenchmarkOutcome = {
      id: request.id,
      drafted: draft !== null,
      // No draft is a failure: the person would have got nothing.
      passed: draft !== null && failingRules.length === 0,
      failingRules,
      inputTokens: counting.inputTokens,
      outputTokens: counting.outputTokens,
    };
    inputTokens += counting.inputTokens;
    outputTokens += counting.outputTokens;
    cachedInputTokens += counting.cachedInputTokens;
    outcomes.push(outcome);
    input.onOutcome?.(outcome);
  }
  return {
    model: input.model,
    outcomes,
    passed: outcomes.filter((outcome) => outcome.passed).length,
    total: outcomes.length,
    inputTokens,
    outputTokens,
    costUsd:
      input.rates === undefined
        ? 0
        : costOfUsage(input.rates, {
            inputTokens,
            outputTokens,
            cachedInputTokens,
          }),
  };
}
