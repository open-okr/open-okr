# Cadence engine

Part three of the Phase 3 design gate. Authority: METHOD.md §7 and §11,
TECHNICAL-PLAN.md §6.3, REQUIREMENTS.md §51. Implemented at P3-T06 in
`packages/core/src/cadence/engine.ts` as pure date arithmetic, with the row
reading and writing beside it in `service.ts`.

**One correction from the implementation.** The escalation ladder in §7 went to
`packages/method/src/escalation.ts` rather than into the core engine. Which roles
it widens to is §11 practice, and practice lives in the method package. The date
arithmetic stayed in core, where the local-date primitives already were.

**The sweep in §5 runs in the Champion's daily cadence**, on the scheduler
host, and `pnpm cadence:sweep` runs the same function for an operator who wants
it now or for an instance with `OPENOKR_SCHEDULER=off`. It goes through the
Operation pipeline per workspace, so a health flip nobody triggered is still
audited.

This is the engine that makes health honest. If the next due date is wrong,
staleness is wrong, and a neglected goal quietly stays green. That is the one
thing METHOD.md §1 principle 8 forbids.

## 1. Contract and shape decisions

```
firstDue(from, frequency, anchor)                            -> LocalDate
advance(due, frequency, anchor)                              -> LocalDate
nextAfterPublication(due, publishedOn, frequency, anchor, tolerance)
                                                             -> { next: LocalDate, missedPeriod: boolean }
clearOfHolidays(due, frequency, anchor, holidays)            -> LocalDate
dueInstant(due, tz)                                          -> Instant
isOutdated(due, today, graceDays)                            -> boolean
escalation(daysPastDue, graceDays, thresholds, sponsorInLadders, peerStep)
                                                             -> { step: number | null, targets: Role[] }
```

| Decision | Choice | Why |
|---|---|---|
| Due dates are local dates, not instants | Every step of the arithmetic runs on the calendar in the workspace timezone. Conversion to an instant happens once, at the end | A daylight-saving shift must never move a Monday deadline to a Sunday |
| The stored instant is the local end of the due date | `23:59:59.999` in the workspace timezone | A check-in posted at any hour of the due date is on time, which is what a human means by "due Monday". It also avoids the local midnight that does not exist on some transition days |
| Weeks step by 7 days, not by weekday search | `advance` on a weekly goal adds 7 days to the current due date | The anchor weekday is already baked into the first due date, so addition preserves it and cannot drift |
| Month clamping is not sticky | `advance` recomputes from the **anchor** day each month, not from the last clamped result | Anchor 31 must read 31 Jan, 28 Feb, 31 Mar. Stepping from 28 Feb would silently rewrite the anchor to 28 |
| Quarterly steps three months from the first due date | Not from the calendar quarter | A check-in rhythm belongs to the goal, not to the fiscal calendar. Cycles are the thing anchored to calendar quarters |

**Decision D-14 (mechanical).** §11 names one frequency default, "weekly", and
never enumerates the set. The set is `daily`, `weekly`, `biweekly`, `monthly`,
`quarterly`. `biweekly` is spelled the way the FlowyTeam reference model spells
it, so the importer needs no translation table. Anchor is an ISO weekday 1 to 7
for `weekly` and `biweekly`, a day of month 1 to 31 for `monthly` and
`quarterly`, and unused for `daily`.

## 2. Advancing one period

<!-- golden: cadence.advance -->

| case | frequency | anchor | current_due | expected_next |
|---|---|---|---|---|
| daily | daily | | 2026-08-11 | 2026-08-12 |
| weekly on Monday | weekly | 1 | 2026-08-10 | 2026-08-17 |
| weekly on Friday | weekly | 5 | 2026-08-14 | 2026-08-21 |
| weekly across a year boundary | weekly | 1 | 2026-12-28 | 2027-01-04 |
| biweekly on Monday | biweekly | 1 | 2026-08-10 | 2026-08-24 |
| monthly mid-month | monthly | 15 | 2026-08-15 | 2026-09-15 |
| monthly anchored to the 31st into February | monthly | 31 | 2026-01-31 | 2026-02-28 |
| monthly clamping is not sticky | monthly | 31 | 2026-02-28 | 2026-03-31 |
| monthly anchored to the 31st into a leap February | monthly | 31 | 2028-01-31 | 2028-02-29 |
| monthly anchored to the 30th into February | monthly | 30 | 2026-01-30 | 2026-02-28 |
| monthly recovering the 30th after February | monthly | 30 | 2026-02-28 | 2026-03-30 |
| monthly across a year boundary | monthly | 1 | 2026-12-01 | 2027-01-01 |
| quarterly from a 31-day month into a 30-day one | quarterly | 31 | 2026-03-31 | 2026-06-30 |
| quarterly recovering after a clamp | quarterly | 31 | 2026-06-30 | 2026-09-30 |
| quarterly into December | quarterly | 31 | 2026-09-30 | 2026-12-31 |

