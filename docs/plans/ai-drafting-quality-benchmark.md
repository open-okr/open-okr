# Plan: measure how often AI-drafted OKRs pass the quality canon

Written 12 November 2026 by Agung. Agung's Q4 2026 key result: "At least 80% of AI-drafted OKRs in a fixed test set pass the 26 METHOD quality checks". Today it is at 0, because nothing measures it yet. Nothing here is approved.

## 1. What exists, and what it cannot answer

| Piece | What it proves | Why it does not measure the key result |
|---|---|---|
| The quality canon in `packages/method` (METHOD.md §4) | Judges one objective and its key results, each check at Block, Warn or Info | Judges whatever it is given; nobody gives it AI drafts in bulk |
| `pnpm ai:evaluate` (`docs/design/ai-evaluation.md`) | Each AI capability's request and reply, against a mock model | A mock answers what the fixture says, so it says nothing about a real model's quality |
| `pnpm ai:evaluate --provider ... --model ...` | A real model answers, in the schema, within budget, sending nothing personal | Checks the shape of the answer, not whether it passes the canon |
| `pnpm method:verdicts` | 20 real OKR drafts through the canon, for a person to read | The 20 drafts were written by people, not by the AI |
| `draftObjective` and `proposeObjectives` | The two capabilities that write a whole OKR | Nothing scores their output |

**The gap:** a fixed set of drafting requests, a run that sends them to a real model, and a score from the canon. With those, the key result has a number.

## 2. What to build

| # | Step | Deliverable | Size |
|---|---|---|---|
| B1 | **The fixed test set.** 30 plain-language ambitions, at least 5 per industry from 4 industries (SaaS, manufacturing, retail, health care), mixing company, team and personal levels. No real customer data | A fixture file beside the evaluation sets, frozen for the quarter | S |
| B2 | **The benchmark run.** `pnpm ai:benchmark --provider <p> --model <id>`: sends each request to `draftObjective`, runs the reply through the canon, prints each draft with its failing checks, and the pass rate. Reads no database and writes nothing. Costs real money, like `ai:measure`, so never in CI | A command that prints the result. No report file: the number goes in the key result's check-in | M |
| B3 | **The baseline.** One run with today's built-in prompt on the model OKRGoal uses in production, before any prompt change | The first number for the key result, recorded in the check-in | S |
| B4 | **Improve.** Read the most frequent failing checks and change the `draft.objective` prompt, or have the drafter run `rewriteForRule` once on a failing check before it answers. Rerun after each change on the same set | Changes to the built-in prompt in code, not through `ai.updatePrompt`, which reaches one workspace (B-Q5). Each with its new pass rate and Akmal's yes before it merges (B-Q3). Row H5 of [0.12.0](release-0.12.0.md) | M |
| B5 | **Dropped (B-Q4 c, Agung, 4 December 2026).** Was: **Keep it.** The usage card shows the latest benchmark beside the evaluation result, so a prompt change that lowers it is visible | A line in the AI console | S |

B1 set: `packages/agents/src/evaluation/benchmark-requests.ts` (30 requests, ids B1-01 to B1-30).

## 3. Schedule

| Week | Work | Key result value after it |
|---|---|---|
| 16 to 22 Nov | B1 and B2 | Still 0, but measurable |
| 23 to 29 Nov | B3, the baseline | The baseline, whatever it is |
| 30 Nov to 20 Dec | B4, one change and one rerun at a time | Each rerun's pass rate |
| Before the cycle closes | The final run (B5 dropped) | The final score |

## 4. Decisions needed before building

| # | Question | Recommended |
|---|---|---|
| Q1 | What counts as a pass: no check at Block, or no check at Block or Warn? | **No Block and no Warn.** Gate 4 already refuses a Block, so a Block-only bar would measure almost nothing; warnings are what the coach exists for |
| Q2 | Which capability is scored: `draftObjective` alone, or `proposeObjectives` too? | **`draftObjective` first**, the one a person uses on the form; `proposeObjectives` later with its own set |
| Q3 | Which model, and how much may one run cost? | The model OKRGoal production uses, capped at about 1 US dollar a run; Akmal decides the provider key |
| Q4 | Is B2 a new command in the repo, so a design note and a pull request, or a script kept outside the repo? | **In the repo**, beside `ai:evaluate`, so anybody can rerun it |
| Q5 | Does this key result need Akmal's approval for the prompt changes in B4? | Yes, a prompt change alters what every workspace receives. **Answered by Akmal on 23 December 2026: yes, each one that reaches `main`. Trials on a branch need none** |
