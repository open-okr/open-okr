# OpenOKR 0.12.0, checks before the release

The checks of section 8 of [plan 0.12.0](../plans/release-0.12.0.md), run before the release pull request. The F5 row carried from 0.11.0 is included.

## Run details

| Item | Value |
|---|---|
| Who ran it | Claude, an AI agent, through scripts, a browser and SQL. Not a person. It judges whether things work as the plan says, not how clear they feel |
| Commit | `bef4e7da` (branch `agung`, PR #276), as a production build |
| Run | 23 December 2026, 21:45 to 00:05 (WIB) |
| Method | Three standalone servers with their schedulers and relays on, each with its own fresh Postgres 17 database, and a local mail catcher. No mail left the machine |
| AI | No provider configured on any instance |
| Not real | No chat provider was connected and there was no public address |

## Results

| Check | Result |
|---|---|
| An idle workspace is quiet | Pass. Four audit rows in two hours, all from runs that did something. See "Two idle hours" |
| The Champion still works | Pass, without the draft. On a separate Northwind instance, the hourly run wrote one reminder and one inbox item for the check-in due that day, and sent one mail. Publishing it in the browser marked that reminder acted and the item read in the same second (Q10). The other two people's reminders were left alone. **No draft and no proposal were made, because drafting needs an AI provider.** Those two were checked on 28 December, see "The Champion's draft" |
| An agent-made workspace is quiet too | Pass. No audit row at all |
| F5 | Partly. See below |
| From an address to an objective | Pass. Claude Code in an empty folder, given only the instance address, wrote one objective and two key results in 19 turns and 69 seconds. The person gave an email address, an optional name and workspace name, and one number. The agent first offered two ways to connect and tried its own `claude mcp add` before it asked for the address |
| The same through a hosted chat client | **Not done.** It needs a public HTTPS instance. `e2e/s40c` covers the consent screen in CI |
| An invited person | Pass. A second, scripted agent joined with the invited address alone |
| A fresh self-hosted instance | Pass. The smoke test ran as CI's "Compose target" job, not here. A second fresh instance was claimed through `/api/mcp` with the setup code and no mail transport, and a wrong code was refused |
| Closed doors, `invite_only` | Pass. Both answers have the same shape. The uninvited address got mail with no link, and no account was made |
| Closed doors, setting off | **Differs from the plan.** Finding 3 |
| Nothing leaks | Pass on shape and range, with a small steady difference. See "Timing" |
| A slow rhythm is not held (Q9) | Pass. Monthly rhythm, last active 25 days ago: the mail went out. Weekly rhythm, last active 15 days ago: inbox only, with the reason "no activity for 15 days". Last activity and due dates were set by SQL |
| AI off | Pass. Every row here ran with no provider |
| The limits | Pass. The sixth request in an hour from one caller was refused with "Too many sign-in requests. Try again in 60 minutes.", which names no address |
| Air gap | Pass. `pnpm check:air-gap` ran 8 checks, and the approval page contacted only its own host |
| Upgrade notes | Done. Three rows were missing from [upgrade.md](../runbooks/upgrade.md) and were added |
| Full suites | Pass in CI on `bef4e7da`. The release image job is skipped on a pull request |

## F5

| Item | Result |
|---|---|
| Account mail, not English | Agent sign-in mail in German and password reset request in Indonesian: pass. The notice that the password was reset arrived in English: finding 4, since fixed |
| Notification mail, not English | Pass for a batched notification, in Indonesian. A mention set to "immediate" was not mailed: finding 2, since fixed |
| Chat template | **Not sent through a real provider.** The template and mapping suites pass (61 tests) |
| Account export | Pass. JSON, 17,678 bytes |
| Workspace archive | Created and listed on the screen (91 rows). The download was not repeated here. CI's `s36j` covers it |
| List export through the background worker | Pass. The CSV headers are in Indonesian. State and level values stay as codes, such as `on_track` |

## Timing

The start tool, 100 calls for each address, limits raised for the test and put back afterwards. Milliseconds.

| Address | p50 | p90 | Max | Mean |
|---|---|---|---|---|
| With an account | 9.3 | 11.5 | 18.8 | 9.5 |
| Without | 8.0 | 9.9 | 13.8 | 8.4 |

The ranges overlap. The averages differ by about 1.2 ms on a local connection with no network in between.

## Two idle hours

From 21:57 to 00:02. Nobody signed in, and one server ran both workspaces with its scheduler on. The counts for the release pull request:

| Audit action | Seeded workspace | Agent-made workspace |
|---|---|---|
| `notifications.drainBatches` | 1, which sent 5 batches | 0 |
| The three sweeps | 0 | 0 |
| Scheduled `agents.runChampion` | 3 | 0 |

| Champion run | What it did |
|---|---|
| 22:15, daily | Delivered 5 reminders and held 8 |
| 22:45, cycle | Held 1 |
| 23:15, daily | Held 6 repeats, recorded once each (Q3) |

In the same time the scheduler ran the drain and the support sweep 25 times each, and every hourly job twice or more. None failed.

## The Champion's draft

Run on 28 December 2026 against a copy of a demo database, on `main` at `0fcbabda` with the fix for finding 7, as a development server with its scheduler off. The model was `openai/gpt-6-luna` through OpenRouter, and an administrator pressed "Nudge queue".

| Step | Result |
|---|---|
| First run | One draft for the objective six days overdue, waiting in the owner's review queue and marked "Drafted by AI". It carried no key result values, as designed. It cost under $0.001 |
| Second run, with the first run's reminders removed | The reminders were written again and pointed at the same proposal. No second proposal |

The draft was not applied.

## Findings

| # | Finding | Evidence | Needs |
|---|---|---|---|
| 1 | **Blocked the release.** 751 texts are not translated: German 135, and Spanish, French, Italian and Portuguese 154 each. Indonesian and Malay have none | `pnpm i18n:check --release` fails. 0.11.0 shipped with none pending. The German approval page shows English | A translation run, which needs a provider key, or translation by hand. **Fixed after the run**: all 751 translated with `openai/gpt-6-luna` for $0.01, read through and corrected by hand where the meaning or the button names were wrong. No native speaker has read them |
| 2 | A mention that is set to "immediate" sends no mail at all. That is the default for every member. The inbox item is written, and `sent_at` stays empty | `notifyRecipients` in `packages/core/src/notifications/create.ts` writes the row without a batch, and only batches are drained. Watched for 17 minutes. The same mention with the setting off was mailed at the next drain. 0.11.0 has the same code | **Fixed after the run** in `24f0464a`. Checked on a new build: the mail left 0.6 seconds after the comment, in Indonesian |
| 3 | With agent sign-in off, the three sign-in tools are still listed and the server still tells the agent to ask for an email. A start is refused with the same sentence for every address | Section 8 expects "not listed". Decision D9 in [agent-sign-up.md](../design/agent-sign-up.md) has the tools answer | **Settled on 28 December**: D9 stands, the code is right, and section 8 is corrected |
| 4 | "Your OpenOKR password was reset" is sent in the instance's default language, while the reset request before it follows the person's | `sendPasswordChanged` in `packages/core/src/outbox/handlers.ts` | **Fixed after the run**: the reset page's language, then the person's own, then the instance's, then English. The other account mails (address confirmation, sign-in email change, account deletion) had the same fault and follow the same order now, covered by tests |
| 5 | An uninvited address gets mail with the subject "Approve your AI agent on OpenOKR", though there is nothing to approve | Seen with `invite_only` | **Fixed on 28 December**: a mail with nothing to approve has the subject "About a sign-in request on OpenOKR", and its preview line states the outcome |
| 6 | A batched notification goes out by mail whatever channel the member chose, "In the product only" and Slack included | Read in the code, not watched: `sendDigest` in `packages/core/src/outbox/handlers.ts` never looks at the batch's channel. Mentions set to "immediate" do respect "In the product only" | **Fixed after the run** in `d00031b1`, covered by tests. Not sent through a real chat provider |
| 7 | A Champion run's log says "3 change(s) proposed" when it only linked reminders to proposals that were already waiting. The review queue is right: five KPIs, five proposals | `proposed` in `packages/core/src/nudges/run.ts` counts linked proposals, not new ones | **Fixed after the run**: the count is read back by run. Watched on 28 December: a second run reminded and claimed no proposal |
| 8 | With AI on, an overdue objective whose owner has no account costs one AI call every hour. The draft rides on the owner's reminder, that reminder is never written, and so nothing remembers the draft was made | Found on 28 December: two runs, two `draftCheckIn` calls for the same objective, no proposal | **Fixed after the run**: no draft is asked for when the owner cannot receive it. Covered by a test |
| 9 | A drafted check-in said "off track" with a confidence of 0.9. In a check-in, confidence is how likely the objective is to be reached. The model seems to have answered how sure it was of the status | Seen once, on 28 December, with `openai/gpt-6-luna`. `CHECK_IN_SYSTEM` in `packages/agents/src/drafter.ts` never says what confidence means. The owner sees the figure before applying the draft | A prompt change, which needs Akmal's yes (B-Q3). Moved to the 0.13.0 plan, row H4 |