## 3. The first due date

The first occurrence **strictly after** the reference date. A goal created on
its own anchor day is not due the same day: the anchor day is a deadline, and a
goal created at 4pm on Monday has not had a period to report on yet.

<!-- golden: cadence.first-due -->

| case | frequency | anchor | from_date | expected_first |
|---|---|---|---|---|
| daily | daily | | 2026-08-11 | 2026-08-12 |
| weekly, created on a Tuesday | weekly | 1 | 2026-08-11 | 2026-08-17 |
| weekly, created on the anchor day itself | weekly | 1 | 2026-08-10 | 2026-08-17 |
| weekly, anchor is tomorrow | weekly | 2 | 2026-08-10 | 2026-08-11 |
| biweekly, created on a Tuesday | biweekly | 1 | 2026-08-11 | 2026-08-17 |
| monthly, anchor still ahead this month | monthly | 15 | 2026-08-11 | 2026-08-15 |
| monthly, created on the anchor day | monthly | 15 | 2026-08-15 | 2026-09-15 |
| monthly, anchor clamped in a short month | monthly | 31 | 2026-02-01 | 2026-02-28 |
| quarterly, anchor already past this month | quarterly | 1 | 2026-08-11 | 2026-11-01 |
| quarterly, anchor still ahead this month | quarterly | 20 | 2026-08-11 | 2026-08-20 |

## 3b. The first check-in waits for the cycle (0.12.0 H6)

**Design approved by Agung on 23 December 2026.** The METHOD.md
§7.1 text is approved (Akmal, 23 December 2026) and lands with the code.

**What is wrong.** `stampFirstDue` counts from the day an objective is written.
An objective written three weeks before its cycle starts is overdue before the
cycle begins.

### The rule

One pure function, `rhythmStartsOn`, in `packages/method/src/policy.ts` beside
`planningWindow`, because when a cycle is running is practice. It takes the
date the caller counts from, and the cycle's facts or null. It returns the date
`firstDue` counts from.

| Input | `rhythmStartsOn` |
|---|---|
| No cycle | `from` |
| Cycle, set published | The later of `from` and `running` |
| Cycle, set not published | The later of `from` and `closed` |

| Name | Meaning |
|---|---|
| `closed` | The later of the cycle's first day and `planningWindow().closesOn`, and never after the cycle's last day |
| `running` | The later of the publication day and the cycle's first day, but never after `closed` |
| Set published | For a company objective, `companyPublishedAt` or `publishedAt`. For every other level, `publishedAt` |

The cycle's `status` is not read. A cycle nobody publishes stays `planning` all
quarter, and its objectives still owe check-ins.

The result is never earlier than `from`, so no caller can bring a date forward
to before its own starting point.

### Who applies it

`stampFirstDue` applies it, so every caller gets the same rule. **It applies
only while the objective has no published check-in.** After the first one the
rhythm belongs to the objective (§8), whatever the cycle does.

| Event | Counted from | With no published check-in | With one |
|---|---|---|---|
| Written, or a draft goes live | Today | The rule | Does not occur |
| Carried into a new cycle | Today | The rule, with the new cycle | Does not occur: the copy has none |
| Frequency changed, its own or its space's | Today | The rule | Today, as now |
| Reopened | Today | The rule | Today, as now |
| Its only check-in is deleted | The day it was written | The rule | The previous check-in's date, as now |
| Moved to another cycle | Today | The rule, but only when either cycle is not running yet. Otherwise unchanged, so a move does not excuse an overdue objective | Unchanged, as now |

### When the set is published

`cycles.publish` counts again, from the publication day, for the objectives the
step publishes: the company level on the company step, the other levels on the
teams step, all of them when published in one go. It takes only an objective
that is open, has a due date, and has no published check-in. A draft has no due
date and gets none.

