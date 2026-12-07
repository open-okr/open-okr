/**
 * The benchmark's core against the deterministic mock (plan 0.11.0 B2).
 * It proves the run covers the whole fixed set and scores every request. It
 * says nothing about a real model's quality, which is what the command is for.
 */
import { MockAIProvider } from "@openokr/adapters";
import type { DraftedObjective } from "@openokr/core";
import { describe, expect, it } from "vitest";
import { failingRulesOf, runBenchmark } from "../src/benchmark.ts";
import { BENCHMARK_REQUESTS } from "../src/evaluation/benchmark-requests.ts";

const DRAFT: DraftedObjective = {
  title: "Mid-market customers see value in their first week",
  description: "Activation is the gap between a signed contract and a renewal.",
  keyResults: [
    {
      title: "Raise week-one activation from 41% to 60%",
      unit: "%",
      direction: "increase",
      indicatorType: "lagging",
      baseline: 41,
      target: 60,
    },
    {
      title: "Hold a day-two call with 90% of new accounts, up from 20%",
      unit: "%",
      direction: "increase",
      indicatorType: "leading",
      baseline: 20,
      target: 90,
    },
  ],
};

const mockWith = (content: string) =>
  new MockAIProvider({
    chatResponse: {
      content,
      usage: { inputTokens: 100, outputTokens: 50 },
    },
  });

describe("runBenchmark", () => {
  it("scores all 30 requests against the mock", async () => {
    const seen: string[] = [];
    const result = await runBenchmark({
      provider: mockWith(JSON.stringify(DRAFT)),
      providerKind: "anthropic",
      model: "mock",
      onOutcome: (outcome) => seen.push(outcome.id),
    });
    expect(BENCHMARK_REQUESTS).toHaveLength(30);
    expect(result.total).toBe(30);
    expect(result.outcomes).toHaveLength(30);
    expect(seen).toEqual(BENCHMARK_REQUESTS.map((request) => request.id));
    expect(result.passed).toBe(
      result.outcomes.filter((outcome) => outcome.passed).length,
    );
    expect(result.inputTokens).toBe(30 * 100);
    expect(result.outputTokens).toBe(30 * 50);
    expect(result.costUsd).toBe(0);
  });

  it("fails a request that gets no draft", async () => {
    const result = await runBenchmark({
      provider: mockWith("not json at all"),
      providerKind: "anthropic",
      model: "mock",
      requests: BENCHMARK_REQUESTS.slice(0, 2),
    });
    expect(result.total).toBe(2);
    expect(result.passed).toBe(0);
    expect(result.outcomes.every((outcome) => !outcome.drafted)).toBe(true);
  });

  it("names the rule keys that fail, as the canon words them", () => {
    const request = BENCHMARK_REQUESTS[0];
    if (request === undefined) {
      throw new Error("The request set is empty.");
    }
    const rules = failingRulesOf(request, {
      ...DRAFT,
      keyResults: [],
    });
    expect(rules).toContain("KR-1");
  });

  it("does not fail a draft on an Info check, as the coach would not", () => {
    const request = BENCHMARK_REQUESTS[0];
    if (request === undefined) {
      throw new Error("The request set is empty.");
    }
    // Every key result lagging is KR-4's "All lagging" row, which METHOD.md
    // §4 sets at Info: a note, never a Block or a Warn.
    const rules = failingRulesOf(request, {
      ...DRAFT,
      keyResults: DRAFT.keyResults.map((keyResult) => ({
        ...keyResult,
        indicatorType: "lagging",
      })),
    });
    expect(rules).not.toContain("KR-4");
  });
});
