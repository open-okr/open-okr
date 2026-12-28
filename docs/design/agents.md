# Agent design

Part two of the Phase 4 design gate. Authority: AI-NATIVE-PLAN.md SS6,
METHOD.md SS7.3, SS11. Implemented at P4-T04 (nudge engine), P4-T05
(Champion), P4-T06 (Coach).

## 0. What already exists

| Component | Package | Ships at | What it holds |
|---|---|---|---|
| `agents` table | `packages/db` | P2-T17 | Agent rows: kind, persona, instructions, schedule, autonomy, scope |
| `agent_runs` table | `packages/db` | P2-T17 | Run state machine: planning, running, completed, failed, cancelled |
| `proposed_changes` table | `packages/db` | P2-T17 | Proposal envelopes for review inbox |
| `run-executor.ts` | `packages/agents` | P2-T17 | Run lifecycle, task list, tool loop, cost metering |
| `escalation.ts` | `packages/method` | P3-T06 | Check-in escalation ladder as pure function |
| `cadence/engine.ts` | `packages/core` | P3-T06 | Staleness sweep, next-check-in computation |
| `cadence/service.ts` | `packages/core` | P3-T06 | Cadence reads and writes |

P4-T04 through P4-T06 build on these. This document specifies what they add.

## 1. The OKR Coach

Identity: a seeded agent member with `kind = 'coach'`. One per workspace,
created at provisioning.

### 1.1 Schedule and triggers

| Timing | What it does | Deterministic (AI off)? |
|---|---|---|
| On every goal/KR write | Evaluate the SS4 quality catalogue, store strength score and flags | Yes |
| On every alignment change | Recompute the SS5.2 structural findings | Yes |
| On phase transition | Check phase completion, list blocking items | Yes |
| On publish attempt | Evaluate the six gates, refuse with specifics | Yes |
| Nightly | Semantic sweep: duplicates, conflicts, divergence, drift | Structural only; semantic needs AI |
| On demand | Review a goal, space or whole tree | Yes for structural; AI adds rewrite suggestions |

### 1.2 Deterministic-with-AI-off matrix

| Behaviour | AI on | AI off |
|---|---|---|
| Quality check evaluation (SS4) | Yes + suggested rewrite | Yes, no rewrite |
| Strength score computation | Yes | Yes |
| Structural alignment findings | Yes | Yes |
| Semantic alignment findings (SS5.3) | Yes | No |
| Gate enforcement | Yes | Yes |
| Divergence detection (health vs data) | Yes | Yes |
| Trend-off-track detection | Yes | Yes |
| Rewrite assist | Yes | Explained, not hidden (P4-T06c) |
| Phase-moment messages (SS10 items 8, 14) | Yes (natural language) | Yes (rule citation only) |

### 1.3 Scope and access

Least privilege. The Coach member group gets explicit bindings on:
- Named spaces (read + quality flags write)
- Goals within those spaces
- KPI trees within those spaces

Never a workspace-wide grant. Cannot reach a space it is not bound to.
A finding on a goal outside scope is not generated, not hidden.

### 1.4 Write policy

Default: `propose`. Every quality finding, relink suggestion, and rewrite
is a proposal envelope in `proposed_changes`. A human applies or dismisses.
Applying commits through the normal Operation pipeline with audit.

`scoped_direct`: opt-in per agent. Writes quality flags directly.
Still fully audited. Structural findings are still proposals.

**A human-invoked assist is not an agent proposal (P4-T06c).** The rewrite
assist is a read the champion asks for, in their own session, and applying it
writes as them. There is no agent initiative to hold back and no run to bind it
to, so a `proposed_changes` row would record the champion proposing a change to
themselves. Propose-by-default governs what an agent writes unasked. The
protections that matter here are the ones a preview gives: nothing is stored
until the champion presses the button, and the button carries their identity
into the audit row.

**Hidden was the wrong word for AI off, and P4-T06c's test plan is why.** The
matrix above said the assist is hidden with no provider. A control that vanishes
leaves a writer unable to tell whether the product has one, and unable to tell
whether the rules still apply. Both surfaces now say the rules are checked
either way and only the suggested wording needs a provider.

