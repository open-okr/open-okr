# Plan: release 0.11.1

Written on 17 December 2026, from the second review of [0.11.0](release-0.11.0.md#11-second-review-17-december-2026). Release owner: Akmal.

Status: **folded into [0.12.0](release-0.12.0.md) on 18 December 2026, by the release owner. There is no 0.11.1 release.** Rows Q1 to Q11 are built from section 3 of this file. Their order, the checks before the release and the upgrade notes are in the 0.12.0 plan, and where the two files disagree that one wins. Q2, Q5, Q6 and Q11 were built in PR #269. **Akmal answered D1 to D6 on 23 December 2026 (section 4), and rows Q1, Q3, Q8, Q9 and Q10 below were amended the same day to match.** D7 is answered in the 0.12.0 plan as N10.

This patch does one thing: **a workspace nobody is using should cost nothing and say nothing.** Today it does neither. The scheduler writes audit rows about sweeps that found nothing, the OKR Champion pays a model every hour to redraft a check-in nobody has read, and a person who left after their first day is sent mail every morning. None of it is new in 0.11.0. All of it was found by reading a running instance.

Each numbered row is one change in the CLAUDE.md change loop. **S** is under a day, **M** is a few days. Line numbers are those of `main` at `b4a7f65e` and will drift, so every row also names the function.

## 1. What was measured

On a hosted instance running 0.10.0, read through read-only transactions. These are rates per workspace, and they follow from the schedule in the code, so any instance shows the same.

| What is written | Per workspace, per day | Why |
|---|---|---|
| `notifications.drainBatches`: one activity, one audit row, one `feed.added` outbox row | 288 | The drain runs every five minutes and records itself with `claimed: 0` |
| Champion runs: one `agent_runs` row, one activity, one audit row, one `agentRun.changed` and one `feed.added` outbox row | 96 | Four cadences, each checked hourly, each recorded with `recorded: 0` |
| Coach run, blob reap, message-log sweep, tool-call sweep | 4 | Daily, recorded whether or not anything was done |
| Calls to the model for `draftCheckIn` | 24 for each overdue objective | The hourly run drafts before it looks for the proposal already waiting |
| Suppressed nudge rows | Up to 24 for each overdue objective and each recipient | A held or deduplicated nudge is recorded again on every hourly run |
| Inbox items | Up to 24 for each overdue objective | Each `ceiling` row becomes its own notification |

Taken together: **about 385 audit rows, 385 activity rows and 480 outbox rows a day for a workspace with nobody signed in.** Outbox rows are purged after 30 days. Activity rows are never purged. Audit rows are append-only by a database trigger and can never be removed. On the instance read, 99.6% of all audit and activity rows were these, and the database grew by roughly 20 MB per idle workspace per month.

Three more things the same reading showed:

| Finding | Row |
|---|---|
| No nudge has ever been recorded as acted on, on any workspace. Nothing in the code sets `nudges.acted_at` | Q10 |
| Nudges were addressed to agent members and to sample people with no account. Some were stamped as sent | Q7 |
| A closed workspace is tried on every scheduler tick and logs a failure each time. The log line prints the workspace's slug, which for a personal workspace is a person's name | Q6 |

## 2. The rows

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| Q1 | Nothing visible. An idle workspace stops gaining audit rows | The four housekeeping sweeps record nothing when they changed nothing, and say so | No. Updates `operation-pipeline.md` in the same change | S | D1 |
| Q2 | Nothing visible. AI credits are not spent on drafts nobody sees | The Champion drafts a check-in once for each due date, not once an hour | No | S to M | None |
| Q3 | The inbox holds one item for an overdue check-in, not one an hour | A held or deduplicated nudge is recorded once in the deduplication window, and a held nudge makes one inbox item for each subject | No. Updates `agents.md` and AI-NATIVE-PLAN §5.4 in the same change | M | D2 |
| Q4 | Nothing visible. Admin > Agents lists runs that did something | A scheduled agent run that did nothing leaves no run row, activity, audit row or outbox row | No. Contract changes: `runId` becomes nullable | M | D1, Q2, Q3 |
| Q5 | The activity feed no longer shows housekeeping | Housekeeping kinds, and scheduled run completions, are kept out of the feed and send no live ping | No | S | None |
| Q6 | Nothing visible. A scheduler log where "failed" means something | The scheduler skips a workspace that is not active for the jobs the freeze would refuse, and its log names the workspace by id | No | S | None |
| Q7 | A sample person or an agent is never "reminded" | Nudge recipients are people with somebody behind them. Escalation skips a role held by anybody else | No, unless a new suppression reason is needed, which is a migration | S to M | D3 |
| Q8 | In a workspace of one, a late check-in is one reminder a day, not one for each escalation step | A check-in ladder step past the owner's own counts only when it reaches somebody new | No | M | D4, Q7 |
| Q9 | Somebody who stopped using the product stops getting mail from it | Mail and chat are held for a member with no activity for 14 days or two check-in periods, whichever is longer | **Yes.** A METHOD.md §11 threshold, a new suppression reason, a migration | M | D5 |
| Q10 | A reminder goes away when the check-in is published | Publishing the check-in a period owed marks its reminders acted and their inbox items read | No | M | D6 |
| Q11 | Admin sees which agent client connected | The MCP session records the client's name and version | No | S | None |

## 3. Each row in detail

Read the row, then the files it names, before restating the change. Where a row says "stop and report", do that instead of improvising.

### Q1. Empty sweeps record nothing

| | |
|---|---|
| Branch | `fix/empty-sweeps-record-nothing` |
| What is wrong | Each of the four actions returns its `activity` and `audit` whatever it found. The pipeline already allows leaving both out: `packages/core/src/operations/operation.ts`, about lines 156 to 166, declares `activity?` and `audit?` and says a no-op may omit them. `packages/core/src/actions/roles.ts`, about lines 383 to 466, already does it |
| Change | In each `execute`, when nothing was changed, return the result with no `activity`, no `audit` and no `outbox`, and with the marker below |
| The marker (D1, 23 December 2026) | An operation that records nothing says so. In `OperationOutcome`, `packages/core/src/operations/operation.ts`, make the audit row required unless the outcome carries a marker such as `unchanged: true`, so an operation that forgets its audit row does not compile. Three returns leave it out today and take the marker: two in `assignRoleOperation` (`packages/core/src/actions/roles.ts`) and one in `goals.importValue` (`packages/core/src/actions/check-ins.ts`). The `instance.*` actions do not go through this type. **Stop and report** if a fourth turns up that did change something |

| Action | File and function | "Nothing was changed" means |
|---|---|---|
| `notifications.drainBatches` | `packages/core/src/actions/notifications.ts`, `drainNotificationBatches.execute`, about 1151 to 1195 | `drained.claimed === 0` |
| `blobs.reapOrphans` | `packages/core/src/actions/blobs.ts`, `reapOrphanedBlobs.execute`, about 460 to 544 | `orphans.length === 0` |
| `channels.sweepMessageLog` | `packages/core/src/actions/channels.ts`, `sweepMessageLogRetention.execute`, about 1309 to 1374 | `swept.deleted === 0`. Retention defaults to 0, so today every workspace records a sweep that is switched off |
| `connections.sweepToolCalls` | `packages/core/src/actions/connections-admin.ts`, `sweepToolCalls.execute`, about 367 to 459 | Nothing deleted, ratings included |

| | |
|---|---|
| Tests first | One new test beside each action's existing ones: `packages/core/test/digest-drain.test.ts`, `blobs.test.ts`, `channel-retention.test.ts`, `connections-admin.test.ts`. For the marker, a type test: an outcome with neither an audit row nor the marker does not compile. Count `activities`, `audit_events` and `outbox` for the workspace, run the action with nothing to do, count again: all three unchanged. The existing tests for a run that did something must still find one activity and one audit row |
| Keep | The activity catalogue entries and their renderers, including the "nothing to clear" messages. Rows written before this change still exist and still have to render |
| Documents, same change | `docs/design/operation-pipeline.md`, "What the pipeline guarantees": it says `execute` must return its audit row, and the code has had it optional for some time. Write the rule as D1 states it, with the marker, which makes the table's sentence about compiling true again. `packages/core/src/activities/catalogue.ts`, the comment about lines 892 to 895, says the pipeline requires an activity row. Correct it |
| Changeset | Patch, `@openokr/core` and `@openokr/web`. Say that an instance stops recording sweeps that did nothing, and that rows already written stay |
| Done when | The four tests pass, `pnpm check:fast` and `pnpm test:changed` are green |

### Q2. The Champion drafts a check-in once

| | |
|---|---|
| Branch | `fix/champion-drafts-once` |
| What is wrong | `packages/core/src/nudges/service.ts`, the check-in ladder. About lines 490 to 493 the only condition for calling the model is `input.drafter && past > 0 && !holiday`. `draftFor`, about 616 to 661, reads the key results and calls `drafter.draftCheckIn`. Only afterwards does `recordProposalInTx`, about 827 to 844, find the proposal that is already pending and return its id, so the new draft is discarded. An objective stays overdue until somebody publishes, so this repeats every hour |
| Why it is a defect | The code's own rule in `packages/core/src/nudges/run.ts`, about line 637: "A draft nobody will see is still a paid call." And AI-NATIVE-PLAN §1 rule 7, cost is visible and capped. Each call also debits the workspace's AI credits (`packages/core/src/ai/usage.ts`, about 149 to 156) |
| Change | Look before drafting. Skip the model call when a `goals.publishDraftedCheckIn` proposal already exists for this objective and this due date, in any state. Pending: reuse its id, as today. Dismissed: the person said no, so do not draft again for this due date. Use the due moment the ladder is chasing (the objective's `next_check_in_at`) to tell one due date from the next. Read `recordProposalInTx` first and reuse its lookup, moved ahead of the call |
| Tests first | In `packages/core/test/champion-drafting.test.ts`, with a drafter that counts its calls. Given an overdue objective and no proposal, when the hourly run fires three times, then `draftCheckIn` was called once and one proposal is pending. Given that proposal is dismissed, when the run fires again, then no call. Given the next due date has passed, when the run fires, then one more call |
| Must not change | With the AI provider off there is no drafter and nothing here runs. The deterministic nudge is unchanged |
| Documents, same change | `docs/design/agents.md`, the Champion's check-in drafting: add the rule in one sentence |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |
| Done when | The three tests pass and the local tier is green |

### Q3. A held nudge is recorded once, and makes one inbox item

| | |
|---|---|
| Branch | `fix/held-nudges-once` |
| Needs | D2 |
| What is wrong | `recordNudgesInTx` in `packages/core/src/nudges/service.ts`, about 670 to 802, inserts a row for every decided nudge on every run. `previousFor`, about 1022 to 1026, counts only rows that were sent, so a suppressed row never stops the next one. Once a person has had five sends in a week every hourly run writes another `ceiling` or `dedup` row. Each `ceiling` row then becomes an inbox notification of its own: at the next digest through `packages/core/src/nudges/deliver.ts` about 384 to 390 and `packages/core/src/nudges/held.ts` about 77 to 89, or at once when the daily summary is off, `service.ts` about 779 to 800 |
| Why it is a defect | METHOD.md §11 and AI-NATIVE-PLAN §5.4: one nudge per subject per member per day unless the escalation step increases. AI-NATIVE-PLAN §1: nudges are a budget, not a firehose. The hard rule that a suppressed message is a recorded row stays satisfied by one row |
| Change, part 1 | Do not insert a suppressed row when one already exists for the same rule key, subject and recipient, with the same reason, inside the deduplication window, unless the escalation step is higher. The window is the registry's `cadence.nudgeDeduplicationHours`. **No new threshold.** If the decision is a rule about practice, it belongs in `packages/method/src/suppression.ts` beside the existing dedup rule, with the conformance suite still green |
| Change, part 2 | When a held nudge is turned into an inbox item, do not add one while an unread item for the same subject and recipient exists |
| Tests first | `packages/core/test/champion.test.ts` about 259 to 265 already says "a run per hour, not a nudge per hour". Extend it: given a member past the weekly ceiling and one overdue objective, when the hourly run fires 24 times inside a day, then one suppressed row with reason `ceiling` exists and one inbox item. Given the escalation step rises, then one more row. Also `packages/core/test/nudges.test.ts` and `nudge-delivery.test.ts` for the held path |
| Documents, same change | `docs/design/agents.md` about line 298 ("A suppressed nudge writes a suppression record with the reason") and the acceptance criterion about 370 to 372: say once in the window. AI-NATIVE-PLAN §5.4: add the sentence |
| Keep (23 December 2026) | A proposal on a held nudge is still written when the held row is not. `recordNudgesInTx` writes the proposal first on purpose: holding the message does not withdraw the change it offers |
| Stop and report if | A delivered reminder should also reuse an unread item. `deliver.ts` writes one item for each delivered nudge, at most one a day for a subject. Part 2 is about held nudges only |
| Existing rows | Not touched by this row. They are Q12 of the 0.12.0 plan |
| Changeset | Patch, `@openokr/core`, `@openokr/web`, and `@openokr/method` if the rule moved there |
| Done when | The tests pass, `pnpm method:check` is green, and the local tier is green |

### Q4. A scheduled run that did nothing leaves nothing

| | |
|---|---|
| Branch | `fix/empty-agent-runs` |
| Needs | D1. Q2 and Q3 merged first: before them, no run is empty in a workspace with an overdue objective |
| What is wrong | `packages/core/src/actions/agents.ts`. `runChampion.execute` inserts the `agent_runs` row before any work, about 1061 to 1073, because a proposal needs a `run_id`. It then always marks the run completed and returns the activity, the audit row and `agentRunChangedEvent`, about 1152 to 1200, without looking at what the run did. `runCoach` does the same, about 1278 to 1403. The daily, weekly and cycle cadences are checked hourly on purpose (`packages/agents/src/schedule.ts`, about 45 to 56), so that is 96 recorded runs a day |
| Change | For a run whose trigger starts with `schedule.`: when it recorded no nudge, suppressed none, flipped no health, proposed nothing and reviewed nothing, delete the run row it inserted, inside the same transaction, and return `{ result }` with no activity, audit or outbox. The application role may delete from the table (`packages/db/src/grants.ts`, about line 47). Inserting the row only when the first thing needs it is as good, if it reads more simply |
| Keep | A run a person started from Admin > Agents ("Run one now", `apps/web/app/admin/agents/actions.ts`, about 35 to 61) always leaves its row, even when empty: somebody asked and should see that it ran. The cost-cap halt, about 994 to 1050, always leaves its row: a halt is something |
| Contract | The output's `runId: z.uuid()`, about line 918, becomes nullable. Run `pnpm gen:contract` and commit `contract/*.json`. `pnpm check:contract` must be green |
| Tests first | `packages/core/test/champion.test.ts` about 259 to 265 expects two run rows after two runs: the second is now empty, so it expects one. `packages/core/test/champion-cadences.test.ts` about 1227 to 1230 expects triggers `schedule.daily` and `schedule.cycle`: check each of those runs does something in that test, and adjust if one does not. New: a scheduled run with nothing to do leaves `agent_runs`, `activities`, `audit_events` and `outbox` unchanged. A manual run with nothing to do leaves one run row |
| Documents, same change | `docs/design/agents.md` about 489 to 491 |
| Changeset | Patch. Name the contract change: a scheduled run with nothing to do answers `runId: null` |
| Done when | The tests pass, the drift gate is green, the local tier is green |

### Q5. Housekeeping stays out of the feed

| | |
|---|---|
| Branch | `fix/feed-without-housekeeping` |
| First, see it | The system rows are written on the workspace's own access context, and `queryFeed` (`packages/core/src/activities/feed.ts`, about line 149) leaves out only `PRIVATE_ACTIVITY_KINDS`. So a member's feed should be showing "sent 0 notification digest(s)" every five minutes. Run `./lean-dev.sh start`, seed with `pnpm db:seed --quarter`, wait ten minutes and open the feed. **If the rows are not there, stop and report what hides them.** The rest of this row assumes they are |
| Change, part 1 | Add `notifications.drained`, `blob.reaped` and `channel.log_swept` to `PRIVATE_ACTIVITY_KINDS` in `packages/core/src/activities/catalogue.ts`, about 897 to 936. `connection.tool_calls_swept` is already there |
| Change, part 2 | Keep `agent.run_completed` out of the feed when its actor is the system. A run somebody started by hand stays. The run log in Admin > Agents is where scheduled runs are read |
| Change, part 3 | In `packages/core/src/operations/operation.ts`, about 849 to 858, do not enqueue `feed.added` for an activity the feed will never show. Today a system row pings every open feed in the workspace, because the live route (`apps/web/app/api/feed/live/route.ts`, about line 130) only skips the reader's own activity |
| Tests first | `packages/core/test/activities.test.ts` about 740 to 830 asserts one `feed.added` for each activity, with a human actor: keep it. Add: a private kind enqueues none, and `queryFeed` returns neither the three kinds nor a system `agent.run_completed` |
| Effect on old rows | They disappear from the feed at once, because the filter is on the read. No data change is needed |
| End to end | Find the spec that reads the feed (`grep -rl "feed" e2e/`), run it after `pnpm build`, and name it in the summary. If no spec reads the feed, say so |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |

### Q6. The scheduler skips a workspace that is not active

| | |
|---|---|
| Branch | `fix/scheduler-skips-frozen` |
| What is wrong | `runScheduledJob` in `apps/web/lib/scheduler.ts`, about 550 to 615, runs every live workspace. For a frozen or read-only one, every job that goes through `callAction` is refused by the freeze overlay (`packages/core/src/operations/operation.ts`, about 716 to 733) and counted as failed, on every tick, for as long as the workspace stays closed. A real failure is then one line among thousands |
| Change | Before `runOne`, read the workspace's write state. When it is not `active`, count the workspace as skipped for the jobs the overlay would refuse. Jobs that do not go through the overlay and still matter for a closed workspace keep running: `audit.chain` first of all, and the purges. Read each entry of `SCHEDULED_RUNS`, about 394 to 498, and decide it one by one. Say in a comment why each kept job is kept |
| Also | The failure line prints the workspace's slug. For a personal workspace that is a person's name, and CLAUDE.md says never to log personal data. Print the workspace id |
| Tests first | `apps/web/test/scheduler.test.ts`: given one active and one frozen workspace, when a drain tick runs, then the result is ran 1, skipped 1, failed 0, and `audit.chain` still ran for both |
| Changeset | Patch, `@openokr/web` |

### Q7. Nudges go to people

| | |
|---|---|
| Branch | `fix/nudge-recipients-are-people` |
| Needs | D3 |
| What is wrong | The only recipient filter on the check-in, acknowledgement and blocker nudges is `status = 'active'`: `activeMemberIds` in `packages/core/src/nudges/service.ts`, about 864 to 881, applied in `packages/core/src/nudges/run.ts`, about 490 to 493. So a nudge can be addressed to an agent member, or to a member with no account behind them (a sample person from `demo.createMember`, `packages/core/src/demo/builder.ts` about 213 to 222, or an imported placeholder). The mail driver answers that there is no address, and the nudge is still stamped `sent_at` and still gets an inbox row (`packages/core/src/nudges/deliver.ts`, about 365 to 381 and 519 to 530) |
| The rule that exists elsewhere | Subscriptions already exclude them: `isSubscribable` in `packages/core/src/notifications/subscriptions.ts`, about 89 to 93, and TECHNICAL-PLAN "Suspended, placeholder and agent members are excluded". The daily digest skips agents (`packages/core/src/nudges/sweep.ts`, about 615 to 619). The ladder has no such rule |
| Change | One shared test of "can receive a nudge": kind human or guest, active, and a user account behind the member. Use it for every nudge reader, the daily digest included. In escalation (`memberForRole`, `service.ts` about 181 to 232), a role held by somebody who cannot receive is skipped, so the step goes to the next role |
| Find out first | How an agent came to be a recipient. Write a failing test that makes it happen (an objective whose reviewer, or a space whose coordinator, is the Coach's or the Champion's member) before changing anything |
| Not in this row | Recording "no address" as a suppression instead of a send. `suppressed_reason` carries a check constraint (`packages/db/migrations/0132_member_leave.sql`), so a new reason is a migration and needs a design. With the filter in place the case stops arising for people with no account. Report whether it can still arise for anybody else |
| Tests first | `packages/core/test/nudges.test.ts`: no nudge row for an agent, none for a member with no account, and an escalation that would have gone to one of them goes to the next role |
| Documents, same change | AI-NATIVE-PLAN §5.4: the sentence D3 approves |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |

### Q8. Escalation counts only when it reaches somebody new

| | |
|---|---|
| Branch | `fix/escalation-reaches-somebody-new` |
| Needs | D4 |
| What is wrong | In a workspace of one person, the reviewer, the coordinator and the sponsor all resolve to the champion. `escalation()` in `packages/method/src/escalation.ts`, about 83 to 85, still returns step 4 at seven days. `onePerSubject` in `packages/core/src/nudges/run.ts`, about 677 to 695, merges the targets into one row and keeps the step. Because a higher step is exempt from deduplication, the same person is reminded again at each step, and is told the matter has been escalated when there is nobody it was escalated to. The code states the intent itself: "Widening rather than repeating is what makes an escalation mean something" (`packages/method/src/thresholds.ts`, about line 152) |
| Change (amended 23 December 2026) | In the check-in ladder of `packages/core/src/nudges/service.ts`: steps 0, 1 and 2 are the owner's own and stay as they are. From step 3 up, the step recorded on a row, and the rule key it carries, is the highest step that reaches somebody not already reached at a lower one. When nobody new is reached, the row stays at the step below. So with only the owner to tell, it stays at step 2, `checkin.overdue`. "Reached" means a member who can receive a nudge, by Q7's test. `packages/method` is not changed: the ladder and its days stay as METHOD.md has them |
| Why step 2 and not step 1 | Step 1 is `checkin.due`, "Check-in due today". Held there, a check-in eight days late would still say it is due today, and `weekOf` would fold two of them into "Your check-ins this week" |
| Not in this row | The blocker and acknowledgement ladders. Their second step is a new fact for the owner too, that the date has passed |
| Tests first | `packages/core/test/champion.test.ts`: given a workspace of one member and an objective eight days overdue, then one nudge a day at step 2 with the rule `checkin.overdue`, and no row at step 3, 4 or 5. Given the due day itself, then step 1, and the next day step 2. Given a second member holds the reviewer role, then step 3 reaches them as today. Given the reviewer is also the coordinator, then day seven adds no step |
| Stop and report if | The change cannot be made without touching a day count or a step in `packages/method`. That is a METHOD.md change and not this row |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |

### Q9. Mail stops for somebody who has stopped

| | |
|---|---|
| Branch | `feat/dormant-members` |
| Needs | D5 and the METHOD.md text: both approved by Akmal on 23 December 2026. The design is [agents.md](../design/agents.md) §15. Agung approved it on 21 December, and it changed on 23 December, so it needs "design approved" once more before the code |
| What is wrong | `dueDailyDigestNudges` in `packages/core/src/nudges/sweep.ts`, about 579 to 651, picks every active member with the summary on, every day, with email as the default channel. The digest lists every unread item with no limit on age (`packages/core/src/notifications/digest.ts`, about 100 to 107), so it is never empty. Nothing anywhere slows or stops messages to a member who no longer signs in: a search of METHOD.md §11, the AI-NATIVE-PLAN trigger catalogue and the code finds no such rule. The closest text is AI-NATIVE-PLAN §1: "An agent that annoys people is a failure, not a feature" |
| The design | Written: [agents.md](../design/agents.md) §15. It wins over this table |
| Then the change | METHOD.md §11 and the registry in `packages/method/src/thresholds.ts`, the rule in `packages/method/src/suppression.ts`, a migration that adds the reason to the `nudges_suppressed_reason_check` constraint with its row-level security untouched, the reader in `packages/core/src/nudges`, TECHNICAL-PLAN §4 and DATABASE.md for the constraint, the AI-NATIVE-PLAN §6.4 row for `digest.daily`. `pnpm method:check` and `pnpm --filter @openokr/db test` as well as the local tier |

### Q10. Publishing a check-in settles its reminders

| | |
|---|---|
| Branch | `fix/check-in-settles-reminders` |
| Needs | D6 |
| What is wrong | `nudges.acted_at` exists (`packages/db/src/schema/nudges.ts`, about line 103) and no code writes it. So nobody can tell whether a reminder worked. `notifications.read_at` is set only by the "Mark read" button on one row (`packages/core/src/actions/notifications.ts`, about 596 to 639). A person who publishes the check-in still has every reminder about it unread in the inbox, and the next digest lists them again |
| Change | In the two publish actions in `packages/core/src/actions/check-ins.ts` (`goals.publishDraftedCheckIn`, about line 212, and `goals.publishCheckIn`, about line 318), inside the same Operation: set `acted_at` on the open `checkin.*` nudges for that objective, every recipient's, and set `read_at` on their inbox items. **Two conditions, 23 December 2026, are below.** A snooze is not affected, and nothing in the review inbox is hidden: the obligation has been met, not postponed |
| Condition 1: the period was answered | Settle only when the publication moved the due date. METHOD.md §7.1: a check-in posted earlier than the tolerance is an extra update, and the period is still owed. `nextAfterPublication` in `packages/core/src/cadence/engine.ts` returns the same due date for one. An edit of a published check-in settles nothing |
| Condition 2: the week's message too | A champion with two or more objectives due on one day gets a single `checkin.week`, whose subject is the member and not an objective, so the lookup above misses it. Settle it when no objective of that member is due any more |
| With Q9 | Setting `read_at` for somebody else must not make them look active. Q9 no longer reads `read_at` ([agents.md](../design/agents.md) §15.2, Q9-1) |
| Tests first | `packages/core/test/nudges.test.ts`: given two unread reminders for an objective, one to its champion and one to its reviewer, when the champion publishes, then both nudges have `acted_at` and both inbox items are read. A reminder about another objective is untouched. Given an extra update before the tolerance, then nothing is settled. Given two objectives due the same day and one `checkin.week`, then publishing the first leaves it and publishing the second settles it |
| Not in this row | The same for session reminders. Report whether the pattern carries over |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |

### Q11. The MCP session records which client connected

| | |
|---|---|
| Branch | `fix/mcp-session-client-name` |
| What is wrong | `recordSession` in `packages/core/src/api/mcp/sessions.ts`, about 98 to 128, accepts `clientName` and `clientVersion`. Its only caller, `apps/web/app/api/mcp/route.ts` about 363 to 369, passes neither, so both columns are null on every row. The route already parses the `initialize` body, about 334 to 340, and reads only `protocolVersion` |
| Change | Read `params.clientInfo.name` and `params.clientInfo.version` from the same body. Validate at the boundary: strings, trimmed, cut to a length the columns and the admin screen can take. A client that sends neither still connects |
| Tests first | No test file covers the route's `initialize` today. Add one in `apps/web/test/`, or test the parsing as a function beside `packages/core/test/mcp-principal.test.ts`: an `initialize` with `clientInfo` stores both values. One without stores null. One with a 10,000-character name stores the cut value |
| Changeset | Patch, `@openokr/web` |

## 4. Decisions for Akmal

Answered by Akmal on 23 December 2026. A condition is written into its row in section 3.

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| D1 | CLAUDE.md says every write commits its audit row. The four sweeps and the agent runs apply that to runs that changed nothing, which is most of what the audit trail now holds. The pipeline already allows a no-op to omit both rows, and `docs/design/demo-persona-roles.md` already decided so once | May an operation that changed nothing record nothing? | a) Yes, as a stated rule in `operation-pipeline.md`. b) Yes for sweeps, no for agent runs. c) No, keep recording | **a)**. An audit trail that is 99% "nothing happened" is harder to read, not safer, and it can never be pruned | Q1, Q4 | **a)**, and the operation says so with a marker (Q1) |
| D2 | A suppressed nudge is recorded with its reason. The code records it again on every hourly run, and turns each held one into an inbox item | Record a suppression once in the deduplication window for each reason, and make one inbox item for each subject? | a) Yes. b) Keep every evaluation | **a)**. It is what "one nudge per subject per member per day" already says | Q3 | **a)** |
| D3 | Nudges can be addressed to an agent member or to a person with no account. Subscriptions already exclude both, by a written rule. Nudges have no written rule | Write the same rule for nudges: only a human or guest member with an account receives one? | a) Yes. b) Yes, but keep placeholders with an email address | **a)**. A placeholder has nobody to read it. Revisit when imported people are invited | Q7 | **a)** |
| D4 | In a workspace of one, escalation reaches step 4 and the only recipient is the person who is late. Each step is exempt from deduplication, so they are reminded again each time | Should a step count only when it reaches somebody new? | a) Yes. b) Leave | **a)**. METHOD.md's days and steps do not change, only who a step is recorded for | Q8 | **a)**, for the check-in ladder only, and the owner's steps 0 to 2 stay (Q8) |
| D5 | Somebody who signs up and never returns is mailed a summary every morning with no end. No written rule covers it. A new rule is a METHOD.md §11 threshold | Hold mail and chat for a member with no activity for some days? | a) After 14 days, hold every channel but the inbox, until they do anything. b) After 14 days go weekly, after 30 stop. c) Leave | **a)**, at 14 days. One rule, one number, and it ends by itself. The inbox item is still written | Q9 | **a)**, at 14 days or two check-in periods, whichever is longer. The weekly digest is not held (Q9) |
| D6 | Publishing a check-in leaves its reminders unread, and `acted_at` is never set. Separately, the inbox items Q3 stops creating are already there, hundreds for one person in places | Two questions. May publishing settle the reminders? And may a data change mark the existing duplicate unread items read, keeping the newest for each subject? | a) Yes to both. b) Yes to the first only. c) Neither | **a)**. The data change touches stored user data, so it needs this answer, a short design and the data-change runner | Q10, and a follow-up row to Q3 | **a)**, only when the publication answers the period, and with the week's message (Q10). The data change is Q12 of the 0.12.0 plan |
| D7 | An objective's first check-in is due from the day it is created, whatever the cycle's phase. METHOD.md puts check-ins in phase 6. A person who writes one objective during planning is chased for a check-in a week later, while the cycle is still in phase 1 | Should the first due date wait for the cycle to be published? | a) Decide in 0.12.0, with a METHOD.md change. b) Leave as it is | **a)**. It is a practice question and no row here depends on it | Nothing | **a)**, 18 December 2026. N10 of the 0.12.0 plan |

