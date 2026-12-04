# OKR core domain

The Phase 3 design gate, part one of five. This document settles the domain:
cycles, the guided workflow, goals, key results and check-ins, with every
lifecycle written as Given / When / Then so the implementation tasks have
acceptance criteria they can copy rather than invent.

The four engines get their own documents, each carrying its golden-master
matrix:

| Document | Engine | Implemented at |
|---|---|---|
| [scoring-and-health-engine.md](scoring-and-health-engine.md) | Scoring, health, RAG, forecast, portfolio verdict | P3-T05 |
| [cadence-engine.md](cadence-engine.md) | Next due date, tolerance, staleness | P3-T06 |
| [kpi-engine.md](kpi-engine.md) | Periods, corridors, formulas, recovery drafting | P3-T12, P3-T13, P3-T14 |
| [alignment-engine.md](alignment-engine.md) | The share and its bands (penalty arithmetic until P9-T16a), structural findings | P3-T09 |

Authority for every rule below is METHOD.md, then TECHNICAL-PLAN.md §4.3 to
§4.6 and §6. Where those documents are silent on something the code cannot
avoid deciding, the decision is recorded in the register below rather than made
quietly inside a function.

## 0. Approval

**Approved 2026-08-11.** Every recommendation in the register below stands as
written, including the six marked "practice". The three the gate flagged as worth
arguing with (D-1, D-5, D-15) were put directly and approved unchanged.

Two consequences follow from that and are now settled rather than open:

| Settled | Effect |
|---|---|
| D-5 stands, so no forecast-window parameter enters METHOD.md §11 | The forecast fits over the cycle. The registry is unchanged by Phase 3 |
| D-16 stands, so `alignment_findings.subject_goal_id` becomes nullable | A documented deviation from TECHNICAL-PLAN.md §4.5. DATABASE.md records it in the same change as the migration, at P3-T09 |

## 1. The decision register

Fifteen points where the canon does not reach far enough to write the code. Each
carries a recommendation. **A decision marked "practice" changes what the
product tells users about their OKRs and needs an explicit answer before the
task that depends on it starts. A decision marked "mechanical" can be taken as
recommended unless you say otherwise.** All fifteen were approved as written on
2026-08-11; see §0.

| # | Question | Kind | Recommendation | Blocks |
|---|---|---|---|---|
| D-1 | For a `maintain` key result, what is the band and how is "the distance back to the band" scaled? | Practice | Band is `[min(baseline, target), max(baseline, target)]`. Outside it, progress is `100 × (1 − distance / bandWidth)`, clamped at 0. A zero-width band scores 100 only on an exact match. No new setting, because §11 forbids numerics outside the registry | P3-T05 |
| D-2 | A child goal aligned to a parent **key result**: does it change that key result's progress? | Practice | No. The key result keeps its own measurement, and the child rolls into the parent **goal** as a weighted item, exactly like a goal-aligned child. Otherwise a measured 40% key result can display 80% because another team did well, which breaks "key results are the proof". Since P9-T12b whether aligned children count at all is the practice setting `progress.rollUp`, off by default | P3-T05 |
| D-3 | What is the progress of a goal whose items all carry weight 0, or which has no items? | Mechanical | 0%, and health `pending` when there is no published check-in. Weight 0 means "tracked, does not count" | P3-T05 |
| D-4 | A KPI-backed key result reads the KPI. Which number? | Practice | The KPI's latest real reading becomes the key result's current value, and progress runs from the key result's own baseline to its own target (METHOD §3.1). Revised on 30 October 2026: until then it read the KPI's real `achievement_pct`, so "from 31% to 35%" at 31 read 89% (OKRGoal UX review, finding T1). Never `effective_pct`, which would let a recovery goal's own progress feed its own key result | P3-T14 |
| D-5 | The trend forecast fits "a linear fit over the recent window". §11 defines no window, and §11 forbids numerics outside itself | Practice | Fit over every value point inside the goal's cycle, projecting to the cycle end date. For a contextual goal with no cycle, fit over points since the goal was created and project to the key result's due date. Needs at least two points at distinct timestamps. The alternative is adding a window parameter to §11, which is a METHOD.md change and therefore yours | P3-T05 |
| D-6 | How long is the check-in edit window? §11 defines no duration | Practice | It closes on whichever comes first: a newer published check-in on the same goal, or the moment the next due date passes. Both are already-defined quantities, so no new numeric enters | P3-T07 |
| D-7 | Does the alignment silo check count key result dependencies, or only goal dependencies? | Practice | Both. The key result register in §5.4 is where dependencies actually get recorded, so counting only goal-level links would flag teams that had declared their dependencies properly | P3-T09 |
| D-8 | Does the recovery drafter's walk descend only through **unhealthy** children? | Practice | No filter on health. §6.5 says the walk finds leading drivers by descending through lagging children, and says nothing about their state. A healthy leading driver can still be the lever | P3-T14 |
| D-9 | Formula source with no records in the target period: 0 or no value? | Mechanical | No value, so the dependent reads `no_data` rather than a false `unhealthy`. Exception: `count` over an empty span is 0, because zero records is a real count | P3-T13 |
| D-10 | Is achievement capped? | Mechanical | Floor 0, **ceiling 200**. A ceiling is forced: `lower_better` at an actual of zero divides by zero, so the function needs one to stay total. Applying it to both directions keeps them symmetrical, and the corridor bands only ever test from below | P3-T12 |
| D-11 | Are closed goals inside the alignment score's scope? | Mechanical | Yes. Alignment is a property of the set as published, and excluding closed goals would make the score climb as a cycle ends | P3-T09 |
| D-12 | Do KPI weekly periods start on Monday, or on the workspace `check_in_anchor_day`? | Mechanical | Monday, ISO-8601. KPI periods are calendar buckets shared with reporting, not the check-in rhythm | P3-T12 |
| D-13 | §13.1 has no performance budget for the scoring cascade. What is it? | Mechanical | Under 200 ms for a 1,000-goal chain as a pure function with no I/O, derived from the neighbouring "alignment score, 10,000 goals, under 2 s in a job". Stated in the design document, not the §11 registry, which holds practice thresholds and not budgets | P3-T05 |
| D-14 | §11 names one check-in frequency default and never enumerates the set | Mechanical | `daily`, `weekly`, `biweekly`, `monthly`, `quarterly`. `biweekly` spelled as the FlowyTeam reference model spells it, so the importer needs no translation | P3-T02 |
| D-15 | What is the achievement of a KPI whose **target** is negative? | Practice | No achievement and a `negative_target` diagnostic, so the KPI reads `no_data`. There is no correct ratio over a negative target: `higher_better` with target -3 and actual -1 computes 33% while the KPI has actually beaten its target. The owner is told to model it as `lower_better` on the loss. A negative **actual** against a positive target is fine and clamps to 0 | P3-T12 |