### 1.5 Findings table

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `workspace_id` | uuid | RLS |
| `source` | `'engine'` or `'coach'` | Engine = structural, Coach = semantic |
| `kind` | string | `structure`, `relink`, `dependency`, `conflict`, `gap`, `divergence` |
| `severity` | `'high'`, `'medium'`, `'low'` | |
| `subject_goal_id` | uuid, nullable | Null for anchor findings (AL-4) |
| `target_goal_id` | uuid, nullable | The other goal in a conflict pair |
| `reason` | text | Specific, not generic |
| `rule_key` | string, nullable | Resolves to a check or trigger in the method package |
| `state` | `'open'`, `'applied'`, `'dismissed'` | Dismissing on one side dismisses everywhere |
| `decided_by_id` | uuid, nullable | |
| `oneClickApplicable` | boolean, **derived, not a column** | True for an open `relink` naming both goals, the one fix that is mechanical. Not stored: `alignment.read` returns it and `alignment.applyFinding` acts on it, both from one function over the columns above. A dependency needs a provider and a direction, so it is not one click. See [alignment-engine.md §9](alignment-engine.md#9-one-click-applicability-plan-070-a6) |

The `alignment_findings` table from P3-T09 is this table. P4-T06 adds the
`source = 'coach'` rows. Engine findings are recomputed structurally; coach
findings survive until dismissed or the condition clears.

## 2. The OKR Champion

Identity: a seeded agent member with `kind = 'champion'`. One per workspace,
created at provisioning.

### 2.1 Schedule

| Frequency | What it does |
|---|---|
| Hourly | Drain the nudge queue: what is due now, per member, per channel |
| Daily (member's timezone) | Morning summary, staleness sweep, blocker aging, KPI corridor checks |
| Weekly | Open and close the session, assemble the digest, update the streak |
| Per cycle | Planning countdown, quarterly review preparation pack |

### 2.2 Deterministic-with-AI-off matrix

| Behaviour | AI on | AI off |
|---|---|---|
| Check-in chase (nudges, escalation) | Yes | Yes |
| Acknowledgement chase | Yes | Yes |
| Blocker clock | Yes | Yes |
| Session open/close, streak | Yes | Yes |
| Digest assembly | Yes (natural language summary) | Yes (template-based) |
| KPI corridor check | Yes | Yes |
| Recovery OKR drafting | Yes (refined language) | Yes (template from SS6.5) |
| Planning countdown | Yes | Yes |
| Quarterly review preparation pack | Yes (narrative) | Yes (data only) |
| Morning summary | Yes (natural language) | Yes (bullet list) |

### 2.3 Scope and access

Same least-privilege model as the Coach. Bindings on:
- Named spaces (nudge targets within)
- Goals within those spaces (check-in and blocker reads)
- KPI trees within those spaces (corridor reads)

**As implemented at P4-T05a:** one binding per space, at `view`, added by
`createSpaceInTx` as each space is created. Goals and KPI trees are reached
through the space's own access context rather than bound one by one, which is
how every other principal reaches them; a per-goal binding would be a second
access model beside the one `can()` already resolves. The exception is an item
that belongs to no space, such as a company goal, which is bound by name as it
is created (`packages/core/src/agents/bindings.ts`). `view` rather than `edit`
because everything the agent changes goes through a proposal, and a proposal
needs no write grant. There is no binding on the workspace context, and a test
reads `access_bindings` back to assert the absence.

### 2.4 Write policy

Default: `propose` for recovery OKRs, check-in drafts, and any data write.
Nudges and digests are notifications, not proposals (they do not write domain
data). Since plan 0.7.0 A13 that includes opening and skipping a weekly
session: §13.

## 3. The trigger catalogue

Every proactive message. Each row writes a nudge record. Rule keys ship as data
in `packages/method`; a message citing a key the package does not define fails
the build.

### 3.1 Rhythm triggers (owned by the Champion)

| Rule key | Fires | Default recipient | Escalation? | Deterministic? |
|---|---|---|---|---|
| `checkin.due_soon` | 1 day before anchor | Champion | No | Yes |
| `checkin.due` | On anchor day | Champion | No | Yes |
| `checkin.week` | On anchor day, two or more goals due, in place of their `checkin.due` | Champion | No | Yes |
| `checkin.overdue` | Daily past due, escalating | Champion, then ladder | Yes | Yes |
| `checkin.stale` | Grace exceeded | Champion + reviewer | No | Yes |
| `checkin.peer` | Grace exceeded, where the peer step is on | One peer from the goal's space | No | Yes |
| `ack.owed` | 1 day after publication | Reviewer | No | Yes |
| `ack.overdue` | 3 days after publication | Reviewer, then ladder | Yes | Yes |
| `blocker.warning` | 1 day before the check-in the next action is due by | Blocker owner | No | Yes |
| `blocker.overdue` | That check-in passes with the action open | Coordinator | Yes | Yes |
| `blocker.escalated` | The check-in after it passes too, where the sponsor is in the ladders | Sponsor | Yes | Yes |
| `confidence.critical` | A KR's confidence falls into the low band; at <= 0.3, the sponsor too where critical escalation is on (P9-T19a-c-a) | Coordinator, same day; sponsor where critical escalation is on | Yes | Yes |
| `commitment.due` | End of commitment week | Owner | No | Yes |
| `session.due_soon` | 1 day before weekly session | Coordinator + space | No | Yes |
| `session.open` | Scheduled start | Space | No | Yes |
| `session.missed` | 1 day after missed session | Coordinator, then sponsor | Yes | Yes |
| `session.left_open` | A weekly session still running past its §11 length, for one day (plan 0.7.0 A13) | Facilitator | No | Yes |
| `streak.at_risk` | Week would break streak | Coordinator | No | Yes |
| `digest.weekly` | After session closes | Space + leadership | No | Yes |
| `digest.daily` | Member's local morning | Opted-in members | No | Yes |
| `kpi.watch` | KPI enters watch corridor | KPI owner | No | Yes |
| `kpi.unhealthy` | KPI enters unhealthy corridor | KPI owner + sponsor | No | Yes |
| `kpi.recovery_proposed` | Unhealthy for two consecutive periods (§11 `kpi.recoveryProposalDelayPeriods`) | KPI owner, carrying a drafted recovery OKR | No, the draft is `draftRecovery` in `packages/method` | Yes |
| `kpi.recovered` | Real achievement re-enters the healthy corridor | KPI owner, proposing to close the recovery OKR | No | Yes |
| `cycle.planning_opens` | 6w (annual) or 4w (quarterly) before start | Sponsor + facilitator | No | Yes |
| `cycle.phase_blocked` | Phase conditions unmet as window closes | Facilitator | No | Yes |
| `cycle.deadline` | 14, 7, 1 days before publication deadline | Sponsor + facilitator | No | Yes |
| `cycle.starts` | Day one | Everyone | No | Yes |
| `cycle.review_due` | 2 weeks before cycle ends | Facilitator | No | Yes |
| `cycle.closing` | Cycle ends unscored | Facilitator + sponsor | No | Yes |
| `channel.reconnect_needed` | A send to the member’s primary channel fails | The member | No | Yes | Added at P5-T01b-b, approved 27 August 2026. Operational rather than a practice rule: it is a trigger key because every proactive message is a nudge row and every nudge row cites a key the package defines |

### 3.2 Quality triggers (owned by the Coach)

| Rule key | Fires | Default recipient | Escalation? | Deterministic? |
|---|---|---|---|---|
| `quality.draft_failing` | Live as draft is written | Author, inline | No | Yes |
| `quality.gate_blocked` | On publish attempt | Facilitator | No | Yes |
| `quality.no_not_doing` | Phase 3 exit without not-doing list | Sponsor + facilitator | No | Yes |
| `quality.too_many_objectives` | Level exceeds cap | Facilitator | No | Yes |
| `quality.all_lagging` | All KRs lagging | Champion | No | Yes |
| `quality.no_baseline` | KR lacks baseline at Phase 4 exit | Champion | No | Yes |
| `quality.committed_floor` | Committed KR confidence < 0.7 at draft or check-in (P9-T11b-c) | Champion | No | Yes |
| `quality.sandbagging_draft` | Avg aspirational draft confidence > 0.9 | Champion + facilitator | No | Yes |
| `quality.sandbagging_close` | 3/4 or more of aspirational KRs at 1.0 at close | Sponsor | No | Yes |
| `quality.orphan_goal` | Goal below company has no parent | Champion | No | Yes |
| `quality.level_skip` | Alignment skips a level | Champion | No | Yes |
| `quality.silo` | Dept subtree has no horizontal dep | Department lead | No | Yes |
| `quality.conflict` | Two goals double-count or oppose each other, from the nightly semantic sweep | Both champions, with the reason | No | **No.** The only trigger in this table that needs the provider: it is a judgement about meaning, so with AI off it does not fire and nothing is claimed |
| `quality.dependency_unowned` | Dep unconfirmed, no risk owner | Champion | No | Yes |
| `quality.no_cuts` | Capacity checked, nothing cut | Facilitator | No | Yes |
| `quality.divergence` | Health disagrees with data | Champion + reviewer | No | Yes |
| `quality.trending_off` | Forecast misses target | Champion | No | Yes |
| `quality.process_health_low` | Process-health statement scores low | Sponsor | No | Yes |
| `quality.review_requested` | A member mentions the Coach in a comment on a goal (plan 0.7.0 A8, §14) | The member who asked, with the review in the goal's thread | No | Yes |

### 3.3 Blocked triggers (awaiting P3 tasks)

All three blocks have since cleared: `kpi.recovery_proposed` and `kpi.recovered`
fire from `packages/core/src/nudges/sweep.ts`, the semantic sweep writes
`quality.conflict` findings, and the demo workspace exists.

> **BLOCKED: awaits P3-T14**
>
> | Rule key | Fires | Recipient |
> |---|---|---|
> | `kpi.recovery_proposed` | Unhealthy for 2 periods | KPI owner, with drafted recovery OKR |
> | `kpi.recovered` | Achievement re-enters healthy corridor | KPI owner, proposing close |

> **BLOCKED: awaits P3-T16**
>
> | Rule key | Fires | Recipient |
> |---|---|---|
> | `quality.conflict` | Two goals double-count (semantic sweep) | Both champions, as comment thread |

> **BLOCKED: awaits P3-T17**
>
> The acceptance criteria for P4-T05 and P4-T06 run agents against the demo
> workspace. The demo workspace (P3-T17) does not exist yet.

## 4. The escalation ladders

Three ladders. All configurable via SS11 parameters (already in `thresholds.ts`).

### 4.1 Check-in ladder

Already implemented in `packages/method/src/escalation.ts`.

| Step | After | Goes to | SS11 parameter |
|---|---|---|---|
| 0 | Due-soon lead (1 day before) | Champion | `cadence.dueSoonLeadDays` |
| 1 | Due date | Champion | Implicit |
| 2 | 1 day overdue | Champion (repeat) | `cadence.checkInLadderDays.championRepeat` |
| 3 | Grace exceeded (3 days) | Champion + reviewer | `cadence.stalenessGraceDays` |
| 4 | 7 days | Champion + reviewer + coordinator | `cadence.checkInLadderDays.coordinator` |
| 5 | 14 days, only where the sponsor is in the ladders (P9-T19a-c-a) | All four roles | `cadence.checkInLadderDays.sponsor`, and §12's "Sponsor in escalation ladders" |

Targets accumulate. The champion is never dropped. The reviewer is reached
only where the goal has one. Without the sponsor in its ladders, a workspace's
ladder stops at the coordinator at step 4.

### 4.2 Acknowledgement ladder

| Step | After | Goes to | SS11 parameter |
|---|---|---|---|
| 1 | 1 day after publication | Reviewer | `cadence.acknowledgementLadderDays.nudge` |
| 2 | 3 days after publication | Reviewer + coordinator | `cadence.acknowledgementLadderDays.escalate` |

### 4.3 Blocker ladder

Against the check-in the next action is due by (METHOD.md §7.3), since
P9-T19a-a. It was hours on a 24-hour clock.

| Step | After | Goes to | SS11 parameter or setting |
|---|---|---|---|
| 1 | 1 day before that check-in | Blocker owner | `cadence.blockerLadderDays.reminder` |
| 2 | That check-in passes with the action open | Coordinator | The check-in itself |
| 3 | The check-in after it passes too | Sponsor | Only where §12's "Sponsor in escalation ladders" is on |

## 5. Deduplication rules

From SS11 `cadence.nudgeDeduplicationHours` (24h) and the trigger catalogue.

| Rule | Detail |
|---|---|
| Window | 1 nudge per subject per member per day (24h) |
| Exception | An escalation step increase bypasses deduplication |
| Volume ceiling | SS11 `cadence.nudgeCeilingPerWeek` (5 per member per week since P9-T19a-c-b; it was 10). Anything past it waits for the member's next daily digest, `digest.daily`, which is neither held by the ceiling nor counted against it |
| Enforcement | The nudge engine checks before inserting. A suppressed nudge writes a suppression record with the reason, once in the window for the same rule, subject, recipient and reason unless the escalation step rises. A held nudge makes no inbox item while an unread item for that subject and recipient exists. Publishing the check-in a period owed settles its reminders (cadence-engine.md §4), and one still waiting is not sent |

## 6. Quiet hours

| Rule | Detail |
|---|---|
| Timezone | Member's own timezone |
| Window | Configurable per member (default: no quiet hours) |
| During quiet hours | Nudges queue to the next open window |
| Exception | Urgent escalations (an escalating trigger that has widened past the owner) deliver during quiet hours |
| Workspace quiet mode | Silences everything except escalations |
| Snooze | Per-nudge snooze silences the nudge. Never silences the review-inbox obligation |

## 7. The nudge record

Every proactive message is a recorded row, per CLAUDE.md hard rule.

**Corrected on 2026-08-18.** This table originally listed a shorter row with
the recipient as `member_id`, no `kind`, no `agent_id`, no `scheduled_for`, no
`acted_at`, and suppression split across a boolean and a reason.
TECHNICAL-PLAN.md §4 already specified the table and it outranks a design
document, so the columns below are its. Whoever reads only this section now
reads what actually shipped.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `workspace_id` | uuid | RLS |
| `kind` | string | `rhythm` or `quality`: which agent's remit, as §6.4's two tables split them. The volume dashboard reads by it, because "the Champion is noisy" is a different finding from "the Coach is" |
| `subject_type` | string | `goal`, `check_in`, `blocker`, `kpi`, `session`, `cycle`, `member` |
| `subject_id` | uuid | |
| `recipient_member_id` | uuid | The recipient |
| `agent_id` | uuid, nullable | Null when the product produced it rather than a seeded agent. The due engine runs before either agent exists, and a fabricated id would misattribute it forever |
| `rule_key` | string | Resolves to the §6.4 trigger catalogue. Text rather than an enum: the catalogue is data in `packages/method` and the conformance suite keeps the two in step |
| `channel` | string | `in_app`, `email`, `slack`, `teams`, etc. |
| `scheduled_for` | timestamp | When it should go out |
| `sent_at` | timestamp, nullable | When it did. Two columns because quiet hours and batching move delivery without changing the decision, and one timestamp could not tell "held until morning" from "never sent" |
| `acted_at` | timestamp, nullable | When the recipient did the thing it asked for. This is what makes a nudge measurable rather than merely countable |
| `escalation_step` | smallint | 0 for non-escalating, 1+ for ladder |
| `suppressed_reason` | string, nullable | `dedup`, `quiet_hours`, `snooze`, `disabled`, `ceiling`, `holiday`, `leave`, `dormant`. Null when it was sent. Each is a decision the product made rather than an accident, which is why they are recorded |
| `fallback_reason` | text, nullable | Why it went to a channel other than the one it was routed to (migration 0102) |
| `snoozed_until` | timestamp, nullable | |
| `proposal_id` | uuid, nullable | The proposal this nudge carries (migration 0040) |
| `created_at` | timestamp | |

A suppressed nudge is never also sent, enforced as a check constraint: both
halves of the record are meaningless without the other.

## 8. Prompt design per cycle phase

Each agent carries staged instructions that vary by the cycle's current phase.
The instructions are versioned like prompts (AI-NATIVE-PLAN.md SS6.5).

| Phase | Coach emphasis | Champion emphasis |
|---|---|---|
| 0 Annual strategy | Warn if annual set > 5 objectives | Countdown to planning open |
| 1 Prepare | Input pack completeness, lead time | Planning countdown, facilitator readiness |
| 2 Diagnose | Prior cycle scoring factual, not appraisal | Score collection, KPI baselines |
| 3 Set direction | Not-doing list, trade-offs | Deadline countdown |
| 4 Draft OKRs | Quality checks live, rewrite assists | Draft progress, baseline gaps |
| 5 Align and commit | Dependencies, capacity, silo detection | Publication deadline, cuts |
| 6 Run the cadence | Divergence, trend forecast | Check-in chase, blocker clock, digest |
| 7 Review and learn | Diagnostic, sandbagging at close | Review preparation, minutes |

## 9. Acceptance criteria

Given a champion who misses their check-in, when the engine runs over the
following fortnight, then they are nudged on the due day and once daily after,
the reviewer is brought in at the grace boundary, the coordinator at seven
days, and the sponsor at fourteen only where the workspace puts the sponsor
in its ladders, each step recorded and visible to the champion.

Given a burst of triggers on one subject, when the nudge engine runs, then
only one nudge is produced per member per day, and one suppression record in
the window names the deduplication rule.

Given a workspace with AI off, when every trigger in the catalogue fires, then
every deterministic trigger still fires and no AI-dependent trigger is
delivered.

Given two goals in different spaces that double-count the same metric, when
the nightly sweep runs, then a conflict finding appears for both champions
with a specific reason, and dismissing it on one side dismisses it everywhere.

Given a simulated month against the demo workspace, when the nudge engine runs
daily, then the total nudge count per member stays under the SS11 volume ceiling.

## 10. What P4-T05b built, and where it departs from §2.1

Written when the daily, weekly and per-cycle runs landed. §2.1's table stands;
this records what was behind each row then so nobody reads the table as a claim
about what runs. Every "Not built" entry below has since landed:
`packages/core/src/nudges/rhythm-triggers.ts` sends `digest.weekly`,
`streak.at_risk` and `cycle.phase_blocked`, and the run stamps a blocker's
`escalated_to_id` and `escalated_at` (completeness review H-10).

| §2.1 row | Built | Not built, and why |
|---|---|---|
| Hourly: the nudge queue | P4-T05a, whole | |
| Daily: morning summary | Yes, at the member's own local hour | |
| Daily: staleness sweep | Yes, calling P3-T06's `sweepStaleness` on the run's transaction | |
| Daily: blocker aging | Yes, over P4-T07c's `blockers` table | Nothing stamps `escalated_at`: a nudge reader writing it would record an escalation as though somebody had acted |
| Daily: KPI corridor checks | Yes, all four §6.4 triggers | |
| Weekly: open and close the session | The three lifecycle messages | The digest and the streak are P4-T08's, which is the task that builds a digest table and a streak engine |
| Per cycle: planning countdown | Yes, five rules | `cycle.phase_blocked` needs gate state rather than a date, and belongs to the Coach at P4-T06a |
| Per cycle: review preparation pack | The `cycle.review_due` message | The pack itself is P4-T11's content. This says it is time; it assembles nothing |

**Three decisions worth carrying forward.**

**The morning summary's preference is `notification_settings`.**
`daily_summary` and `daily_summary_time` have been there since P2-T06,
defaulting to on at 08:00 in the member's own timezone, which is what
TECHNICAL-PLAN §4.14 specifies. §6.4's "opted-in members" therefore reads as
opt-out. The row is created lazily, so the reader left joins and falls back to
the table's own defaults.

**`session.missed` is one day wide.** §6.4 says "1 day after missed session" and
§11 has no parameter for it. The condition is the plain fact that the scheduled
day passed with the session never opened, and the window closes at forty-eight
hours. A permanent `missed` state would nudge about a session from March every
day until somebody deleted the row.

**Urgency is read from the trigger catalogue, never chosen per call site.**
`urgent` bypasses quiet mode, the member's quiet hours *and* the weekly ceiling,
so a message that repeats daily and is also urgent is unbounded noise. Only a
trigger the catalogue marks as escalating earns the bypass, and never on the
owner's own copy of it. `kpi.unhealthy` and `cycle.closing` both repeat for as
long as their condition holds and are both non-urgent for that reason.

### 10.1 Acceptance criteria

Given a goal three days past its staleness grace, when the daily run executes,
then that goal reads `outdated`, a second run changes nothing, and no check-in
nudge is produced by that run.

Given a blocker whose check-in has passed with the action open, when the daily
run executes, then `blocker.overdue` reaches its named owner and at least one
member other than the owner, at escalation step 2.

Given a blocker that has been resolved, when the daily run executes at any point
on its clock, then no blocker nudge is produced.

Given a member whose local time is their configured summary hour, when the daily
run executes, then they receive one `digest.daily` nudge whose subject is
themselves; at any other local hour they receive none.

Given a weekly session nobody opened, when the weekly run executes on the
following day, then its facilitator is told once; two days later, nothing.

Given a publication deadline fourteen days away, when the per-cycle run
executes, then the sponsor and the facilitator are each told once, and on the
following day neither is told again.

Given a cycle past its end date with status `active`, when the per-cycle run
executes, then the close is chased; once the cycle reads `closed`, it is not.

## 11. What P4-T05c-a built: the proposal path

**A proposal is a deferred action call and nothing more.** `proposed_changes`
stores an action registry key and its payload, and `proposals.bulkApply` calls
that action verbatim with the deciding member as the actor. That is what keeps
"propose by default" honest: there is no second write path an agent could take,
only an action a human runs later under their own name. §2.3's least-privilege
model needs no exception for it, because the agent never writes.

| Piece | Where | Why it is shaped that way |
|---|---|---|
| `startDraftInTx` | `packages/core/src/check-ins/service.ts` | One draft per author per goal, extracted from `goals.startCheckIn` once a second caller needed it |
| `goals.publishDraftedCheckIn` | the action registry | `goals.publishCheckIn` takes a draft id and the Champion holds `view`, so it cannot open one. A proposal holds one action, so opening the draft and publishing it has to be a single Operation, run as the applying member |
| `proposed_changes.ai_generated` | migration 0040 | `run_id` says a proposal came from an agent; this says whether a model wrote its content |
| `nudges.proposal_id` | migration 0040 | Without it, a nudge and its proposal are two rows a reader correlates by hope |
| The recovery proposal | `packages/core/src/nudges/sweep.ts` | Raised on `kpi.recovery_proposed`, deterministic, from §6.5's template |

**The Champion drafts a check-in once for each due date.** Before it calls the model it looks for a `goals.publishDraftedCheckIn` proposal for the objective made since its current `next_check_in_at`, in any state: a pending one is reused and a dismissed one means no new draft until the next due date.

**The recovery proposal's payload carries ids, not drafted text.**
`kpis.launchRecovery` already calls §6.5's drafter, so the objective and its key
results are produced when a human applies it, from the KPI tree as it stands
then. A payload carrying drafted titles would go stale the moment somebody added
a driver under the KPI.

**One pending proposal per subject per action.** A run happens every hour and
the condition that raised it holds until somebody acts, so an unguarded insert
would grow the review queue by one row an hour. Today's nudge links to the
proposal already waiting rather than skipping, so it still points at something
the recipient can act on. Only `pending` blocks a new one: a dismissal was a
decision about that proposal, and a KPI still unhealthy a week later is entitled
to be offered again.

**A suppressed nudge still gets its proposal.** The suppression decided that the
*message* was noise, not that the change was unwanted. It is the same rule as
"a snooze never hides a review-inbox obligation", seen from the other side.

**The run row is written before the work.** A proposal's `run_id` is not null, so
a run inserting its own row last could not attach one. A scheduled run that then
wrote nothing and spent nothing deletes its row in the same transaction, and
records no activity, audit or outbox row. It answers `runId: null`. A run a
person started keeps its row, and so does a cost cap halt. The whole run is one
transaction, so a run that fails leaves no row.

`nudges.run`, the hourly queue an administrator can call by hand, passes no run
id and therefore proposes nothing. It is not an agent run and does not invent one
to look as though it proposed something.

### 11.1 Acceptance criteria

Given a KPI unhealthy for the §11 delay and no AI provider, when the daily run
executes, then exactly one pending proposal exists, marked not AI-generated, and
the KPI's own state and recovery link are unchanged.

Given the same KPI after one unhealthy period only, when the daily run executes,
then no proposal exists.

Given a pending recovery proposal, when the daily run executes again, then there
is still exactly one.

Given a pending recovery proposal, when a member applies it, then the recovery
objective is created, the KPI reads `recovering`, the audit row names
`kpis.launchRecovery`, and the proposal records that member as its decider.

Given a pending recovery proposal, when a member dismisses it, then the KPI is
unchanged and the proposal reads `dismissed`.

Given a nudge carrying a proposal, when its recipient reads their nudge list,
then the proposal's id, action and AI-generated flag are returned with it, and
every nudge carrying none returns null.

Given a suspended member, when they call `goals.publishDraftedCheckIn`, then it
is refused with the same message `goals.startCheckIn` refuses them with, and no
check-in row exists.

### 11.2 Deciding a proposal from the review inbox (completeness review M-08)

`proposals.bulkApply` needs `full` on the workspace, and the inbox row linked to
`/admin/agents`, which refuses anybody below `full`. So a champion who was not
an administrator was told they owed a decision on their own drafted check-in and
could not make it. A KPI owner fared worse: a KPI has no access context, so the
recovery proposal nudged to them was listed for nobody.

The row is now decided where it is listed, through two member actions.
`mayDecideProposal` in `packages/core/src/review/proposals.ts` is the one rule
the inbox lists by and both actions check, so the two cannot disagree.

| Proposal | Who decides it |
|---|---|
| Carried by a nudge (`nudges.proposal_id`) | That nudge's recipient, who still needs `edit` on a subject the access model resolves |
| Carried by no nudge, subject resolvable | Any member with `edit` on the subject |
| Carried by no nudge, no subject or one with no context | Workspace administrators (`full`) |

| Action | What it does |
|---|---|
| `proposals.apply` | Runs the proposed action as the member through `callAction`, so its own level and checks decide, then records the decision. Refused for an agent actor, and for a proposal whose action is itself a `proposals.*` decision |
| `proposals.dismiss` | Records the dismissal. Refused for an agent actor |

A proposal the member may not decide, or a copilot proposal, is not-found. The
administrator's bulk queue on `/admin/agents` is unchanged.

Given a drafted check-in nudged to a champion who administers nothing, when
they open the review inbox, then the row names the goal, shows what would be
published, links to `/review#proposal-<id>`, and applying it publishes a
check-in in their name.

Given the same proposal, when the goal's reviewer or an administrator opens the
inbox or calls `proposals.apply`, then it is not listed and the call is
not-found.

Given a recovery proposal nudged to a KPI's owner, when the owner applies it
from the inbox, then the recovery objective is launched and they are its
decider.

Given any pending proposal, when an agent actor calls `proposals.apply` or
`proposals.dismiss`, then it is refused and the proposal stays pending.

## 12. What P4-T06a built: the Coach, and two deviations from §1

The Coach is seeded at provisioning beside the Champion, `kind = 'coach'`,
schedule `continuous`, autonomy `propose`, bound to spaces at `view` and to
nothing workspace-wide. Data change `0007_seed_coach_agent` gives every
workspace made before this the same agent, separately from 0006 because a data
change that has already run is never edited.

**Deviation from §1.3: the binding is `view`, not "read + quality flags
write".** The Coach writes nothing. Its autonomy is `propose`, and P4-T02a
already recomputes the flags inside the transaction of whoever edited the goal,
so a write grant would be a standing permission with no caller, which is the
shape a privilege escalation hides in. A workspace opting into `scoped_direct`
raises it deliberately, in one place. §1.3 above is corrected by this paragraph.

**Deviation from §1.1: `continuous` describes the evaluation, not the
messages.** The evaluation genuinely is continuous and has been since P4-T02a.
What P4-T06a adds is `agents.runCoach`, one run that turns the standing verdicts
into nudges, under its own trigger `schedule.quality`. A message emitted inside
every goal write would nudge a champion on each keystroke-sized save.

### 12.1 Which of §6.4's quality triggers fire, and which do not

| Trigger | Fires | Source |
|---|---|---|
| `quality.all_lagging` | Yes | KR-4, condition "All lagging" |
| `quality.no_baseline` | Yes | KR-3, condition "Baseline missing" |
| `quality.orphan_goal` | Yes | `alignment_findings` AL-1 |
| `quality.level_skip` | Yes | `alignment_findings` AL-3 |
| `quality.silo` | Yes, to the space manager | `alignment_findings` AL-6 |
| `quality.dependency_unowned` | Yes | §5.4 register: unconfirmed and no risk owner |
| `quality.draft_failing` | No: it is inline as the author types, which P4-T02b built. §6.4's own recipient is "Author, inline" | |
| `quality.gate_blocked` | No: it is the publish attempt's own refusal, which P4-T03 built | |
| `quality.no_not_doing`, `quality.no_cuts` | Yes, since completeness review H-11, read from the cycle workflow | `nudges/quality-triggers.ts` |
| `quality.too_many_objectives` | Yes, to the facilitator, since completeness review H-11 | `nudges/quality-triggers.ts` |
| `quality.sandbagging_draft`, `quality.sandbagging_close` | Yes, since completeness review H-11 | `nudges/quality-triggers.ts` |
| `quality.divergence`, `quality.trending_off` | Yes: divergence from its open findings, trending off from the stored forecast | `nudges/quality.ts`, `nudges/quality-triggers.ts` |
| `quality.process_health_low` | Yes, the night after the review closes, since completeness review H-11 | `nudges/quality-triggers.ts` |
| `quality.conflict` | Yes, since plan 0.7.0 A5: each open conflict finding tells both champions, each about their own goal, while both goals are open. Only from a run whose semantic review ran, so with AI off a finding kept from an earlier run says nothing | `alignment/semantic.ts`, `nudges/quality.ts` |

**The mapping is keyed on the condition, not on the check id.** KR-4 trips on
"All lagging" and on "All leading", and only the first is
`quality.all_lagging`. Choosing a trigger from a stored flag id would have told
a champion their key results are all lagging when they are all leading, which is
why `evaluateGoalInTx` was split out of `recomputeGoalQualityInTx`: the Coach
needs the verdict, which carries the matched condition, rather than the flag.

**Two finding rule keys map to nothing, deliberately.** `AL-4`, the missing
company anchor, is a property of the whole tree that no goal caused (decision
D-16 gave it a null subject), and `KR-1`, the key result count, is already the
Draft Coach's inline message. §6.4 names no trigger for either, and inventing
one would be adding a proactive message, which CLAUDE.md puts on the
ask-a-human list.

### 12.2 Acceptance criteria

Given a goal whose key results are all lagging, when the Coach runs, then its
champion receives one `quality.all_lagging` nudge of kind `quality` at
escalation step 0, and the goal's stored flags contain `KR-4`.

Given a goal whose key results are all leading, when the Coach runs, then no
`quality.all_lagging` nudge exists, though `KR-4` is still flagged.

Given a mixed set, when the Coach runs, then neither fires.

Given a closed goal, when the Coach runs, then it is not coached.

Given a workspace with no goals, when the Coach runs, then it records nothing
and reports no rule keys.

Given a second run inside the deduplication window, when the Coach runs, then
nothing is delivered and the held nudges carry their reason.

Given the Coach turned off, when the run is called, then it is refused.

Given any Coach run with no provider configured, then its cost is zero and it
writes no proposal.

## 13. As built at 0.7.0 (A13): the Champion proposes opening and skipping sessions

`sessions.md` §2.1 says the Champion opens and closes the weekly session.
Akmal approved it on 9 November 2026 as proposals into the review queue, so the
Champion's autonomy stays `propose` and it moves no session itself. Its weekly
cadence already sends three lifecycle messages; two of them now carry the
change they ask for, and a fourth, `session.left_open`, approved the same night
as a new message, carries the close.

| Message | Window | Proposal | Payload |
|---|---|---|---|
| `session.open` | Scheduled start to a day after it, session still `scheduled` | `sessions.open` | `{ id }` |
| `session.missed` | The day after that, still `scheduled` | `sessions.skip` | `{ id }` |
| `session.left_open` | `running` past §11's `sessions.weeklyMinutes` upper bound, for one day (`sessionLeftOpen`) | `sessions.close` | `{ id }` |
| `session.due_soon` | The day before | None: opening early is not what the room booked | |

| Piece | Where |
|---|---|
| Which message carries which proposal, weekly sessions only | `sessionProposalFor` in `packages/core/src/sessions/lifecycle-proposals.ts` |
| Attaching it to the message | `dueSessionNudges` in `nudges/rituals.ts`, recorded by the ordinary `recordNudgesInTx` with the run's id |
| Not asking again after a decision | `decidedSessionProposalsInTx`: one proposal per session per action, whatever became of it |
| Settling the other one | `settleSessionProposalsInTx`, called by `sessions.open` and `sessions.skip`; the one being applied is left to `proposals.apply` |
| The inbox row | `proposalHeadline`: "Open the session ..." and "Mark the session ... as skipped", with the session's title joined in `review.inbox` |

**No new message, rule key, threshold or setting.** The windows are
`sessionLifecycleStage`'s, unchanged since P4-T05b. The recipient is unchanged
too: the facilitator, or the space's coordinator where the session names none.
That recipient is who decides the proposal, because a session has no access
context of its own (§11.2's first row).

**Closing, added the same night.** Akmal approved `session.left_open` as a new
proactive message on 9 November 2026. It goes to the facilitator, so the close
proposal it carries is theirs to decide, and `sessions.close` settles a pending
one when the session is closed by hand, as open and skip do. `sessions.close`
is destructive (O6), so a token applying it needs the destructive scope once
`docs/design/token-scope-ceiling.md` is built; the review inbox is unaffected.

### 13.1 Acceptance criteria

The Given / When / Then list is `sessions.md` §2.1's. The tests are
`packages/core/test/champion-session-proposals.test.ts` and
`e2e/s02c-session-proposals.spec.ts`.

## 14. As built at 0.7.0 (A8): mention the Coach on a goal and it replies

AI-NATIVE-PLAN §6.5, "Conversation". Approved on 9 November 2026 as a new
proactive message, `quality.review_requested` (§3.2).

| Step | What happens | Where |
|---|---|---|
| 1 | A comment on a goal mentions the workspace's Coach. Its write transaction enqueues `agents.coach.mentioned` with the comment, the goal and the goal's space. An edit that newly mentions the Coach does the same | `coachMentionOutboxInTx`, called by `comments.create` and `comments.update` |
| 2 | The relay delivers the row and calls `agents.answerMention` as the Coach's agent member | `outbox/handlers.ts`, `agents/coach-mention-run.ts` |
| 3 | The action reads the goal through the Coach's bindings and evaluates METHOD.md §4.1 and §4.2 on it and its key results, under the practice and strictness in force | `actions/coach-mention.ts`, `evaluateGoalInTx` |
| 4 | It posts the reply as a comment on the goal, authored by the Coach, answering the comment that asked (`parent_id`) | `createComment` |
| 5 | It records one `quality.review_requested` nudge to the person who asked, through the same leave, suppression, recording and delivery every run uses | `recordAndDeliverInTx`, extracted from `runDueNudgesInTx` |

**The reply.** One line saying what it was checked against, then one bullet
per check that blocks, warns or is still to do, worst first: the check's key
and title, its status, the condition seen, METHOD.md §4's prompt for it, the
key results it names, and `Rule: KR-3`. A pass and a check the practice turned
to information are not raised. Every key goes through `describeRule` first, and
one the package does not define throws rather than being cited
(`agents/coach-review.ts`). Nothing needs attention, and it says so.

**Decisions to check.**

| Question | Decision | Why |
|---|---|---|
| What is reviewed | The §4.1 objective checks and §4.2 key result checks only | That is "the goal". Alignment checks are about other goals, and naming a parent or a sibling in a thread could tell its readers about a goal they cannot open |
| AI | None. The words are `packages/method`'s | Deterministic first. A phrasing pass would be a new drafter capability with its own prompt and evaluation (A9); the reply already speaks in the method's own words |
| A goal the Coach cannot see | Silence: no reply, no nudge, no activity, no audit row. The relay logs the skip with "There is no such goal." | The Coach is bound to spaces and to space-less goals by name. Even a reply saying only that it cannot see the goal would be the Coach writing on a goal outside its bindings. The refusal names nothing, and an administrator who wants it there binds it to the space |
| Least privilege | `load` reads the goal through `agentSeesGoal`, and the pipeline's floor is measured at `view` on the goal's space (or on the goal, for one in no space) against the Coach's own level | A goal's own access context carries its space's groups and not the agents', so the space is where the Coach's binding is |
| Who may call it | Only the Coach's agent member. Declared at `full`, not offered to agents | A person calling it is refused, so nobody answers for the Coach |
| The Coach off, or in sandbox | No reply, nothing written, a logged skip | Sandbox commits nothing at all |
| Deduplication | The reply is posted every time somebody asks; the nudge, which is the ping, is held as `dedup` when the asker already heard about this goal today, and quiet hours, the ceiling, snooze and leave hold as for every other message | Somebody who asked in a thread is answered in it. The suppression rules decide whether they are also told on their channel. Holding the reply itself would leave a person who asked twice, or whom the Champion reminded about a check-in that morning, with no answer |
| Twice for one comment | Refused as "already answered", logged as a skip | The relay delivers at least once |
| Which threads | A goal's only. A mention on a key result, a check-in or a task is an ordinary mention | §6.5 names the goal |
| The composer | `@` offers the Coach while it is on (`agents.mentionable`), and never the Champion | Nothing answers a mention of the Champion |

### 14.1 Acceptance criteria

Given a comment on a goal that mentions the Coach, when it is posted, then one
`agents.coach.mentioned` row is enqueued in the same transaction; a comment
without the mention, or on a key result, enqueues none.

Given that row, when the relay delivers it with no provider, then the Coach's
reply answers the comment in the goal's thread, is valid editor JSON, raises
the failing checks worst first, and each point cites a key `describeRule`
resolves.

Given the reply, then the asker has one `quality.review_requested` nudge of
kind `quality`, subject the goal, at escalation step 0, and the audit row names
the Coach's agent member.

Given a second mention the same day, then the Coach answers again and the
second nudge is held as `dedup`.

Given a goal the Coach is not bound to, or the Coach off or in sandbox, then
nothing is written and the skip is logged without naming the goal.

The tests are `packages/core/test/coach-mention.test.ts` and
`e2e/s14d-coach-mention.spec.ts`.

## 15. Holding mail and chat for a member who has stopped (0.12.0 Q9)

**Agung approved this design on 21 December 2026**, with every open question answered as recommended (Q9-Q1 a, Q9-Q2 a). **On 23 December 2026 Akmal answered D5 and approved the METHOD.md text in §15.3, with three changes to the design:**

| Changed | From | To | Why |
|---|---|---|---|
| Q9-1 | A read inbox item counts as activity | It does not | Q10 and Q12 of plan 0.12.0 set `read_at` for people who did nothing, which would have made somebody who left look active |
| Q9-2 | 14 days for everybody | 14 days or two check-in periods, whichever is longer | Two-weekly and monthly rhythms are valid (METHOD.md §7.1). At 14 days a person on time with a monthly check-in would have had the next reminder held |
| Q9-3 | Every mail is held | The weekly digest is not | It is sent only when somebody closed a weekly session, so an abandoned workspace never sends one, and it is where a sponsor sees stale goals (METHOD.md §11) |

**Agung approved the changed design on 23 December 2026.**

It adds a METHOD.md §11 threshold and a migration, so it is designed first. METHOD.md is not edited until the code lands, because `pnpm method:check` compares the two.

### 15.1 What is wrong today

| Fact | Where |
|---|---|
| Every active human member with the summary on gets `digest.daily` every morning, email by default | `dueDailyDigestNudges`, `packages/core/src/nudges/sweep.ts` |
| The digest lists every unread item with no age limit, so it is never empty for somebody who never reads | `packages/core/src/notifications/digest.ts` |
| No rule slows or stops messages to a member who no longer uses the product. METHOD.md §11, AI-NATIVE-PLAN §6.4 and the code hold none | Search of all three |
| A suppressed nudge writes no inbox row: `deliverDueNudges` reads only rows with `suppressed_reason is null` | `packages/core/src/nudges/deliver.ts` |

The last row matters for the design. "Every channel but the inbox" cannot be a plain suppression reason on every nudge, because a suppressed nudge never reaches the inbox either.

### 15.2 Decisions

| # | Decision | Why |
|---|---|---|
| Q9-1 | **Activity** is the newest of: an `activities` row with `actor_kind = 'human'` and `actor_member_id` = the member; a `last_used_at` on one of their own API tokens. The floor is the day they joined (`workspace_members.created_at`). **`notifications.read_at` is not read** | Both are inside the tenant, so nothing outside the workspace is read. A script using their token is use, even with no write. Marking an inbox item read still counts, because `notifications.markRead` writes an activity row for the person who did it. A `read_at` set by a published check-in or a data change writes none for them |
| Q9-2 | **Dormant** means no activity for the longer of two spans, in whole days of the workspace's time zone: 14 days, and two check-in periods of the slowest rhythm among the open objectives the member owns. A member who owns none has the 14 days. Both numbers are one parameter, `cadence.dormantAfter`, `{ days: 14, periods: 2 }`. `days: 0` turns the rule off | A person is not dormant while they are on time. Weekly is 14 days either way, two-weekly is 28, monthly is about 60. The objective's own frequency is read first, then the workspace's, as the cadence engine does |
| Q9-3 | **What is held: mail and every chat channel.** What is not: the inbox, and `digest.weekly`. For an ordinary nudge to a dormant member the inbox row is written as today and the channel step is skipped. For `digest.daily` the whole nudge is suppressed, because the digest is a summary of the inbox and has no inbox row of its own | The obligation stays visible, which §6 already requires of a snooze. The weekly digest stops by itself when the team stops |
| Q9-4 | **The new suppression reason is `dormant`.** It is written on a `digest.daily` row that was held. An ordinary nudge that went to the inbox only is recorded as sent with `channel = 'in_app'` and `fallback_reason` = "Held from mail and chat: no activity for N days" | The volume dashboard can count both. A held ordinary nudge is not counted as `unreachable`, so it never raises the reconnect notice |
| Q9-5 | **Order inside `suppressionFor`**: after `holiday` and `leave`, before `dedup`. `disabled` stays first | Leave and holiday are reasons the member chose or the space chose. Dormant is the product's inference and ranks after them |
| Q9-6 | **Escalations go on.** A ladder step that reaches another person (reviewer, coordinator, sponsor) is judged on that person's activity, not the owner's | Escalating past a silent owner is what the ladder is for |
| Q9-7 | **An urgent escalation to a dormant person is held from mail and chat too**, and reaches their inbox | An empty desk is the same whoever is escalating. The ladder's next step still goes on its own day |
| Q9-8 | **It lifts by itself.** The next sweep after any activity sends as normal. Nothing held is replayed: the inbox already holds the items, and the next digest lists every unread one | No backlog flood on return |
| Q9-9 | **No new screen in this change.** The member's notification settings page shows one line when they are held: "Mail and chat are paused because you have not used OpenOKR for N days. Anything you do here resumes them." The line goes through the message catalogue | The member can see why mail stopped. An administrator sees the reason in the nudge volume view, which already lists reasons |
| Q9-10 | **Agents and members with no person behind them** are already skipped by the digest (`kind = 'agent'`). Q7 covers the rest. This rule adds nothing for them | No overlap with Q7 |

### 15.3 METHOD.md text (approved by Akmal on 23 December 2026)

| Where | Approved text |
|---|---|
| §7.4, after the leave paragraph | "A member who has done nothing in the workspace for that long (§11) is treated as away without a delegate for mail and chat. Their inbox still fills, and the ladder still escalates past them. Anything they do ends it." |
| §11 registry row | `\| Dormant member hold \| 14 days without activity, or two check-in periods of the slowest rhythm among the objectives they own, where that is longer. Mail and chat wait until the member does anything; the inbox still fills. The weekly digest is not held \|` |
| `packages/method/src/thresholds.ts` | `cadence.dormantAfter`: group `cadence`, label "Dormant member hold", section `11`, default `{ days: 14, periods: 2 }`. `days` is whole days, 0 to 365, and 0 means off. `periods` is a whole number, 0 to 12 |

`pnpm method:check` compares the §11 table against the registry, so both land in one change, with the code.

### 15.4 Migration (0183)

| Part | Detail |
|---|---|
| Constraint | Drop and re-add `nudges_suppressed_reason_check` with `'dormant'` added to the list, as migration 0132 did for `leave`. Row-level security untouched. No new table |
| Index | `activities (workspace_id, actor_member_id, at desc) where actor_kind = 'human'`, because the existing indexes are by time and by subject and the sweep asks per member. Built as a plain `create index`: a migration runs in one transaction, and no earlier index was built concurrently. It blocks writes to `activities` while it builds |
| Data change | None. Nothing is backfilled: dormancy is computed at sweep time |
| Rolling upgrade | A 0.11 pod never writes `dormant`, and the wider check accepts every old value |
| Also updated | `NUDGE_SUPPRESSION_REASONS` in `packages/db/src/schema/nudges.ts`, `SuppressionReason` in `packages/method/src/suppression.ts`, §7 of this document, DATABASE.md |

### 15.5 Acceptance criteria

- Given a member on a weekly rhythm whose newest activity is 15 days old, and the defaults, when the morning sweep runs at their summary hour, then a `digest.daily` nudge row is written with `suppressed_reason = 'dormant'` and no mail or chat message is queued.
- Given a member who owns an objective checked in monthly and whose newest activity is 30 days old, when its reminder is due, then it goes to their own channel as today. The same for a two-weekly rhythm at 14 days.
- Given a member who owns one weekly and one monthly objective, then the monthly one decides.
- Given a dormant member and a weekly session somebody closed today, then the weekly digest still reaches them by their own channel.
- Given a dormant reviewer whose reminder is marked read because the champion published, or a member whose duplicate items a data change marked read, then they are still dormant.
- Given the same member and a check-in nudge due, when delivery runs, then an inbox row is written, no mail or chat message is queued, and the nudge row has `channel = 'in_app'` and the held sentence in `fallback_reason`.
- Given a member who joined 10 days ago and has done nothing, then nothing is held.
- Given a member who marked an inbox item read yesterday and wrote nothing for 30 days, then nothing is held.
- Given a dormant member who publishes a check-in, when the next sweep runs, then the digest is sent as before, and nothing held is resent.
- Given a dormant goal owner and a goal past grace, when the ladder reaches the reviewer, who is active, then the reviewer is reached by their own channel as today.
- Given `cadence.dormantAfter.days = 0`, then nothing is ever held for this reason.
- Given a member on leave who is also dormant, then the reason recorded is `leave`.
- Given a held nudge, then the member is not counted as unreachable and no reconnect notice is raised.
- Given AI off, then all of the above holds unchanged.

### 15.6 Specification change to make on approval

| Document | Change |
|---|---|
| METHOD.md §7.4 and §11 | The text in §15.3, approved |
| AI-NATIVE-PLAN §6.3 and the §6.4 row for `digest.daily` | "Everyone opted in" becomes "Everyone opted in who is not dormant" |
| TECHNICAL-PLAN §4 | The `nudges` reason list gains `dormant`; the new index on `activities` |
| DATABASE.md | Same as TECHNICAL-PLAN §4 |

### 15.7 Open decisions and risks

| # | Question | Options | Recommended |
|---|---|---|---|
| D5 | Hold mail and chat for a member with no activity for some days? (answered) | a) After 14 days, every channel but the inbox, until they do anything. b) After 14 days go weekly, after 30 stop. c) Leave | **a)**, changed. Akmal, 23 December 2026: 14 days or two check-in periods, whichever is longer, and the weekly digest is not held |
| Q9-Q1 | A member who only reads (signs in, looks, writes nothing, never opens an inbox item) leaves no trace inside the tenant and would be held | a) Accept it for now. b) Stamp a `last_seen_on` date on the member once a day on any signed-in page (a second column, a write on read) | **a)**, and revisit after one release of nudge volume data. Since W3, looking at a check-in draft that already exists leaves no row either. b) is a write on every read, which W3 is removing elsewhere |
| Q9-Q2 | A member who reads the digest email every morning but never clicks would be held. Their email is their only use of the product | a) Accept: the inbox keeps everything and one click resumes it. b) Count a click on a link in a mail as activity (needs a tracked link, which the product does not have) | **a)**. Tracked links are a privacy decision of their own |

