# Live AI runs for 0.11.0 (F3 and B3)

Run on 4 December 2026 against OpenRouter, model `openai/gpt-6-luna`, the product's default for the OpenRouter `balanced` tier (`packages/adapters/src/drivers/ai/openrouter.ts`). Key supplied by the owner, not stored. For a person to read, not a gate.

## F3: `pnpm ai:evaluate` in every language

`pnpm ai:evaluate --provider openrouter --model openai/gpt-6-luna`. 25 sets, 285 fixtures. Each fixture that expects an answer runs once per shipped language.

| Result | Count |
|---|---|
| Sets passing | 13 of 25 |
| Fixtures failing | 20 of 285 |
| Failures on the language check | 20 of 20 |
| Failures on content or schema | 0 |

Every failure is a reply that did not read as the requested language. The check finds no common word of that language in the reply (`packages/agents/src/evaluation/locale-replies.ts`), or for Arabic and Chinese no character of its script, so a failure is almost certainly an English reply rather than a false alarm.

| Language | Failing fixtures |
|---|---|
| Indonesian | 6 |
| Malay | 4 |
| French | 3 |
| Spanish, Italian | 2 each |
| German, Portuguese, Arabic | 1 each |
| English, Simplified Chinese | 0 |

Sets with a failure: `rewriteForRule`, `suggestParent`, `refineRecoveryTitle`, `narrateDigest`, `suggestKpi`, `planRun`, `clusterNotes`, `narrateDiagnostic`, `draftMinutes`, `answerGrounded`, `streamGrounded`, `reviewAlignment`.

**Reading:** the writing-language instruction does not hold every time on this model, worst for Indonesian and Malay. Fixing it is a change to the built-in prompts (`withWritingLanguage`), which B-Q3 and B-Q5 govern. Not fixed in 0.11.0.

**Correction, 24 December 2026: the reading above does not hold.** The replies of that run were not kept, so it cannot be checked itself. It was repeated with every reply kept. All 21 language failures were replies in the right language, or a review with nothing to say. The check knew about ten common words per language and failed any reply without one, such as "Panggilan hari kedua berjalan baik". The check now fails a reply only when it reads more as English than as the language asked for. With it, 570 live replies gave one language failure, a real one: an English reason where Portuguese was asked for. No prompt was changed.

## B3: drafting benchmark baseline

`pnpm ai:benchmark --provider openrouter --model openai/gpt-6-luna`, the 30 requests of B1. A pass is no check at Block or Warn, each check at the level a fresh workspace gives it.

| Result | Value |
|---|---|
| Pass rate | 14 of 30 (46.7%) |
| No draft returned | 2 |
| Tokens | 9,653 in, 21,481 out |
| Cost | $0.0117 |

| Failing rule | Requests |
|---|---|
| KR-1 (number of key results) | 11 |
| OBJ-2 | 4 |
| OBJ-1 | 3 |
| KR-5 | 2 |

The first run reported 2 of 30, because the command counted every check's raw status: KR-4, an Info check, failed 24 drafts. The command now applies each check's enforcement level first, as the coach does, and a test pins it.

This is the baseline B4 improves against.