Three of these are worth arguing with rather than approving. **D-1** invents an
arithmetic that METHOD.md gestures at in five words, and it is the only
`maintain` semantics the product will ever have. **D-5** exists because a
forecast needs a window and the registry has none, so either the recommendation
stands or METHOD.md §11 gains a parameter. **D-15** narrows what a KPI can be:
it says a KPI aimed at a negative number reports nothing rather than reporting a
ratio that is wrong, and METHOD.md §6.3 names operating margin as a typical root
KPI, which is exactly the metric that can go negative.

## 2. What this gate does not settle

| Not settled | Why | Where it lands |
|---|---|---|
| The 26 quality checks and the Draft Coach | Phase 4's own design gate, P4-T00 | P4-T01 to P4-T03 |
| Sessions, the decision log, blockers, commitments, streaks | Domain G, Phase 4 | P4-T04 onward |
| The quarterly review, root causes, minutes | Domain H, Phase 4 | P4-T08 onward |
| Initiatives and tasks as Work Map rows | Domain I, Phase 5 | P5-T01 |
| Semantic alignment findings | The Coach agent needs AI | P4-T03 |
| Points and the scorecard layer | Off by default and unfunded | P3-T15, disabled |

Two phase-completion predicates therefore cannot be fully computed in Phase 3.
This is recorded rather than faked:

| Phase | Condition | Phase 3 behaviour |
|---|---|---|
| 6 | "Cadence booked for the whole cycle and at least one decision recorded" | Sessions and the decision log are domain G. The predicate returns `todo` for both inputs, never `pass`, until P4-T04 |
| 7 | "Every key result scored and the retrospective written" | Key result scores are Phase 3. The cycle retrospective is domain H. The predicate returns `todo` for the retrospective until P4-T08 |

A predicate that cannot see its input returns `todo`, never `pass`. This is the
Phase 1 rule about gates that check nothing, applied to phase completion.

## 3. Cycles and the annual frame

### 3.1 The annual frame

One current frame per workspace with history. The frame is read-only reference
material during a quarterly cycle (METHOD.md §2.1). Phase 3 of a quarterly
cycle revalidates it and never rewrites it.

| Rule | Enforcement |
|---|---|
| At most one frame per workspace is current | Partial unique index on `(workspace_id) where superseded_at is null` |
| A quarterly cycle cannot write frame fields | `frame.set` takes the cycle it acts from, `cycleId`, and refuses a quarterly one; an annual cycle or no cycle at all may write. The cycle screen sends the cycle it is drawn in, and a quarterly cycle's phase 0 shows the frame read-only with a link to the annual cycle (plan 0.7.0 O1) |
| 2 to 5 annual strategies | `quality.annualStrategyBounds` in the §11 registry. Below 2 or above 5 holds Phase 0 completion |
| The not-doing list is text, not a relation | METHOD.md §2.1 lists it as part of the frame. Rich text, one field |

### 3.2 Cycle states and the phase pointer

Two separate things, deliberately. `status` is the cycle's own lifecycle.
`phase` is the facilitator's position in the eight-phase workflow.

| `status` | Meaning | Entered by |
|---|---|---|
| `planning` | Phases 0 to 5 are running. Goals may be drafted, nothing is published | Creation, for a period that has not ended (§10 C7); `cycles.setClosing` taking an unpublished cycle back |
| `active` | Published, inside its dates. Phase 6 | Publication of the whole set, which also moves the pointer to phase 6 |
| `closing` | Past `ends_on`, Phase 7 running | The hourly `cycles.sweepEnded` run once the end has passed, the facilitator through `cycles.setClosing`, or creation for a period already over (§10) |
| `closed` | Scored and archived | The archive action (P3-T15) |

`phase` is a smallint 0 to 7 the facilitator moves freely. It never gates a
write on its own. What gates is the phase **completion predicate** of the
phases before it.

| Rule | Detail |
|---|---|
| Phase 0 exists only for `mode = 'annual'` | A quarterly cycle's predicate for phase 0 returns `not_applicable` |
| Moving the pointer forward is always allowed | The facilitator can look ahead. The surface renders what is missing |
| Drafting waits for phases 1 to 3 only where the practice says so | Under binding phase enforcement, or `writing.when` set to `afterPhases` (`draftingWaitsForPhases`), the product refuses drafting while an earlier phase is incomplete, naming each missing item. By default (guided, anytime) nothing is refused and the surface shows what is missing |
| Publication is blocked while any gate set to block is red or cannot be evaluated | Gates 1 and 2 block by default, 3 to 5 warn and 6 is off (METHOD.md §4.5, §12). A member with full access may override with a written reason where the practice allows it (`gates.override`) |

### 3.3 Cycle generation from the cadence

Cycles are generated forward from the workspace cadence and timezone, never
guessed at read time.

| Cadence | Bounds of the period containing date D (workspace timezone) |
|---|---|
| `annual` | 1 January to 31 December of D's year |
| `semiannual` | 1 January to 30 June, or 1 July to 31 December |
| `quarterly` | Calendar quarter: Jan to Mar, Apr to Jun, Jul to Sep, Oct to Dec |
| `monthly` | First to last day of D's month |

| Rule | Detail |
|---|---|
| Naming | `quarterly` reads `Q3 2026`, `semiannual` reads `H2 2026`, `monthly` reads `August 2026`, `annual` reads `2026`. Overridable per cycle |
| The active cycle is created on demand | Resolving "the current cycle" for a workspace with none creates the one containing today, in `planning`, inside the same transaction |
| The cadence a new cycle takes | Named by the caller, or else the most recent quarterly-mode cycle's, then the most recent annual one's, then `quarterly`. Corrected at completeness review M-06: it read the newest cycle of either mode, so opening next year's annual cycle made every later bare create or ensure build a year. An annual cycle is §2.1's second horizon, not a change of rhythm |
| Creating by horizon | `cycles.create` takes `mode` as well as `cadence`. `annual` makes the year; `quarterly` makes the workspace's quarterly-horizon cadence, falling back to `quarterly`. A cadence and a mode that disagree are refused (M-06) |
| Generation is idempotent | Unique on `(workspace_id, mode, starts_on)` |
| The fiscal year is calendar | No fiscal-year-offset setting is introduced. A workspace whose year starts in April is a deferred requirement, recorded here rather than half-built |