## 16. The duplicate reminders already written (0.12.0 Q12)

**Design approved by Agung on 23 December 2026**, with both open questions
answered as recommended. It was designed first because it changes stored user data. Akmal decided the principle on 23 December 2026 (D6).
Runs after Q3 and Q10, so no new duplicates arrive behind it.

### 16.1 What it does

A script for the data-change runner. Among unread inbox items made by a nudge,
the newest in each group stays unread and the older ones get `read_at`.

| Part | Detail |
|---|---|
| Rows considered | `notifications` with `nudge_id` set, `read_at` null, `deleted_at` null |
| Group | Recipient, subject and rule family. See Q12-Q1 |
| Subject and family | Read from the nudge the item points at, because items written before migration 0074 have no subject of their own |
| Newest | By `created_at`, then `id` |
| Snoozed items | Neither changed nor counted as the newest. The person asked to see them again |
| Everything else | Untouched: mentions, comments, and any item with no nudge. No row is deleted |

### 16.2 How it runs

| Part | Detail |
|---|---|
| Tenant floor | Workspaces are listed through the read-only scan setting, then each is opened under its own `app.workspace_id`, as data change 0038 does |
| Batches | 100 workspaces, resumed by workspace id |
| A second run | Changes nothing: each group has one unread item left |
| Activity | It writes no activity row, so Q9 does not read it as somebody being active |
| The nudge row | `acted_at` is not set. Nobody acted |
| When | With the other data changes at an upgrade. No migration requires it |
| Reversal | None. The items stay in the inbox as read |

