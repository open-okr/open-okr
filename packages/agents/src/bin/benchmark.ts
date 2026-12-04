#!/usr/bin/env node
/**
 * `pnpm ai:benchmark`: how often a real model's drafted OKRs pass the quality canon
 * (docs/plans/ai-drafting-quality-benchmark.md).
 *
 *   OPENOKR_AI_API_KEY=... pnpm ai:benchmark --provider anthropic --model <id>
 *
 * Sends the 30 fixed requests to `draftObjective`. A draft passes with no Block and
 * no Warn. Costs real money, usually well under a US dollar a run. Reads no
 * database, writes no file and stores nothing: it prints, and the number goes in the
 * key result's check-in. Never in CI. Exit 2 is a usage error.
 */
import { parseArgs } from "node:util";
import { createAIProvider } from "@openokr/adapters";
import { findSeededModel } from "@openokr/core";
import { runBenchmark } from "../benchmark.ts";

const { values } = parseArgs({
  options: {
    provider: { type: "string" },
    model: { type: "string" },
  },
});
const apiKey = process.env.OPENOKR_AI_API_KEY ?? "";
const provider = values.provider;
const model = values.model;
if (
  (provider !== "anthropic" &&
    provider !== "openai" &&
    provider !== "google" &&
    provider !== "openrouter") ||
  model === undefined ||
  apiKey === ""
) {
  process.stderr.write(
    "Usage: OPENOKR_AI_API_KEY=... pnpm ai:benchmark --provider anthropic|openai|google|openrouter --model <id>\n",
  );
  process.exit(2);
}

const rates = findSeededModel(provider, model);
if (!rates) {
  process.stderr.write(`${model} has no price in the catalogue.\n`);
  process.exit(2);
}

const client = createAIProvider(
  { provider, apiKey },
  {
    policy: {
      contextEgress: "all",
      redactPersonalData: false,
      noTraining: true,
      allowedHosts: [],
    },
  },
);

process.stdout.write(`\nDrafting benchmark, ${model}. Costs real money.\n\n`);
const result = await runBenchmark({
  provider: client,
  providerKind: provider,
  model,
  rates,
  onOutcome(outcome) {
    const detail = outcome.drafted
      ? outcome.failingRules.join(", ")
      : "no draft returned";
    process.stdout.write(
      `  ${outcome.id}  ${outcome.passed ? "pass" : "FAIL"}  ${detail}\n`,
    );
  },
});

const rate = result.total === 0 ? 0 : (result.passed / result.total) * 100;
process.stdout.write(
  `\nPass rate: ${result.passed} of ${result.total} (${rate.toFixed(1)}%)\n` +
    `Tokens: ${result.inputTokens} in, ${result.outputTokens} out\n` +
    `Cost: $${result.costUsd.toFixed(4)}\n`,
);
await client.stop();