**Given** a workspace on quarterly cadence in `Asia/Jakarta` with no cycles,
**when** any surface resolves the active cycle on 2026-08-11,
**then** a cycle named `Q3 2026` exists with `starts_on` 2026-07-01 and
`ends_on` 2026-09-30, status `planning`, and resolving it again creates nothing.

### 3.4 Phase completion predicates

METHOD.md §2.3 as computed predicates. Each returns `pass`, `todo` or
`not_applicable`, with the unmet conditions named. Nothing here is a
user-settable boolean.

| Phase | Predicate |
|---|---|
| 0 | `annual_frames.mission` and `.strategy` non-empty, 2 to 5 `annual_strategies` (`quality.annualStrategyBounds`), at least one goal at `level = 'company'` in this cycle with at least one key result. `not_applicable` when `mode = 'quarterly'` |
| 1 | `sponsor_id` and `facilitator_id` set, all 7 `cycle_pack_items` rows `gathered`, `pack_distributed_at` at least `quality.inputPackLeadWorkingDays` working days before the first `session_dates` entry |
| 2 | `first_cycle` is true, or every `cycle_prior_scores` row has a score; a `cycle_baseline_health` row exists; at least `quality.strategicIssueMinimum` `cycle_issues` rows |
| 3 | Annual: 3 to 5 `cycle_priorities` each with a non-empty `success_statement`, `annual_frames.not_doing` non-empty, `agreed` true. Quarterly: a `cycle_revalidations` row with `holds` true or `changed` true with a `change_note`, plus at least one `cycle_focus_key_results` row (or a non-empty `focus_note` when the frame has no annual key results) |
| 4 | No objective or key result in the cycle fails a METHOD.md §4 check at its practice level, judged over the set. A fail holds the phase and a warn does not |
| 5 | Every gate set to block passed and could be evaluated, and `published_at` set |
| 6 | Sessions cover the cycle and at least one decision exists |
| 7 | Every key result in the cycle has a `score`, and a cycle retrospective exists |

Working days for Phase 1 mean Monday to Friday in the workspace timezone. No
holiday calendar. Recorded as a known simplification.

**Each predicate also reports its conditions tally**, added in P3-T03 because
UIUX-PLAN.md §4 S-04 asks the phase rail for a progress bar and a bar needs a
denominator. `met` and `total` count only the conditions that could be evaluated,
so a phase waiting on a table that does not exist yet reports 0 of 0 rather than
a share of a denominator nobody can move. Every entry in `missing` is exactly one
unmet condition, which is what makes `met` a subtraction rather than a second
count that could drift from the first.

| Phase | Total conditions |
|---|---|
| 0 | 3 with a frame (mission, strategy, the 2 to 5 count), 1 without. Plus 1 for the company objective once goals exist. 0 in a quarterly cycle |
| 1 | 10 always: the two roles, the seven §2.6 items, the distribution and its lead time |
| 2 | 3, or 2 when `first_cycle` is true and there is nothing to score |
| 3 | Annual 4, quarterly 2 |
| 4 | 1 per objective, or 1 when nothing is drafted yet |
| 5 | The gates set to block that can be judged, plus publication. A gate nobody can evaluate is not in the denominator, so the bar cannot fill by having fewer things checkable |
| 6 | 2 |
| 7 | 2: the scores and the retrospective |

### 3.5 The six publish gates

METHOD.md §4.5, one `cycle_gate_state` row per gate. The rows are rewritten by
every `workflow.*` write and by an initiative change, and `workflow.read` and
`workflow.publish` evaluate the gates afresh rather than trusting the rows.
Never stored as a user-set boolean. Each gate has a practice level
(`gates.1` to `gates.6`).

| Gate | Green when | Default level |
|---|---|---|
| 1 | Every goal in the cycle has a non-empty title and a `champion_id`, and a `reviewer_id` where the practice requires reviewers | Block |
| 2 | Every goal has at least one key result, and no objective or key result check set to block fails | Block |
| 3 | Every goal has a parent pointer, a non-empty `contribution_statement` or a `standalone_reason` | Warn |
| 4 | Every `key_result_dependencies` row is `confirmed`, has a `risk_owner_id` or has an `escalated_to_id` | Warn |
| 5 | No key result or initiative serving a committed OKR has `capacity = 'exceeds'`, and a `cycle_capacity_notes` row with non-empty `cuts` exists | Warn |
| 6 | `publication_deadline` is set and falls before `starts_on` | Off |

A gate that cannot evaluate its input is reported as not evaluable, which holds
publication just as a red gate does when the gate is set to block. That is the
correct failure direction: a gate that cannot evaluate must not pass.

**Given** a cycle with one key result whose dependency is neither confirmed nor
risk-owned, **when** the facilitator publishes, **then** gate 4 is red and the
response names that key result. Gate 4 is at warn by default, so the set
publishes and the response lists gate 4 among the warned gates; the write is
refused only where the workspace sets gate 4 to block.

### 3.6 Rhythm settings

One row per workspace holding the METHOD.md §11 registry deviations and the
terminology labels, and since Phase 9 the §12 practice settings and profile.

| Field | Rule |
|---|---|
| `overrides jsonb` | Sparse. Only keys that deviate from the canon default. Validated against the registry schema in `packages/method` on write, rejecting unknown keys and out-of-range values |
| `labels jsonb` | Terminology overrides (for example "Objective" to "Ambition"). Sparse, validated against a fixed key set |
| Resolution | `resolveThresholds(workspaceOverrides)` in `packages/method` returns the full parameter set. Every engine takes the resolved set as an argument. No engine reads a database or a global |
| Effect | Immediate. No restart, no cache with a lifetime. Reads resolve per request |

**Given** a workspace that overrides the staleness grace to 5 days, **when** a
goal is 4 days past its due date, **then** it does not read `outdated`, and
changing the override back to 3 makes it read `outdated` on the next render
with no restart.