### 16.3 Acceptance criteria

- Given five unread check-in reminders about one objective for one person, then
  the newest is unread and four are read.
- Given the same for two people, then each keeps their own newest.
- Given a mention and a comment about the same objective, then both stay unread.
- Given an unread quality question and a newer check-in reminder about the same
  objective, then both stay unread (Q12-Q1 a).
- Given a snoozed reminder and an older unread one, then neither changes.
- Given two workspaces, then neither affects the other.
- Given a second run, then it reports 0 rows changed.
- Given a member who left, whose items the script marked read, then they are
  still dormant (§15).

### 16.4 Open questions

| # | Question | Options | Recommended |
|---|---|---|---|
| Q12-Q1 | D6 says "the newest for each subject". Different rules write about one objective: a late check-in, a quality question, a blocker | a) Keep the newest for each subject and rule family (the part of the rule key before the dot). b) Keep the newest for each subject only | **a)**. With b) a newer check-in reminder marks an unanswered quality question read, and the person never sees it |
| Q12-Q2 | Mark the newest read too, where the objective has since been checked in or closed? | a) No. b) Yes | **a)**, as decided. The next publication settles it (Q10). A closed objective keeps one item at most |

## 17. An inbox item says which kind of reminder it is (0.12.0 H4)

Status: approved 23 December 2026 by Agung ("design approved H4"), built the
same day. The plan row expected no design. It needed one, because the reasons
are a check constraint, so a new one is a migration.