**It does nothing when the window has already closed.** The cycle has been
running since then, and publishing late must not wipe out check-ins that are
already owed.

A blocker follows its objective's new date through `followGoalDueInTx`, as it
does when a space changes its frequency.

### What does not change

| Case | Answer |
|---|---|
| A cycle's dates change | Cannot happen. `cycles.update` takes neither date |
| Objectives with a due date at the upgrade | Left as they are. One with no check-in is counted again if its set is published inside the window |
| Holidays | `clearOfHolidays` runs after the rule, as today |
| Migration, setting, threshold | None. The window is `cadence.teamPublicationWindowWeeks` |

### Acceptance criteria

All with a weekly rhythm anchored to Monday and a two-week window.

- Given a cycle that starts in three weeks, when an objective is written, then
  nothing is due before the window closes.
- Given an unpublished cycle on its second day, then the first check-in is due
  on the first Monday after the window closes.
- Given that set is published on day five, then it is due on the first Monday
  after day five.
- Given a set published a week before the cycle starts, then nothing is due
  until the first Monday after the first day.
- Given only the company set is published, then company objectives are counted
  again and team objectives are not.
- Given a cycle in its sixth week that nobody published, when an objective is
  written, then it is due on the next Monday, as today.
- Given that cycle is published in week six, then an overdue objective stays
  overdue.
- Given an objective with a published check-in, when its set is published, it
  is reopened or its frequency changes, then this rule changes nothing.
- Given an objective outside any cycle, then it is counted from the day it is
  written.

## 4. Advancing after a publication

Two rules, and the order matters.

1. Advance one period **from the due date**, never from the publication date.
2. Keep advancing while the result is on or before the publication date.

Rule 1 is why an early or a late check-in does not shift the rhythm: a goal due
Mondays stays due Mondays after a Tuesday check-in. Rule 2 is why a champion
who vanishes for a month does not return to a backlog of four overdue periods.