### 3.7 The cycle workspace surface

Added in P3-T03. UIUX-PLAN.md §4 S-04 in three regions, at `/cycle`.

| Region | Holds | Source |
|---|---|---|
| Left rail | The eight phases, each with a mark, the §2.2 output it produces, and a bar on the one being viewed | `workflow.read`'s `phases`, and `PHASE_GUIDANCE` for the output |
| Centre | The viewed phase's work, what is still needed, and what cannot be checked yet | `workflow.read` |
| Right rail | The phase's key output, the §9 guidance, and the §2.1 mode note | `packages/method/src/guidance.ts` |

Two phase numbers, kept apart. `cycles.phase` is where the facilitator says the
work is, and it drives the strip and the default view. `?phase=` is what the
reader is looking at. Reading one is never a claim about the other.

**Facilitator guidance is data in `packages/method`, not text in a component.**
METHOD.md is the only source of OKR practice, so a rail that wrote its own tips
would be a second one. §9's guidance is stored split at its own sentence
boundaries: joining a phase's sentences with ". " reproduces the document's cell,
which is what the P4-T01 conformance suite compares.

**The mockup's per-phase percentage is a count here.** `02-cycle-workspace` shows
"57%" on the current phase. The rail shows "1 of 10" over the same bar, because a
facilitator can act on a count and cannot act on a rounded share.

**The strip appears only when all three hold**: a cycle exists, its status is
`planning`, and a `publication_deadline` is set. It also stays hidden where the
practice hides the phases (`phases.enforcement` at `hidden`). §3 calls it a countdown, and a
countdown with no target is decoration. Its blocking line is the first reason
with a count of the rest; the panel on the page lists them all.

**Given** a quarterly cycle in planning with a deadline nineteen days out and no
sponsor named, **when** any authenticated page renders, **then** the strip reads
the phase, the first blocking reason, and nineteen days to publish, and it
disappears once the set is published.

**Which cycle is open, and both horizons** (completeness review M-06). Until
M-06 the page read the current quarter and nothing else, so an annual cycle
could exist and never be opened, and the create control could only make a
quarter.

| Address | Opens |
|---|---|
| `/cycle?cycle=<id>` | That cycle, in whichever mode it is. The Work Map has linked this way since P6-G11 |
| `/cycle?mode=annual` | The annual cycle containing today, else the soonest ahead, else the most recent behind |
| `/cycle` | The same for the quarterly horizon. Every other screen links here |

| Part | Rule |
|---|---|
| Header | S-04's mode toggle (Quarterly, Annual) where a chip used to name the mode, and a picker of every cycle in the chosen horizon when there is more than one. Planning happens before a period starts (§2.4), which is when the cycle being planned is not the one containing today |
| Links inside the screen | A cycle opened by id or through the annual horizon travels with every phase link and every gate remedy that points back at `/cycle`. The quarter keeps the short address |
| Create | Makes a cycle in the horizon being read, then opens it. The empty annual horizon says what the annual cycle holds and offers the create to a member with full access |
| Phase 6 calibration | §7.6's own sentences from `packages/method`, which `pnpm method:check` compares word for word, and a calibration recorded before P9-T13-c-b, shown read-only. The form that made one is gone: METHOD v2 retired the once-a-cycle calibration (migration 0118), and a target now moves under §2.9's rule. 0.11.0 stops showing the old record (awaiting design approval, [adaptable-practice.md](adaptable-practice.md) §3.1) |

**Given** a workspace with only its provisioned quarter, **when** a member with
full access opens the annual horizon, enters a day in this year and presses
Create, **then** the annual cycle for this year exists at phase 0 and the page
opens it, and phase 4 in the rail stays on that cycle.

Until P9-T13-c-b retired it: **given** an open cycle with no calibration,
**when** a member with full access recorded one with its reason on phase 6,
**then** the reason, its author and its date replaced the form, and a second
attempt through the action was refused in words.

## 4. Goals

### 4.1 Fields that carry a rule

TECHNICAL-PLAN.md §4.4 holds the full column list. These are the ones with
behaviour attached.

| Field | Rule |
|---|---|
| `champion_id` | Required. Exactly one member, never a team (METHOD.md §2.5) |
| `reviewer_id` | Optional by default; required only where the practice requires reviewers (`reviewer`). Warned when equal to the champion, never refused: a one-person team has no other option. The warning is derived from the two ids on screen, not stored and not a quality check: the drafting form says it as the two are chosen, and the goal's page, its drafting card, its row on the OKRs list and its drawer say it while it holds |
| `level` | `company` / `department` / `team` / `individual`. Drives the level-skip and anchor rules |
| `owner_kind` | `workspace` / `space` / `member`, with exactly one of `space_id` / `member_id` set to match |
| `cycle_id` or `timeframe` | Exactly one. A goal with neither fails OBJ-3 |
| `weight` | Numeric, default 1, 0 to 100 (`WEIGHT_MIN` and `WEIGHT_MAX` in `packages/method`). An action refuses a weight outside the range ([guided-inputs.md](guided-inputs.md) §4.8); the service and both importers clamp it, for a row that reaches the table another way. 0 means tracked but not counted |
| `parent_goal_id` / `parent_key_result_id` | At most one of the two. Cycles rejected |
| `contribution_statement` | Required to pass gate 3 when there is no parent |
| `progress_pct`, `health` | Derived columns, written only by the recompute, which runs inside the writing transaction |

`health` is an enum with eight values: `pending`, `on_track`, `caution`,
`off_track`, `outdated`, `achieved`, `missed`, `abandoned`. The last three are
the closed outcomes, so a closed goal never has to borrow a live status.

### 4.2 The single-parent invariant

| Rule | Enforcement |
|---|---|
| At most one parent pointer | Check constraint: `num_nonnulls(parent_goal_id, parent_key_result_id) <= 1` |
| No cycles | The write action walks upward from the proposed parent before committing, and refuses when it reaches the goal itself. Depth-limited to guard against pre-existing corruption from an import |
| A parent must be visible to the writer | Resolved through the access getter, so an invisible parent reads as not found rather than as a permission error |
| Cross-cycle parents are allowed | A quarterly goal aligning to an annual key result is the normal case |

**Given** goal A whose parent is goal B, **when** an editor sets B's parent to
A, **then** the write is refused with "that would make the alignment circular",
and A's parent is unchanged.