### 17.1 What is wrong today

`deliver.ts` and `held.ts` write `check_in` on every inbox item a nudge makes.
So a session, blocker or KPI reminder carries the check-in chip, and the
inbox's check-in filter lists all of them.

### 17.2 Decisions

| # | Decision | Why |
|---|---|---|
| H4-1 | Two new reasons, `session` and `reminder` | The row asks for the session one. One for each rule family would add seven chips and filters for rows that are rare |
| H4-2 | One map from rule family to reason, used by both files | They cannot disagree |
| H4-3 | Items already written are corrected by data change 0041 (§17.5). First decided the other way, changed by Agung on 23 December 2026 | The renamed chip made the old filing visible: an old KPI reminder read "Check-in" |
| H4-4 | No notification preference changes | Routing by reason is read only for activity fan-out (`notifications/create.ts`). A nudge takes the member's primary channel |

| Rule family | Reason |
|---|---|
| `checkin.*` | `check_in`, as today |
| `ack.*` | `review`, which already means the reviewer's own obligation |
| `session.*` | `session` |
| Everything else | `reminder` |

### 17.3 What moves with it

| Part | Change |
|---|---|
| Migration | Widens `notifications_reason_check` and `subscriptions_reason_check`, as 0167 did. Row-level security untouched. The older items are data change 0041 (§17.5) |
| Contract | The reason list of the notification actions gains two values, so `contract/*.json` is regenerated |
| Inbox and digest mail | A chip label for each, through the catalogue in every language. In the mail both read amber, as obligations do |
| Rolling upgrade | An older release has no label for the new values and falls back rather than failing. Confirmed: no action output is parsed at runtime (`callAction`, REST, the agent endpoint and the command line). The inbox shows the raw word as the chip and "Something happened here." only where the rule gives no sentence. The digest mail leaves the chip out |
| Chip wording | The `check_in` chip read "Reminder", the word the new reason needs. It now reads the language's word for a check-in, in the inbox and the mail. In the mail, Italian, Malay and Arabic say "check-in reminder", because their word for a check-in is also the chip of `joined` |
| Channels card | `session` and `reminder` get no routing row. A nudge never reads routing by reason, so the row would set nothing |

### 17.4 Acceptance criteria

- Given a session reminder, then its inbox item has the reason `session` and
  the check-in filter does not list it.
- Given a check-in reminder, then nothing changes.
- Given an acknowledgement reminder, then the reason is `review`.
- Given a blocker reminder held by the ceiling and released later, then the
  reason is `reminder`, the same as one delivered at once.
- Given every rule key in the catalogue, then the map returns a reason.
- Given an item written before 0.12.0 by a KPI rule, when 0041 has run, then
  its reason is `reminder`, and it is read or unread as before.

### 17.5 Data change 0041

Found in the browser on a copy of the demo data: 925 of 1,186 older items were
filed as `check_in` by a rule that is not about a check-in. 0041 sets `reason`
from the nudge's rule family, one workspace at a time inside its tenant
setting. Nothing else moves, nothing is deleted, and an item with no nudge is
left alone. No migration requires it. A second run changes 0 rows, and a test
holds its families equal to the map the server uses.