## 5. Suggested order

Superseded by [release-0.12.0.md](release-0.12.0.md) §7. Kept as written.

| Step | Rows | Note |
|---|---|---|
| 1 | Q2, Q5, Q6, Q11 | No decision needed. One at a time, each its own branch and commit |
| 2 | D1 to D7 | Akmal |
| 3 | Q1, then Q3 | Q3 is the larger. Q1 can go first |
| 4 | Q4 | After Q2 and Q3 are merged |
| 5 | Q7, Q8, Q10 | As their answers arrive |
| 6 | Q9 | Design, approval, then code. Moves to 0.12.0 if it would hold the patch |
| 7 | Section 6 checks, then the release | Akmal merges and tags |

## 6. Checks before the release

Carried into [release-0.12.0.md](release-0.12.0.md) §8. The upgrade notes are "0.11 to 0.12.0", not "0.11.0 to 0.11.1".

| Check | How |
|---|---|
| An idle workspace is quiet | Start a fresh instance, run `pnpm db:seed --quarter`, sign nobody in, leave the server and the scheduler running for two hours. Then, for the seeded workspace, count the audit rows of those two hours by action. Expect none from `notifications.drainBatches`, the three sweeps or a scheduled `agents.runChampion`, apart from runs that did something. Put the counts in the release pull request |
| The Champion still works | In the same instance let one check-in fall due. Expect one draft, one proposal, one reminder, one inbox item. Publish the check-in. Expect the reminder acted and the item read (Q10) |
| AI off | The same two checks with no provider configured. Expect the same reminders and no draft |
| F5, carried from 0.11.0 | Account mail and notification mail in a language other than English, one chat template, and the account export and workspace archive through the background worker. With the relay and the worker on. Record each result in `docs/report/` |
| Upgrade notes | `docs/runbooks/upgrade.md` gets "0.11.0 to 0.11.1": nothing to do, the rows already written stay, and what Q4 changes for an API client that reads `runId` |
| Full suites | CI |