### 4.3 The close and reopen lifecycle

```
              ┌──────── close (requires outcome) ────────┐
              │                                          ▼
      ┌──── open ◄───────────── reopen ──────────────  closed
      │       ▲                                          │
      └── edit┘                                          └── retrospective kept
```

| Transition | Requires | Produces |
|---|---|---|
| close | `success_status` of `achieved`, `missed` or `abandoned`, a `close_decision` of `achieved` / `keep` / `modify` / `defer` / `abandon`, and a non-empty retrospective body | `closed_at`, `closed_by_id`, a `goal_retrospectives` row, an audit event, health equal to the `success_status` |
| reopen | Nothing beyond edit access | Clears `closed_at`, `success_status`, `close_decision`. **Keeps** the retrospective. Health recomputes from the check-in cascade |

**Given** an open goal with two key results, **when** the champion closes it
without an outcome, **then** the write is refused naming the missing outcome.
**When** they close it as `achieved` with a decision and a retrospective body,
**then** the goal reads `achieved`, a retrospective row exists, and an audit
event records who closed it.

**Given** that closed goal, **when** it is reopened, **then** `success_status`
and `close_decision` are null, the retrospective row still exists, and health
reads whatever the latest published check-in says, or `pending` if there is
none.

### 4.4 Champion and reviewer reassignment

Both are access-bearing roles, so a reassignment is a rebind, not a column
update.

| Step | Detail |
|---|---|
| 1 | Remove the tagged binding for the outgoing member on this goal's context |
| 2 | Add the tagged binding for the incoming member |
| 3 | Update the column |
| 4 | Reassign every pending obligation of that role on this goal to the incoming member |
| 5 | Audit event naming both members and the role |

All five in one transaction through the Operation pipeline. A reviewer change
never retroactively creates an obligation for a check-in published before the
change: the review inbox reads the reviewer as of the check-in's publication.

**How that is stored, settled at P3-T08.** This section originally said the
reassignment "records its own timestamp", implying a column on the goal and a
comparison against `published_at`. That cannot satisfy both halves of this
section at once. A timestamp makes step 4 impossible, because a new reviewer
would see nothing published before their appointment, including the open loop
they are supposed to inherit; and it fails this section's own acceptance
criterion below, which expects them to owe exactly one.

So the reviewer of record lives on the check-in, as
`check_ins.reviewer_member_id`, stamped at publication. The two rules then act
on different rows and neither has to be weakened:

| Row | On reassignment |
|---|---|
| Published, unacknowledged | Moves to the incoming reviewer. This is step 4 |
| Published, acknowledged | Untouched. It keeps the member who actually closed it |
| Draft | Null, and stays null. Publication is what creates the obligation |

`goals.reviewer_id` remains the answer to "who reviews this goal", and it is no
longer the answer to "who owes this acknowledgement". Only the second question
decides what appears in an inbox, and only the check-in can answer it.

**Given** a goal whose reviewer has one unacknowledged check-in from today and
one from last month, already acknowledged, **when** the reviewer is replaced,
**then** the new reviewer owes exactly the one open acknowledgement, the old
reviewer owes none, and the acknowledged one is untouched.

### 4.5 Moving a goal between cycles

| Rule | Detail |
|---|---|
| Allowed while the target cycle is `planning` or `active` | A closed cycle refuses the move |
| Check-in history moves with the goal | History belongs to the goal, not the cycle |
| Prior-cycle scores do not move | `cycle_prior_scores` is a record of a scoring event in that cycle |
| Both cycles' alignment scores recompute | In the same transaction, not through the outbox. The gates are evaluated afresh whenever the cycle's workflow is read |

## 5. Key results

### 5.1 Fields that carry a rule

| Field | Rule |
|---|---|
| `direction` | `increase` / `reduce` / `maintain` / `move`. KR-7 fails only when a metric key result has none and none can be derived from its baseline and target |
| `indicator_type` | `leading` / `lagging`. Required. KR-4, at info by default, notes a set that is all leading or all lagging |
| `baseline_value`, `target_value` | The baseline is asked of a metric and a maintain key result; the target may wait, and KR-3 fails until it is set. A milestone or a baseline key result is stored 0 to 1. Equal values score 0, which is intentional and visible |
| `current_value` | Defaults to `baseline_value` on create, so progress starts at 0 rather than undefined |
| `weight` | Same domain and clamping as a goal's |
| `kpi_id` | Optional. When set, `current_value` and progress are read from the KPI and manual value entry is refused |
| `capacity` | `fits` / `tight` / `exceeds`. Gate 5 reads it |
| `progress_pct`, `forecast`, `score` | Derived. `score` is written only through a quarterly review session (`sessions.scoreKeyResult`) |
| `carry_forward` | Set at close. Feeds the next cycle's issue list at impact 4 (§11) |

### 5.2 The value history

Every change to `current_value` writes a `key_result_values` row. There is no
path that updates the current value without one.

| `source` | Written by |
|---|---|
| `manual` | Direct edit on the key result |
| `check_in` | Publication, carrying `check_in_id` |
| `kpi` | The KPI cascade, when a linked KPI's achievement changes |
| `import` | The importer |
| `agent` | An applied agent proposal |

**Given** a key result at 40 with three history rows, **when** a check-in
publishes it at 55, **then** a fourth row exists with `source = 'check_in'`,
its `check_in_id` set, and the sparkline shows four points.

### 5.3 KPI-linked key results

| Rule | Detail |
|---|---|
| Manual value entry is refused | The value has one source of truth |
| Progress runs from the key result's own baseline to its own target | Decision D-4. The current value is the KPI's real reading, not the recovery projection |
| Unlinking freezes the last value | The key result keeps the value it had, as a manual value, and a history row records the unlink |
| A KPI update cascades to every linked key result | In the writing Operation, then into the goal recompute. Not through the outbox, which no relay drains yet (completeness review M-07). A closed goal is left as it was closed |
| Linking after creation | `goals.linkKpi`, on a key result that reads no KPI yet, on a goal that is not closed. The key result takes the KPI's latest reading as a `kpi` history row |

## 6. Check-ins

### 6.1 The state machine

```
   draft ──publish──► published ──acknowledge──► published, acknowledged
     │                    │
   delete               edit (inside the window, re-snapshots)
     │                    │
     ▼                  delete (rolls the goal's pointers back)
   gone
```