The tolerance (§11, one day by default) decides two things. A publication
after `due + tolerance` is a **missed** period, which is what the streak and
the escalation ladder read. A publication before `due - tolerance` is an
**extra update**: it is published like any check-in, moves health and progress,
and leaves the due date where it is, so the period it falls in is still owed
and the anchor-day nudge still goes out (decided on 30 October 2026 after the
OKRGoal UX review, findings H1 and T7: "a user who has news on Wednesday has
nowhere to put it"). Before that, an early check-in used up the next period.
A publication before the due date is never missed. The blocker clock is stored
as the goal's next due date, so an extra update does not shorten it.

**Settling the reminders.** When `goals.publishCheckIn` or
`goals.publishDraftedCheckIn` moves the due date, the same transaction sets
`acted_at` on the objective's open `checkin.*` nudges, every recipient's, and
reads their inbox items. A champion's `checkin.week` is settled once none of
their open objectives is due today or earlier. An extra update, an edit of a
published check-in and an imported check-in settle nothing. Snoozes and the
review inbox are not touched.

<!-- golden: cadence.after-publication -->

| case | frequency | anchor | current_due | published_on | tolerance_days | expected_next | expected_missed |
|---|---|---|---|---|---|---|---|
| exactly on time | weekly | 1 | 2026-08-10 | 2026-08-10 | 1 | 2026-08-17 | no |
| one day early | weekly | 1 | 2026-08-10 | 2026-08-09 | 1 | 2026-08-17 | no |
| one day late, inside tolerance | weekly | 1 | 2026-08-10 | 2026-08-11 | 1 | 2026-08-17 | no |
| three days early, outside tolerance, is an extra update | weekly | 1 | 2026-08-10 | 2026-08-07 | 1 | 2026-08-10 | no |
| a Wednesday update after Monday's check-in | weekly | 1 | 2026-08-17 | 2026-08-12 | 1 | 2026-08-17 | no |
| two days early with a two-day tolerance advances | weekly | 1 | 2026-08-10 | 2026-08-08 | 2 | 2026-08-17 | no |
| four days late | weekly | 1 | 2026-08-10 | 2026-08-14 | 1 | 2026-08-17 | yes |
| published on the following anchor day | weekly | 1 | 2026-08-10 | 2026-08-17 | 1 | 2026-08-24 | yes |
| four weeks late skips the backlog | weekly | 1 | 2026-08-10 | 2026-09-07 | 1 | 2026-09-14 | yes |
| a workspace with a three-day tolerance | weekly | 1 | 2026-08-10 | 2026-08-13 | 3 | 2026-08-17 | no |
| daily on time | daily | | 2026-08-11 | 2026-08-11 | 1 | 2026-08-12 | no |
| daily four days late | daily | | 2026-08-11 | 2026-08-15 | 1 | 2026-08-16 | yes |
| monthly one day late | monthly | 31 | 2026-01-31 | 2026-02-01 | 1 | 2026-02-28 | no |
| monthly two days late | monthly | 31 | 2026-01-31 | 2026-02-02 | 1 | 2026-02-28 | yes |
| biweekly on time | biweekly | 1 | 2026-08-10 | 2026-08-10 | 1 | 2026-08-24 | no |

## 5. Staleness

`isOutdated` is true when `today > due + graceDays`, on local dates. The
boundary is exclusive: at exactly the grace limit the goal is not yet outdated.
This matches the health matrix in
[the scoring document](scoring-and-health-engine.md#4-health).

The staleness sweep runs daily in the Champion's cadence. It writes health only,
for the goals whose grace boundary has passed since the last sweep, and it is
idempotent.

<!-- golden: cadence.staleness -->

| case | due_date | today | grace_days | expected_outdated |
|---|---|---|---|---|
| not yet due | 2026-08-10 | 2026-08-09 | 3 | no |
| due today | 2026-08-10 | 2026-08-10 | 3 | no |
| inside the grace window | 2026-08-10 | 2026-08-12 | 3 | no |
| exactly at the grace limit | 2026-08-10 | 2026-08-13 | 3 | no |
| one day past the grace | 2026-08-10 | 2026-08-14 | 3 | yes |
| a five-day grace still holds | 2026-08-10 | 2026-08-15 | 5 | no |
| a five-day grace expires | 2026-08-10 | 2026-08-16 | 5 | yes |
| a zero grace expires the next day | 2026-08-10 | 2026-08-11 | 0 | yes |
| ten days gone | 2026-08-10 | 2026-08-20 | 3 | yes |

## 6. Timezones and daylight saving

Local end of the due date, converted once. The golden masters below cross both
European and North American transitions in 2026 (Europe on 29 March and 25
October, North America on 8 March and 1 November), a zone that never shifts,
and both ends of the offset range.

<!-- golden: cadence.instant -->

| case | timezone | due_date | expected_instant |
|---|---|---|---|
| Berlin before the spring shift | Europe/Berlin | 2026-03-23 | 2026-03-23T22:59:59.999Z |
| Berlin after the spring shift | Europe/Berlin | 2026-03-30 | 2026-03-30T21:59:59.999Z |
| Berlin before the autumn shift | Europe/Berlin | 2026-10-19 | 2026-10-19T21:59:59.999Z |
| Berlin after the autumn shift | Europe/Berlin | 2026-10-26 | 2026-10-26T22:59:59.999Z |
| New York before the spring shift | America/New_York | 2026-03-02 | 2026-03-03T04:59:59.999Z |
| New York after the spring shift | America/New_York | 2026-03-09 | 2026-03-10T03:59:59.999Z |
| New York before the autumn shift | America/New_York | 2026-10-26 | 2026-10-27T03:59:59.999Z |
| New York after the autumn shift | America/New_York | 2026-11-02 | 2026-11-03T04:59:59.999Z |
| a zone that never shifts | Asia/Jakarta | 2026-08-10 | 2026-08-10T16:59:59.999Z |
| the reference zone | UTC | 2026-08-10 | 2026-08-10T23:59:59.999Z |
| the far end of the offset range | Pacific/Kiritimati | 2026-08-10 | 2026-08-10T09:59:59.999Z |
| the other far end | Pacific/Niue | 2026-08-10 | 2026-08-11T10:59:59.999Z |

The Berlin pair is the case that matters. Both due dates are Mondays, one week
apart. The stored instants differ by 167 hours rather than 168, and the local
deadline is 23:59 on both. Arithmetic done on instants would have produced a
Sunday deadline for half the year.

## 7. The escalation ladder

§11: champion at due, champion again at one day overdue, reviewer when the
grace is exceeded, coordinator at seven days, sponsor at fourteen. Targets
accumulate rather than replace, because the champion keeps being asked while
the escalation widens.

P3-T06 computes the step. P4-T05 sends the nudges. Splitting it this way means
the ladder is golden-master tested with no channel, no queue and no clock.

| Step | Fires at | Targets |
|---|---|---|
| 0 | The due-soon lead, one day before the anchor day | champion |
| 1 | The due date | champion |
| 2 | One day overdue | champion |
| 3 | The grace boundary is exceeded | champion, reviewer |
| 4 | Seven days overdue | champion, reviewer, coordinator |
| 5 | Fourteen days overdue, only where the sponsor is in the ladders (P9-T19a-c-a) | champion, reviewer, coordinator, sponsor |

Where a space has no coordinator, the target resolves to the space manager
(TECHNICAL-PLAN.md §4.2). The engine returns the role; resolving the role to a
member is the caller's job.

Since P9-T19a-c-a the ladder stops at the coordinator. The sponsor is a step
only where the workspace turns on "Sponsor in escalation ladders" (§12), at
§11's fourteen days; without it a goal fourteen days late stays at step 4. The
reviewer is reached only where the goal has one, which the caller resolves.

**The peer step** (§12.1 "Peer step in the check-in ladder", default Off;
OKRGoal UX review backlog 15). On, step 3 asks one peer instead of the
reviewer, under its own rule key `checkin.peer`, and the reviewer joins at
step 4 with the coordinator. The caller picks the peer (`peerFor` in
`packages/core/src/nudges/service.ts`): a member of the goal's space who
champions another open goal in the same cycle, has none overdue, can read the
goal, and is not its champion, reviewer or coordinator; the one asked least
recently, then by member id. Nobody qualifying skips the step. A peer's
message is not urgent, so their quiet hours and weekly ceiling hold. The
golden table below is the ladder with the step off; `escalation-peer.test.ts`
in `packages/method` covers it on.

<!-- golden: cadence.escalation -->

| case | days_past_due | grace_days | sponsor_in_ladders | expected_step | expected_targets |
|---|---|---|---|---|---|
| the day before it is due | -1 | 3 | no | 0 | champion |
| two days before, nothing fires | -2 | 3 | no | | |
| on the due date | 0 | 3 | no | 1 | champion |
| one day overdue | 1 | 3 | no | 2 | champion |
| still inside the grace | 2 | 3 | no | 2 | champion |
| the last day of the grace | 3 | 3 | no | 2 | champion |
| the grace is exceeded | 4 | 3 | no | 3 | champion,reviewer |
| still with the reviewer | 6 | 3 | no | 3 | champion,reviewer |
| a week overdue | 7 | 3 | no | 4 | champion,reviewer,coordinator |
| still with the coordinator | 13 | 3 | no | 4 | champion,reviewer,coordinator |
| a fortnight overdue, and the ladder stops at the coordinator | 14 | 3 | no | 4 | champion,reviewer,coordinator |
| long abandoned, still the coordinator | 30 | 3 | no | 4 | champion,reviewer,coordinator |
| a fortnight overdue, with the sponsor in the ladders | 14 | 3 | yes | 5 | champion,reviewer,coordinator,sponsor |
| a week overdue, with the sponsor in the ladders, is still the coordinator | 7 | 3 | yes | 4 | champion,reviewer,coordinator |
| a longer grace delays the reviewer | 4 | 5 | no | 2 | champion |
| a longer grace, then the reviewer | 6 | 5 | no | 3 | champion,reviewer |

## 7b. The other two ladders (P4-T04c)

§11 carries three ladders and P3-T06 built one. These are the other two, added
when the nudge engine needed them.

**Acknowledgement.** §11: "reviewer nudged one day after publication, escalated
at three". The champion is never on this ladder. They did their part, and
chasing them for somebody else's acknowledgement is how a product teaches people
its messages are not about them.

<!-- golden: cadence.acknowledgement -->

| case | days_since_publication | expected_step | expected_targets |
|---|---|---|---|
| the day it was published | 0 | | |
| a day later, the reviewer is asked | 1 | 1 | reviewer |
| still only the reviewer | 2 | 1 | reviewer |
| three days, the coordinator is brought in | 3 | 2 | reviewer,coordinator |
| a week later, no further | 7 | 2 | reviewer,coordinator |

**The window** (§11, OKRGoal UX review H4). Fourteen days after publication an
unacknowledged check-in lapses: the review inbox stops listing it and this
ladder stops asking. Nothing records it as acknowledged, because nobody did.
The predicate is `withinAcknowledgementWindow` in
`packages/core/src/check-ins/acknowledgement-owed.ts`, which Review and the
ladder share, so the two cannot disagree about what is still owed.

**Blocker.** §11, as METHOD v2 has it since P9-T19a-a: "owner reminded 1 day
before the next check-in, coordinator when the check-in passes with the action
open". The clock is the check-in the next action is due by, stored on the
blocker as `due_at` when it is opened: the goal's next check-in, or the one
after it when that falls on the opening day or earlier. Counted in whole days
of the workspace calendar, as the check-in ladder is. It was hours on a
twenty-four hour clock, which told the coordinator about a blocker raised at a
Tuesday check-in on the Wednesday.

The sponsor is a rung only where the workspace turns on "Sponsor in escalation
ladders" (§12), and then once the check-in after that one has passed too.
`days_until_due` is 1 the day before the check-in, 0 on it, and negative once
it has passed.

<!-- golden: cadence.blocker -->

| case | days_until_due | following_passed | sponsor_in_ladders | expected_step | expected_targets |
|---|---|---|---|---|---|
| opened on Tuesday, a week to go | 7 | no | no | | |
| Thursday passes, nobody hears | 5 | no | no | | |
| two days out, still quiet | 2 | no | no | | |
| the day before, the owner is reminded | 1 | no | no | 1 | champion |
| on the check-in day, still the owner | 0 | no | no | 1 | champion |
| the check-in passes with the action open | -1 | no | no | 2 | champion,coordinator |
| a week past, the coordinator still | -7 | no | no | 2 | champion,coordinator |
| the next check-in passes too, no sponsor by default | -8 | yes | no | 2 | champion,coordinator |
| with the sponsor in the ladders, one check-in past is the coordinator | -1 | no | yes | 2 | champion,coordinator |
| with the sponsor in the ladders, two check-ins past is the sponsor | -8 | yes | yes | 3 | champion,coordinator,sponsor |

## 8. What resets the cadence

| Event | Effect on `next_check_in_at` |
|---|---|
| Goal created | `firstDue(rhythmStartsOn(created_on, cycle), ...)` (§3b), at its space's frequency where the space chose one (P9-T19a-d-a) |
| Check-in published | `nextAfterPublication(...)` |
| Latest check-in deleted | Recomputed from the previous check-in's publication date, or from the goal's creation date by the §3b rule when there is none |
| Frequency or anchor changed | `firstDue` from the later of the last publication date and today. A change never makes a goal instantly overdue |
| Goal closed | Cleared. A closed goal is never due |
| Goal reopened | `firstDue(reopened_on, ...)`, by the §3b rule while there is no check-in |
| Goal moved to another cycle | Unchanged once it has a check-in, or when both cycles are running: the rhythm belongs to the goal. Otherwise counted again from today (§3b). A goal that arrives mid-cycle as a draft is cleared, because a draft owes no check-in until it goes live (§2.9) |
| Set published inside the window | Open goals of that step with no check-in are counted again from the publication day (§3b) |
| Workspace default frequency changed | Nothing. Goals hold their own frequency, seeded from the default at creation |
| A space's frequency changed | The open goals following it, with no frequency of their own or the space's previous one, take the new one and `firstDue` from today; a goal set apart keeps its own (P9-T19a-d-a) |

That last row is a deliberate choice. Changing the workspace default silently
rewriting every existing goal's rhythm would move thousands of deadlines from
one setting change.

## 9. Acceptance criteria

**Given** a weekly goal anchored to Monday and due 2026-08-10, **when** the
champion publishes a check-in on 2026-08-09, **then** the next due date is
2026-08-17.

**Given** the same goal with a three-day grace, **when** the sweep runs on
2026-08-14 with no check-in published, **then** the goal reads `outdated`
everywhere it appears, and on 2026-08-13 it does not.

**Given** a workspace in `Europe/Berlin` with a goal due 2026-03-30, **when**
the due instant is computed, **then** it is `2026-03-30T21:59:59.999Z`, one hour
earlier in absolute terms than the same weekday a week before, and both read
23:59 locally.

**Given** a monthly goal anchored to the 31st and due 2026-01-31, **when** it
advances twice, **then** the due dates are 2026-02-28 and then 2026-03-31, not
2026-03-28.

**Given** a goal eight days overdue with a three-day grace, **when** the
escalation is computed, **then** the step is 4 and the targets are the champion,
the reviewer and the coordinator, with the coordinator falling back to the space
manager when none is named.