## 7. Not in this patch

What this table sends to 0.12.0 is now in the same release as the rows above. See [release-0.12.0.md](release-0.12.0.md) §3e and §9.

| Item | Why, and where it is recorded |
|---|---|
| Deleting the no-op rows already written | Audit rows cannot be deleted, by design. Activity rows could be, but Q5 already hides them from the feed. Not worth a data change |
| Every inbox item a nudge creates carries the reason `check_in`, whatever its rule | `packages/core/src/nudges/deliver.ts` about line 378 and `held.ts` about line 85. A session reminder is filed as a check-in. Small, and it needs a look at what reads the reason. 0.12.0 |
| "No address" recorded as a send | A new suppression reason is a migration. See Q7 |
| AI replies in English when another language was asked for, and B4 | 0.12.0. Both change the built-in prompts (B-Q3, B-Q5 in the 0.11.0 plan) |
| Removing sample data | Already held for 0.12.0 in the 0.11.0 plan. The reading adds evidence: a person who loaded the sample company began erasing its people one at a time and then closed the workspace. It should be early in 0.12.0 |
| What a new workspace owner meets after the setup wizard | The largest thing the reading showed, and not a patch. It needs a product brief from the release owner before it has rows |
| Dropping `kpi_shares` and `cycle_calibrations` (K13) | 0.12.0, as planned |
| okri.io import (O2 to O4), the Malay wording (F9) | Wait on people outside this plan |