| State | Emits activity | Emits notifications | Advances the cadence | Writes values |
|---|---|---|---|---|
| `draft` | No | No | No | No |
| `published` | Yes | Yes | Yes | Yes |

A draft is completely silent. Not "quiet", not "batched": no activity row, no
notification row, no outbox side effect, no cadence movement, no value history.

### 6.2 Publication

One transaction, in this order:

| Step | Detail |
|---|---|
| 1 | Refuse without a non-empty narrative, a status, and a confidence |
| 2 | Write a `key_result_values` row per key result whose value the composer changed, with `source = 'check_in'` |
| 3 | Stamp `snapshot` from every key result's live state, after those values landed |
| 4 | Set `goals.last_check_in_id` and recompute `progress_pct` and `health` |
| 5 | Advance `goals.next_check_in_at` through the cadence engine |
| 6 | Create the reviewer's acknowledgement obligation, where the goal has a reviewer and the practice has not turned reviewers off |
| 7 | Activity row, audit row, one outbox row for notification fan-out |

The snapshot is immutable and holds, per key result: identifier, value,
previous value, progress percentage, confidence, previous confidence. Immutable
means the column is never updated in place. An edit inside the window writes a
**new** snapshot and keeps the old one in the check-in's own history, so the
difference a reviewer already read cannot change under them.

### 6.3 The edit window

Decision D-6. The window closes on whichever comes first:

| Closing event | Reason |
|---|---|
| A newer check-in is published on the same goal | The period has moved on |
| `next_check_in_at` passes | The check-in now describes a finished period |

An edit inside the window re-snapshots and recomputes. An edit after it is
refused with the reason and a suggestion to post a new check-in.

### 6.4 Deletion

Deleting the latest published check-in must leave the goal exactly as it was
before that check-in.

| Restored | How |
|---|---|
| `last_check_in_id` | The previous published check-in, or null |
| `next_check_in_at` | Recomputed from the previous check-in's publication, or from the goal's creation |
| Key result values | The rows written by this check-in are soft-deleted, and each key result's `current_value` returns to the previous history row's value |
| Health and progress | Recomputed from what is left |
| The obligation | The acknowledgement obligation disappears |

Deleting a check-in that is not the latest leaves pointers alone and only
removes its own rows.

**Given** a goal whose latest check-in moved a key result from 40 to 55 and
advanced the due date to next Monday, **when** that check-in is deleted,
**then** the key result reads 40 again, the due date is back to the previous
Monday, health reads whatever the check-in before it said, and the reviewer no
longer owes an acknowledgement.

### 6.5 Acknowledgement

| Rule | Detail |
|---|---|
| Only the reviewer of record may acknowledge | Or whoever stands in for them while they are on leave. Anyone else, including an admin, is refused. An admin who wants to close the loop reassigns the reviewer first, which is audited |
| Idempotent | Acknowledging twice is a no-op, not an error |
| A published check-in awaiting acknowledgement is a first-class state | Derived from `acknowledged_at is null`, per REQUIREMENTS.md §51 |
| Acknowledgement never changes health | It closes a loop. It is not a second opinion on the status |
| One per goal (METHOD.md §2.5) | Acknowledging a check-in also stamps every earlier published, unacknowledged check-in on the same goal, with the same member and instant. The review inbox and the acknowledgement ladder read only the latest published check-in per goal, so a backlog left behind an acknowledged one is not a debt |
| Nothing owed after close | A closed goal, or a goal whose cycle is closed, has no acknowledgement obligation and no acknowledgement nudge |

**Given** a goal with three published check-ins nobody acknowledged, **when**
the reviewer opens Review, **then** there is one row, for the latest, saying it
covers two earlier ones; **and when** they acknowledge it, **then** all three
carry their acknowledgement and the row is gone.

### 6.6 Confidence votes

| Rule | Detail |
|---|---|
| Private until revealed | A vote is readable only by its author until `revealed_at` is set |
| The reveal is one write | A single transaction stamps `revealed_at` on every vote in the set, so no client can see a partial reveal |
| The team average is computed after the reveal | Before it, only the response count is visible |
| A vote is not a check-in | Votes never move health, progress or the cadence |

**Given** four members who have voted privately on a key result, **when** three
of them load the page before the reveal, **then** each sees only their own
number and the count 4. **When** the coordinator reveals, **then** every
connected client sees the same four numbers and the same average.

## 7. The recompute and invalidation map

Derived values are recomputed inside the writing transaction, not by a job the
outbox drives, because no relay host drains such a job yet
(`packages/core/src/scoring/recompute.ts`). `recomputeForGoal` and
`recomputeForCycle` are the entry points (TECHNICAL-PLAN.md §6.2).

| Write | Invalidates |
|---|---|
| Key result value | Its goal, then every ancestor goal upward |
| Key result weight, direction, baseline, target | Same |
| Check-in published, edited or deleted | Its goal's progress, health and next due date, then every ancestor |
| Goal weight or parent pointer | The old parent's subtree and the new parent's subtree, plus the alignment score for the scope |
| Goal closed or reopened | The goal's health, then every ancestor's progress |
| Staleness sweep | Health only, of the goals it touched |
| KPI record | Every calculated KPI downstream, then every linked key result, then their goals upward |
| Rhythm settings | Nothing stored. Thresholds resolve per read |
| Space membership | No derived value. Access only |

Every fan-out is idempotent and safe to replay, so the same function can move
behind the at-least-once outbox once a relay host drains it.

## 8. Settings this phase adds

**Corrected 2026-08-11, at the start of P3-T01.** The first draft of this
section proposed four settings that TECHNICAL-PLAN.md §4.14 already answers, and
§4.14 is the higher authority. The corrections are recorded rather than quietly
applied, because the section was approved in its wrong form:

| First drafted | Actually | Why |
|---|---|---|
| A `spaces.default_space_name` setting defaulting to "General" | **No setting.** The default space is named after the workspace, with the first member as its manager, who covers the coordinator's duties until one is named | §4.14's provisioning-defaults table says exactly that. A setting would be a second answer to a question already answered |
| `goals.default_check_in_frequency` and `goals.check_in_anchor_day` as workspace settings | **§11 registry parameters in `rhythm_settings`** | §4.14 routes "frequency, anchor day, grace, clocks, ladders, bands, corridors, caps, boundaries and timings" to `rhythm_settings`. They are in §11 already, so they were never §4.14's to hold |
| A `cycles.cadence` workspace setting, and a `cycles.auto_generate` toggle | **Neither.** Cadence is a column on the cycle. Generation reads the most recent cycle's cadence, falling back to `quarterly` when a workspace has none. Narrowed at M-06 to the most recent quarterly-mode cycle, see §3.3 | §11 holds no cadence parameter and §4.14 holds no cycle settings. Inventing one would put the same fact in two places. A generation toggle is a setting nobody asked for |
| A `kpis.weekly_period_start` setting | **No setting.** Monday, fixed | Decision D-12 already says KPI periods are calendar buckets. A fixed value is not a setting |

What is actually left, then, is one entry:

| Key | Scope | Default | Added at |
|---|---|---|---|
| `demoEnabled` | Workspace | false | P3-T17 |

Everything else Phase 3 needs is already answered: by §4.14's existing entries
(the workspace timezone every date is read in), by §11's registry (every
threshold, band, corridor, ladder and cap), or by a column on the row itself.

Every numeric threshold, band, corridor and penalty is **not** a §4.14 setting.
Those live in the METHOD.md §11 registry, resolved through `packages/method`. A
threshold appearing in the settings map would be a bug.

`spaces.settings` exists as a column from P3-T01 and starts empty. §4.14 gives it
three future contents, each arriving with its own feature: team voting opt-in
(P3-T07), the strictness override (Phase 4), and space defaults. There is no
space visibility or privacy concept: §4.14 does not name one, so every space is
discoverable by every human member of the workspace, which is what makes "join
and leave" mean anything.

## 9. Acceptance criteria for this gate

**Given** this document and the four engine documents, **when** the human
reviews the golden-master matrices line by line, **then** every decision in the
register above is either approved or answered differently, and the answer is
recorded here before P3-T01 starts.

**Given** an approved gate, **when** P3-T05, P3-T06, P3-T09 and P3-T13 run
their suites, **then** they load the matrices from these documents directly
through `loadGoldenTable`, so a change to a matrix breaks the build rather than
drifting away from it.

## 10. Moving a cycle to closing (release 0.7.0, O2)

Status: approved by Akmal on 9 November 2026 ("design approved"), Q1 yes, and built at release 0.7.0 (plan O2).

**Settled while building.** C7 broke a replay: the Northwind year writes its dated story at today's clock, so a quarter it made and then published had already ended, came out `closing`, and C6 refused the publish. `cycles.create` takes an optional `asOf`, the local date to create the cycle as of, and the year seed passes the date of the event it is writing. Without it, today in the workspace's timezone, as designed. The importer, which publishes nothing, needs none.

### 10.1 What exists

| Piece | Where | Today |
|---|---|---|
| The status column | `packages/db/src/schema/cycles.ts:38-43`; the check in `packages/db/migrations/0020_cycles_and_rhythm.sql:90` | Allows `closing`. Nothing writes it |
| Creating a named cycle | `packages/core/src/cycles/service.ts:325` (`createCycleInTx`) | Always `planning`, even for a period that has ended. The FlowyTeam importer makes every historic cycle this way (`packages/importer/src/flowyteam/mappers/organisation.ts:397`) |
| Creating the current cycle | `packages/core/src/cycles/service.ts:171` (`ensureCurrentCycleInTx`) | Calls `statusForDate`, but only for the period holding today, so it can only answer `planning` |
| `statusForDate` | `packages/core/src/cycles/generation.ts:222-235` | Answers `closing` once today is past `ends_on`. Never `closed`, on purpose |
| Publication | `packages/core/src/actions/cycle-workflow.ts:1458` | Writes `active` and phase 6. Refuses only a set already published (`:1369`) |
| The close | `packages/core/src/cycles/archive.ts:943-1031` (`closeCycleInTx`) | From any status but `closed`, once phase 7 passes. Writes `closed` and phase 7. Checks no date |
| Moving a goal in | `packages/core/src/actions/goals.ts:2095` | Already refuses a `closing` or `closed` cycle |
| The `cycle.closing` nudge | `packages/method/src/countdown.ts:108`, `packages/core/src/nudges/rituals.ts:338` | Daily once the end has passed, for `active` and `closing`. A `planning` cycle past its end is silent |
| The staleness sweep | `packages/core/src/nudges/run.ts:267-274`, `packages/core/src/bin/sweep-staleness.ts` | Runs inside the Champion's daily run, so a sandboxed Champion commits nothing |
| The scheduler host | `apps/web/lib/scheduler.ts:270` (`SCHEDULED_RUNS`), `:521` (`runOne`) | Runs agent cadences and housekeeping per workspace as the `system` principal |

So `closing` is a state the schema, the action output (`packages/core/src/actions/cycles.ts:91`) and the nudge all expect, and nothing produces.

### 10.2 Decisions

