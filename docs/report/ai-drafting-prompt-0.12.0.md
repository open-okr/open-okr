# The drafting prompt, before and after (0.12.0, H5)

Measured on 24 December 2026 against OpenRouter, model `openai/gpt-6-luna`. A pass is no check at Block or Warn. For a person to read, not a gate.

## Result

| Requests | Before | After |
|---|---|---|
| The 30 fixed requests, three runs | 40 of 90 (44%) | 78 of 90 (87%) |
| The same, one more run with `pnpm ai:benchmark` | 12 of 30 (40%) | 23 of 30 (77%) |
| The four runs together | 52 of 120 (43%) | 101 of 120 (84%) |
| 16 new requests the prompt was not tuned on, three runs | 14 of 48 (29%) | 39 of 48 (81%) |

One run moves by several drafts, so read the runs together. The aim is 80%.

## What changed

| Cause | Before, in 90 drafts | Change |
|---|---|---|
| One key result, or six (KR-1) | 35 | The prompt asks for two to five, from the METHOD.md thresholds |
| A title that names the work, or carries figures (OBJ-1, OBJ-2) | 28 | The prompt asks for the end state, short and without digits |
| Activity instead of effect (KR-5) | 7 | The prompt asks for the effect the activity is for |
| No draft came back | 2, and 11 to 15 once drafts were longer | The reply limit goes from 900 to 2,500 tokens. The lost replies stopped at exactly 900 |

## What still fails

Mostly KR-5 and OBJ-1 on a word: "tasks", "tickets" and "complete" are on the METHOD.md word lists, so "mobile task completion rises from 70% to 85%" warns. The lists are not changed here.

## What to know

The model fills in figures nobody gave it, as before: round ones the writer is expected to correct. Two key results in place of one means one more such figure in some drafts.