| # | Decision | Why |
|---|---|---|
| C1 | **The date moves it.** A per-workspace scheduled run, `cycles.sweepEnded`, moves every `active` cycle, and every `planning` one unless Q1 says otherwise, for which `statusForDate` answers `closing`. Hourly, at a minute no other run uses | `statusForDate` already holds the rule, so the sweep calls it rather than restating it. Hourly with an idempotent check is how every local-date job on this host works (`packages/agents/src/schedule.ts:44-62`), so a cycle moves within the hour after the workspace's own midnight |
| C2 | It runs as the `system` principal through `runOperation`, like `cadence.sweepStaleness`. Not an agent run and not a registry action | A date passing is a fact, not a proposal, so it neither waits in the review queue nor is held by a sandboxed Champion. The Champion's bindings are on named spaces and a cycle is workspace-wide (least privilege). Like `audit.chain`, nobody calls it, so it stays off REST, the command line and the agent catalogue |
| C3 | One update, one activity (`cycle.closing_started`, `by: "date"`) and one audit row per cycle moved, in one transaction. A workspace with nothing due writes nothing | The trail says when and why a cycle changed state. A pass that changed nothing records nothing, as `support.sweepExpired` does |
| C4 | **The facilitator can start it early.** A new write action, `cycles.setClosing { cycleId, closing }`, at `full` access like `cycles.update` and `cycles.close`. `true` moves `planning` or `active` to `closing`. `false` moves it back to `active` when published, else `planning`, and is refused once `ends_on` has passed | METHOD.md §8 holds the quarterly review about two weeks before the cycle ends, and §2.4 grades the ending quarter then. A team that has started its review can say so. Undoing is allowed only while the date would not move it straight back |
| C5 | Entering `closing` moves the phase pointer to 7. Undoing moves it to 6 when published, else leaves it | Publication already moves it to 6 and the close to 7 (§3.2). The page opens on Review and learn, where the close control is. The pointer still gates nothing |
| C6 | **`closing` permits what `active` permits, with two refusals**: publication (`workflow.publish`: "This cycle has ended or is closing. Score it and close it instead of publishing it."), and moving a goal in, which is refused today | The close is the only thing that freezes a cycle (§3.2). Final readings and scores are entered after the end date, so refusing writes would block the review. New objectives stay allowed: METHOD.md §2.9 never refuses writing for planning reasons by default, and the importer writes historic objectives into ended cycles |
| C7 | `cycles.create` writes `statusForDate(period, today, false)`, with pointer 7 for `closing` and the current rule otherwise | The plan row's finding. A quarter that is over read as "being planned" |
| C8 | **No migration.** The check has allowed `closing` since 0020, and activity kinds are a catalogue in code | Nothing in the schema changes |
| C9 | Ended cycles that exist at upgrade move on the first sweep after it, through the same run. No data change | It is the ordinary rule meeting old rows, with an audit row each, and it is idempotent |
| C10 | `pnpm cadence:sweep` also moves ended cycles, for `OPENOKR_SCHEDULER=off`, and prints both counts | One command for the two date sweeps rather than a second command of the same shape |

### 10.3 Against METHOD.md

| METHOD.md | Here |
|---|---|
| §2.2: "Phase 6 runs through the cycle. Phase 7 closes it" | `active` is phase 6's state and `closing` is phase 7's. C5 keeps the pointer in step |
| §2.3 phase 7: every key result scored and the retrospective written | Still the only condition on the close. `closing` adds none and removes none |
| §2.4 and §8: the review about two weeks before the end | C4. Nothing makes a team start early |
| §8.9: at close, the product feeds the next cycle | Unchanged. The feed happens at `closed`, never at `closing` |

METHOD.md does not name `closing` and needs no change. AI-NATIVE-PLAN §6.4's `cycle.closing` ("the cycle ends unscored") keeps firing as today.

### 10.4 Open question

**Q1. Does a cycle that was never published move to `closing` when its end passes?** `statusForDate` says yes. A workspace that hides the phases never publishes, so its cycles stay `planning` for good today. Moving them means a named sponsor or facilitator starts getting the daily `cycle.closing` nudge for that cycle, which they do not get now. Proposed: **yes**, because a status that means "being planned" about a finished quarter is wrong, and the nudge reaches only somebody named to run the cycle. The alternative is to move only `active` cycles and leave the rest as they are.

### 10.5 Acceptance criteria

- Given an `active` quarterly cycle ending 31 March in `Asia/Jakarta`, when the sweep runs at 23:30 local on 31 March, then it stays `active`; when it runs at 00:30 on 1 April, then it is `closing` at phase 7, with one `cycle.closing_started` activity and one audit row.
- Given the same cycle already `closing`, when the sweep runs again, then nothing is written.
- Given a `closed` cycle whose end has passed, when the sweep runs, then it stays `closed`.
- Given an `active` cycle ending in 14 days, when a member with `full` access calls `cycles.setClosing` with `true`, then it is `closing`; with `false` the next day, then it is `active` at phase 6.
- Given a `closing` cycle whose end has passed, when `cycles.setClosing` is called with `false`, then it is refused, naming the end date.
- Given a `closing` cycle, when a member publishes a check-in, edits a key result, creates an objective or scores a key result, then each succeeds.
- Given a `closing` cycle that was never published, when `workflow.publish` is called, then it is refused.
- Given a `closing` cycle with phase 7 complete, when `cycles.close` is called, then it is `closed` and feeds the next cycle, as today.
- Given today is 9 November 2026, when `cycles.create` makes Q1 2026, then it is `closing` at phase 7; Q1 2027 is `planning`.
- Given an instance with `OPENOKR_SCHEDULER=off`, when `pnpm cadence:sweep` runs, then ended cycles move and the output names both counts.

### 10.6 Tests

| Kind | File | Covers |
|---|---|---|
| Unit | `packages/core/test/cycles.test.ts` (existing) | `cycles.create` for a past, current and future period |
| Integration | `packages/core/test/cycle-closing.test.ts` (new) | The sweep across a timezone boundary, idempotence, `closed` untouched, audit and activity rows, `cycles.setClosing` both ways and its refusal, publish refused |
| Integration | `packages/core/test/cycle-close.test.ts` (existing) | The close from `closing` |
| Unit | `apps/web/test/scheduler.test.ts` (existing) | `cycles.sweepEnded` has a cron and a worker |
| Browser | `e2e/s04-cycle-closing.spec.ts` (new) | The Closing chip, starting and undoing it on phase 7 |

### 10.7 Documents changed in the same change

- This section, and §3.2's "Entered by" column, which gains `cycles.setClosing`.
- UIUX-PLAN S-04: a status chip in the header, and on phase 7 a "Start closing" control, its undo while the end has not passed, and one line saying the cycle has ended and what the close still needs.
- TECHNICAL-PLAN §4.3 (`cycles`): who writes each status.
- AI-NATIVE-PLAN §6.4 only if Q1's answer changes who hears `cycle.closing`.
- CLAUDE.md and `docs/runbooks/upgrade.md`, "0.6 to 0.7": `pnpm cadence:sweep` moves ended cycles too; the first sweep after the upgrade moves every ended, unclosed cycle to `closing` and writes an audit row for each.
- `packages/ui/src/i18n/messages/en.json` and `ms.json`: the chip, the control and the refusal.
- The contract artifacts, regenerated for `cycles.setClosing`, and its toolset in `packages/core/src/api/mcp/toolset-data.ts`.

### 10.8 What this does not do

- No automatic close. Closing stays a person's act behind phase 7 (`statusForDate` never answers `closed`).
- No change to which nudges fire, apart from Q1.
- No refusal of check-ins, edits or new objectives in a `closing` cycle.
- No change to METHOD.md or the §11 registry.
