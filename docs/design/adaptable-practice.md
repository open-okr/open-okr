# Adaptable practice

How OpenOKR lets an organisation adapt the OKR practice: which rules are settings, what each setting does, and the defaults a fresh workspace runs on.

| | |
|---|---|
| Asked for | Let an organisation run its own flavour of OKRs: hard locks become settings an admin can adjust, each with the recommended default |
| Rests on | A review of every METHOD.md rule against public OKR practice; the sources are METHOD.md §13 |
| Approved practice text | [METHOD.md](../specification/METHOD.md) since P9-T21. Until then it was held in `p9-t00-method-v2.md`, deleted once every section had landed |
| Companion design | [okr-writing.md](okr-writing.md), the list and diagram views with inline editing |
| Decisions already made | Akmal, 1 October 2026: writing at any time by default, admin can restrict it; only structural publish checks block by default; committed and aspirational OKRs by default; Akmal's direction wins over [okr-entry-points.md](okr-entry-points.md) §2 ("keep every gate") |

---

## 1. What changes, in one table

| Today | After Phase 9 | Default |
|---|---|---|
| Nobody can create an objective or key result until phases 0 to 3 are complete, but only on the cycle screen: the API, CLI and copilot skip the check | One policy decides every practice refusal, for every caller | Anybody who can edit a space writes at any time |
| Six publish gates, "always hard" | Each check and each gate is block, warn or off | Structural defects block; quality warns; gate 6 off |
| A reviewer on every goal, required by the database | Off, optional or required | Optional |
| One kind of OKR | Committed and aspirational | Both, new objectives aspirational |
| Key results must be numeric ranges | Metric, maintain, milestone, baseline | All four |
| One target calibration per cycle, as a note unconnected to target edits; targets editable silently any time | Every target change recorded with its history; easing one toward its baseline needs a reason | No count limit |
| Penalty-based alignment score, level skips flagged | Share of goals aligned or standing alone with a reason | Healthy at 90% |
| KPI health as a ratio to target | The KPI's own thresholds by target type, ratio only as fallback | Ratio fallback 90/70 |
| Escalation reaches the sponsor in 48 hours | Ladders stop at the coordinator; the sponsor reads the digest | Sponsor off |
| "Opinionated, not configurable" | Opinionated defaults, adaptable practice: five profiles and a practice settings screen | Recommended profile |

## 2. The architecture: one registry, one policy, one snapshot

The H-09 drafting lock (`refuseUnreadyDrafting` in [`goals.ts`](../../packages/core/src/actions/goals.ts), since removed) is the cautionary tale for the whole phase:
- **A judgement became a lock.** METHOD.md said the facilitator *can* refuse, and the code refused everyone.
- **It was added in one place.** It ran only when a caller passed `guided: true`, so the cycle screen refused while the API, the command line and the copilot did not.
- **Nothing could switch it off.**

The design prevents all three.

### 2.1 The practice registry, in `packages/method`

A pure registry beside the existing threshold registry ([`thresholds.ts`](../../packages/method/src/thresholds.ts)), in a new `practice.ts`.

```ts
export const PRACTICE = {
  "writing.when":           { label: "Who may write OKRs, and when", options: ["anytime", "planningWindow", "afterPhases"], default: "anytime" },
  "phases.enforcement":     { label: "Phase enforcement",            options: ["guided", "binding", "hidden"],               default: "guided" },
  "writing.midCycleAs":     { label: "New objectives mid-cycle start as", options: ["live", "ownerDraft", "reviewerApproval"], default: "live" },
  "reasons.easingTarget":   { label: "Reason when easing a target",  options: ["required", "optional"],                      default: "required" },
  "reviewer":               { label: "Reviewer per goal",            options: ["off", "optional", "required"],               default: "optional" },
  "checks.OBJ-1":           { label: "Check enforcement", item: "OBJ-1", options: ["asMethod", "block", "warn", "off"],   default: "asMethod" },
  "gates.3":                { label: "Publish gate enforcement", item: "Gate 3", options: ["block", "warn", "off"],        default: "warn" },
  // ... one entry per row of METHOD v2 §12.1, and per check, gate, level and key result kind
};

export const PROFILES: Record<ProfileKey, { label; for; practice: PracticeOverrides; thresholds: ThresholdOverrides }>;

export function resolvePractice(profile: string, overrides: unknown): ResolvedPractice;
```

**As built at P9-T01** ([`practice.ts`](../../packages/method/src/practice.ts)):
- **Every value is a word.** A number a profile sets, such as Radical Focus's one objective per team, is a §11 threshold, so a profile carries `practice` and `thresholds` separately.
- **`asMethod`** is a check's default: the level §4 gives it, which for KR-1, KR-3, KR-7 and the cycle checks is more than one level. Overrides are block, warn or off.
- **Storage.** `rhythm_settings.profile` names the profile and `rhythm_settings.practice` holds only the workspace's own changes. Resolution is defaults, then the profile, then the changes. Switching profile keeps the changes, and `differencesFromProfile` names the ones that now override the new profile, which `practice.applyProfile` returns and audits.
- **Profile thresholds are applied from P9-T05.** `cadence.checkInFrequency`, which Lightweight sets, has its own non-null column, so applying a profile's thresholds is a write the settings screen has to decide, not a layer at read time.
- **Strict mode, as built at P9-T03a.** It raises every check to block except one turned off. The §11 threshold `quality.coachStrictness` at `strict`, for the workspace or one space, still means the same, so the two cannot disagree and no workspace that chose strict before Phase 9 loses it. Retiring the threshold's `strict` needs a data change and one control on the settings screen, which is P9-T05's to decide.

**As built at P9-T05** ([`practice.ts`](../../packages/method/src/practice.ts), [`/admin/practice`](../../apps/web/app/admin/practice/page.tsx)):

| Decision | What was built | Why |
|---|---|---|
| A profile's thresholds | `switchProfile(current, to)` works out both halves of a switch. Practice is layered, so it only reports what moves. A threshold either profile names is written: one still at the old profile's value (or the canon's, if the old profile said nothing) follows the switch; one the workspace changed itself is kept and named. A value back at the canon is stored as nothing in `overrides`, and as the canon's value in a column | The same promise the practice makes, "this workspace's own changes are kept", held for the numbers too. One function serves the preview on the screen and the write in `practice.applyProfile`, so the two cannot disagree |
| Strict mode's one home | The practice's strict mode is the workspace's switch. The rhythm card's "Coach strictness" select is gone and links to the practice instead. Data change 0016 turns strict mode on for a workspace whose `coach_strictness` was `strict` and returns the column to `warn`. The column, and `rhythm.update`'s field, stay for a release, and `strict` in it still reads as strict mode for a workspace an older release writes to. A space's own strictness is unchanged | Two switches for one behaviour is two places to look, and turning strict mode off would have done nothing while the column still said strict. `advisory` and `warn` now mean the same thing, so neither is carried |
| Option words | Each setting carries `optionLabels` in §12.1's own words, and `pnpm method:check` compares them with the options column in both directions. A column may leave out only the default, which §12.1 names in the next column | The screen shows a choice to a person, and "planningWindow" is not a word. Keeping the words beside the options, under the conformance suite, means the screen and the document cannot drift |
| The screen | `/admin/practice`, between General and Rhythm in the admin navigation. A profile card with a preview, then one card per §12.1 group in the rhythm card's pattern: a form per card, a sticky header with its own save, "Unsaved", a toast, and "Reset to profile". A save sends only the settings that changed | The rhythm card's own lesson (P8-G11): a save ten screens from the field it commits is not a save anybody finds |
| The drafting refusal's heading | "This workspace's practice does not let a new objective be written here now", in place of "Drafting waits for the earlier phases" | The planning window refuses for a reason that is not a phase, and the heading sat above that reason |
| The profiles compared (November 2026) | `compareProfiles()` in [`profile-comparison.ts`](../../packages/method/src/profile-comparison.ts) returns one row per setting or threshold some profile sets differently from Recommended, with each profile's value in words. The profile card's "Compare profiles" opens it as a dialog, and METHOD.md §12.3 is the same table, which `pnpm method:check` compares cell by cell in both directions. Its test holds the rows to `switchProfile`. `practiceSettingName()` names a setting for the cards and the table alike. The page links to METHOD.md at the running release's tag | §12.2 listed four "differences" that were the defaults already, and nothing could notice, because the check compared the profile names alone. One function behind the screen, the document and the check means none of the three can say something the switch does not do. The tag rather than `main`, because `main` may describe practice this instance does not run |
| "Scoring", on or off, removed (November 2026) | The row is gone from §12.1 and the registry, and Lightweight's §12.2 line no longer says "Scoring on". A workspace that stored off reads as if it never had, because an unknown key is dropped on read, and the next save of any setting drops it from storage. Nothing else changed: no screen, engine or profile ever read it | It was declared at P9-T01 and never designed. METHOD.md did not say what off meant, so off changed nothing, and showing a switch that does nothing, now with a hint describing it, misleads the person who turns it. Every source the method cites scores at the close. Removing it also brings the count back to the twenty-five settings the README and the website name |
| Every setting explains itself (November 2026) | Each setting carries a `summary`, which METHOD.md §12.1's "What it decides" column holds word for word and `method:check` compares. `METHOD_SECTIONS` in [`sections.ts`](../../packages/method/src/sections.ts) holds METHOD.md's numbered headings, compared both ways, and `methodSectionAnchor()` turns a section into its anchor. The shared `MethodHint` in `packages/ui` shows a setting's summary, a profile's differences from Recommended, or a comparison row's reason, with a link to the exact section. A check's setting cites its own group, 4.1 to 4.4, rather than 4. "Sponsor in escalation ladders" cited 7.3, the blocker taxonomy, and now cites 11, where its ladder step is defined | A reader should understand the screen without opening METHOD.md. The sentence lives in METHOD.md and the package, compared, because a setting's meaning is practice. A link to the top of a long document is not a link to the answer, so each goes to its section, and a renamed heading fails the build |
- **One row was added to §12.1**: "Root causes at the review", as §8.4 or optional. The approved Lightweight profile makes root causes optional, and no setting existed to say so.

Every entry carries a Zod schema, a label, the METHOD.md section and a source line, exactly as a threshold does. The conformance suite gains one comparison: METHOD.md §12.1 against `PRACTICE`, in both directions, so a setting cannot exist in one and not the other.

**As built at P9-T07a-c**: the levels in use. `cycles.levels`, a column since P3-T01 that only its default and `cycles.update` ever wrote, is the record of the levels a cycle began with: it is written from the practice when the cycle is created, and a change to the practice's levels (an update or a profile) reaches only cycles that have not started, by the workspace's local date. `cycles.levelsInUse` answers what a cycle offers, its record plus any level an objective in it already has, and every level picker and the level filter read it. The policy refuses an objective at a level its cycle does not use, from every surface, citing that level's setting; an import is never refused. No migration was needed. P9-T14's snapshot at close records the practice in full; this keeps only what a running cycle has to keep before then.

### 2.2 One policy decides every practice refusal

A pure function, also in `packages/method` (`policy.ts`):

```ts
type Intent =
  | { kind: "objective.create"; cycle: CycleFacts; midCycle: boolean }
  | { kind: "keyResult.create"; cycle: CycleFacts; midCycle: boolean }
  | { kind: "target.change"; from: number; to: number; direction: Direction; reason?: string }
  | { kind: "objective.stop"; reason?: string }
  | { kind: "set.publish"; gates: GateResult[]; override?: string }
  | { kind: "draft.publish" | "draft.approve"; actorIsReviewer: boolean };

type Decision = {
  outcome: "allow" | "warn" | "block";
  rules: RuleKey[];            // every message cites a rule key, as today
  reasons: string[];           // plain sentences for the person
  createAs?: "live" | "draft" | "awaitingApproval";
};

export function decide(intent: Intent, practice: ResolvedPractice, t: ResolvedThresholds): Decision;
```

In `packages/core`, one helper wraps it:
- `requirePolicy(tx, { workspaceId, bulk }, intent)` loads the resolved practice inside the transaction, calls `decide`, and throws `OperationError("forbidden", reasons)` on block.
- Warnings are returned with the action result, so the interface shows them beside the work.

**As built at P9-T02** ([`policy.ts`](../../packages/method/src/policy.ts), [`practice/policy.ts`](../../packages/core/src/practice/policy.ts)):
- **Two intents so far**, `objective.create` and `keyResult.create`. Each later task adds the intents it governs: a target change at P9-T06, publishing at P9-T03b, drafts at P9-T13.
- **The phases are read only when the practice needs them** (`policyNeedsPhases`), because evaluating a cycle's workflow is a dozen queries. A caller that skips them under binding is refused loudly, never allowed quietly.
- **Drafting waits for phases 1 to 3, never phase 0**, because an annual OKR is what completes phase 0.
- **An import is not refused** (`bulk`): it records objectives somebody already wrote, and refusing history would lose data, which no setting may do (§2.5).
- **`workflow.read` returns the decision**, so the screen never offers a form the write would refuse.
- **The first cycle is inferred** when no earlier cycle of the same mode exists, in the workflow loader every surface reads.

**The rule that keeps it robust.** A source test lists every write action that creates, changes, publishes or closes an OKR and asserts that it calls `requirePolicy` or carries a written exemption. This is the same pattern as the trigger-emitter gate from H-11. The `guided` flag is deleted. A refusal for a practice reason anywhere else fails the build.

### 2.3 Enforcement levels, not new code paths

Checks keep returning pass, warn, fail or todo, as [`quality.ts`](../../packages/method/src/quality.ts) does today. One step is added after evaluation: `applyEnforcement(verdicts, practice)`.
- A check at **block** keeps its fails, and turns its warns into fails.
- A check at **warn** turns any fail into a warn.
- A check at **info** turns its fails and warns into notes, which count as a pass in the strength score (KR-4, KR-6 and the cycle checks outside binding phases, by default).
- A check at **off** is dropped.

The gates in [`workflow.ts`](../../packages/method/src/workflow.ts) `publishGates` read the enforced verdicts and their own level. Strict mode is "every check at block". The structural parts of OBJ-3, OBJ-4, KR-1 and KR-3 default to block; nothing that matches words does.

### 2.4 A cycle keeps the rules it was graded under

`cycles.practice_snapshot` (jsonb) records the resolved practice and every threshold, with the time it was taken, when a cycle closes, quality caps included, so a closed cycle's OKR-count warnings are as fixed as its score bands. Scorecards, portfolio verdicts and the diagnostic of a closed cycle read the snapshot, so changing a band next quarter never rewrites last quarter. Open cycles read the live settings.

### 2.5 Settings never destroy anything

| Change | What happens to existing data |
|---|---|
| A key result kind turned off | Existing ones keep working and scoring. Only creating new ones is hidden |
| Reviewer set to off | Existing reviewers stay on their goals and are simply not asked to acknowledge |
| Committed only, or aspirational only | Existing objectives keep their kind. Only the picker is hidden |
| A check or gate set to off | Its verdicts stop being computed. Nothing stored is deleted |
| Profile switched | Overrides are kept, and switching back restores them |

No setting can refuse a read or lose data. Every change is the audited action `practice.update`.

## 3. The data changes

All additive. Each new table gets `workspace_id` and its row-level security policy in the same migration. Renames and removals follow PLAN.md §5.1's two-release rule.

| Table | Change | Backfill (data-change runner) |
|---|---|---|
| `rhythm_settings` | `profile text not null default 'recommended'`, checked against the five profiles; `practice jsonb not null default '{}'`, checked to be an object (migration 0109, P9-T01) | None |
| `goals` | `kind text not null default 'aspirational'`, checked to `committed` or `aspirational` (migration 0113) | None; existing goals read aspirational |
| `goals` | `added_mid_cycle_at timestamptz` (migration 0115, P9-T13-a), `standalone_reason text`, `draft_state` (`draft`, `awaiting_approval`; null means it follows its cycle). **As built at P9-T13-b-b**, `draft_state` is text with a check constraint (migration 0117), as every other enumerated goal column is | None |
| `goals` | `reviewer_id` drops `not null` | None |
| `key_results` | `kind text not null default 'metric'`, checked to `metric`, `maintain`, `milestone` or `baseline`, and `done_at timestamptz` (migration 0114) | `maintain` where `direction = 'maintain'` (data change 0017) |
| `key_results` | `target_value` drops `not null` (migration 0116, P9-T13-b-a). Not in the original plan: §2.9's acceptance needs a metric key result saved before its target is known | None; every existing row has a target |
| `key_results` | `score_computed numeric`, `score_reason text` (migration 0120, P9-T14a) | `score_computed = score` where scored (data change 0018) |
| New `key_result_target_changes` | `workspace_id`, `key_result_id`, `from_value`, `to_value`, `baseline_value`, `eased`, `reason`, `actor_member_id`, `changed_at`, `mid_cycle` (migration 0112) | None |
| `cycles` | `practice_snapshot jsonb` (migration 0121, P9-T14b) | Closed cycles get today's canon. **As built, at read time rather than by backfill**: the canon is resolved by `packages/method`, which the data-change runner in `packages/db` does not reach, so a closed cycle with no snapshot reads the canon when it is read |
| `cycles` | `company_published_at timestamptz`, the first publish step (METHOD v2 §4.5, migration 0110). **Changed at P9-T03b** from a `teams_published_at` for the second step: `published_at` keeps meaning "the whole set is out" for every reader that relies on it, so a cycle published before the release needs no backfill | None |
| New `space_holidays` | `workspace_id`, `space_id`, `starts_on`, `ends_on`, `label` (migration 0131) | None |
| New `member_leave` (G-2) | `workspace_id`, `member_id`, `starts_on`, `ends_on`, `delegate_member_id` | None |
| Root causes | a ninth cause, "Other", stored by its key with its line in `detail`; `root_causes` gains `secondary_cause_key` (migration 0134) | None |
| Blocker-type enum | add `approach_not_working`, `other` (migration 0128) | None |
| Close-decision enum | add `achieved`, `defer` | None |
| `kpis` | `target_type`, `green_low`, `green_high`, `red_low`, `red_high`; aggregate enum adds `last`, `first` (migration 0125) | `target_type` from `direction` |
| `cycle_calibrations` | Stop writing in this release. The unique one-per-cycle index is dropped. The table is removed one release later. **Still read at 0.10.0**; 0.11.0 stops the read and 0.12.0 drops it (§3.1) | None |

DATABASE.md and the TECHNICAL-PLAN.md §7.2 importer mapping change in the same task as each migration. For FlowyTeam there is no key result type to map: corrected at P9-T12a, because neither its schema (`reference/flowyteam-okr-kpi-tasks-model.md`, "There is no KR 'type' enum") nor its API carries the `metric_type` this line once named. An imported key result is metric, or maintain where the importer already reads its equal baseline and target as one.

### 3.1 Retiring the cycle_calibrations read (0.11.0)

**Status: design approved by Agung on 4 December 2026, with R-Q2 a) and R-Q3 a); built the same day.** Row R1 of the [0.11.0 release plan](../plans/release-0.11.0.md) §3a, with Akmal's answer R-Q1 a) of §7.3 (3 December 2026): stop reading in 0.11.0, drop in 0.12.0. This design owns the table's retirement (the `cycle_calibrations` row of §3 above), so the section is here. [okr-core-domain.md](okr-core-domain.md) §3 owns the phase 6 screen and points here. CAL-6 as built: the contract publishes no field descriptions, so `pnpm gen:contract` shows no drift at all; the retirement is said in the source comment.

#### What is true at HEAD (`agung`, `d21197af`)

| Fact | Where |
|---|---|
| Nothing writes the table since P9-T13-c-b. Migration 0118 dropped its one-per-cycle index | `packages/db/migrations/0118_calibration_retired.sql` |
| `workflow.read` selects one row per cycle (reason, date, author name) and returns it as `calibration`, or `null` | `packages/core/src/actions/cycle-workflow.ts:581-598`, returned at `:718-723` |
| `calibration` is a nullable object in the output schema and a **required** key in the published contract | `cycle-workflow.ts:405-419`, `contract/openapi.json` (the `workflow.read` response) |
| S-11 phase 6 shows the reason, "Recorded by {name} on {date}" and the retired note when `calibration` is not null. The §7.6 sentences show either way | `apps/web/app/cycle/running-cadence.tsx:365-391`, `apps/web/app/cycle/page.tsx:888` |
| Archive policy: `decision: "export"` | `packages/core/src/portability/policy.ts:716-720` |
| Person export: "Calibration notes", by `author_member_id` | `packages/core/src/people/export.ts:174-178` |
| Drizzle: `cycleCalibrations`, `CycleCalibration`, exported by `packages/db` | `packages/db/src/schema/cycle-workflow.ts:237-266`, `packages/db/src/index.ts:258` |
| Old feed lines (`cycle.calibrated`) are activity rows with their own renderer. They do not read this table | `packages/core/src/activities/renderers.ts:593` |
| `portability-policy.test.ts` reads the live database, so a table that exists needs a policy entry. `people-export.test.ts` reads the Drizzle schema source | `packages/core/test/portability-policy.test.ts:63`, `packages/core/test/people-export.test.ts:15-21` |

#### What changes in 0.11.0

| Change | File |
|---|---|
| `workflow.read` stops the select. `calibration` stays in the output schema and is always `null`; its description says it is retired and goes in 0.12.0 (R-Q2) | `cycle-workflow.ts:405-419, 581-598, 718-723`; `pnpm gen:contract` (description only) |
| S-11 code unchanged. With `calibration` null the block shows the §7.6 sentences only | none |
| Archive policy: `export` becomes **`exclude`**, reason "Retired since 0.2.0, not read since 0.11.0; dropped in 0.12.0". The entry stays, because the table still exists | `policy.ts:716-720` |
| Person export: see R-Q3. Recommended: unchanged in 0.11.0 | `people/export.ts:174-178` |
| Drizzle: `cycleCalibrations` and `CycleCalibration` stay while the person export reads the table (R-Q3 a). Removed in 0.12.0 | `schema/cycle-workflow.ts`, `db/src/index.ts` |
| Specification: TECHNICAL-PLAN §4 row (`TECHNICAL-PLAN.md:120`), DATABASE.md (`:90`, `:299-302`), UIUX-PLAN S-11 ("the mid-cycle calibration record", `UIUX-PLAN.md:156`) say "not shown since 0.11.0, dropped in 0.12.0". The §7.2 "No legacy source" row keeps the table until the drop | spec, same slice |
| Changeset: patch, naming what a person no longer sees | `.changeset/` |

#### What a person sees

| Who | Before | After 0.11.0 |
|---|---|---|
| Anybody on S-11 phase 6 of a cycle calibrated before 0.2.0 | The reason, who recorded it and when, and the retired note | The §7.6 sentences only. The feed line about the calibration, if any, is still in the feed |
| An API or agent client calling `workflow.read` | `calibration` with the old row | `calibration: null` |
| An admin exporting a workspace archive | The rows are in the archive | Not in the archive. The rows are still in the database until 0.12.0 |
| A person exporting their own data | Their calibration notes | Unchanged in 0.11.0 if R-Q3 is a) |

#### 0.12.0 (recorded here, built there, with K13)

1. Migration `drop table if exists cycle_calibrations`.
2. `calibration` removed from the `workflow.read` output schema; contract regenerated.
3. The record branch in `running-cadence.tsx` and its three catalogue keys (`cycle.runningCadence.calibratedBy`, `calibratedOn`, `calibrationRetired`) removed in every locale.
4. Policy entry, person export entry and Drizzle definition removed; TECHNICAL-PLAN §4 and §7.2, DATABASE.md and UIUX-PLAN rows removed.
5. Before the migration is written, somebody with production access records `select count(*) from cycle_calibrations` on OKRGoal production in the 0.12.0 plan, so the release notes can say how many old records go. The drop itself is already decided (R-Q1).

#### Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| CAL-1 | A cycle with a `cycle_calibrations` row (inserted raw, as a pre-0.2.0 instance left it) | A member calls `workflow.read` | `calibration` is `null`; the row is still in the table |
| CAL-2 | The same cycle | A member opens S-11 phase 6 | `calibration-rule` shows the §7.6 sentences; no `calibration-reason` element is rendered |
| CAL-3 | A workspace holding a `cycle_calibrations` row | Its archive is exported | The manifest does not list `cycle_calibrations` |
| CAL-4 | A 0.10.x archive listing `cycle_calibrations` rows | It is imported on 0.11.0 | The import succeeds; no `cycle_calibrations` row is written; no other table reports a skip |
| CAL-5 | The member who authored the row of CAL-1, R-Q3 answered a) | They export their own data | The export holds the calibration note, as in 0.10.0 |
| CAL-6 | `pnpm check:contract` after the change | It runs | The only drift in `workflow.read` is the `calibration` description; the key is still required and nullable |
| CAL-7 | The AI provider is off | Any of the above | Same result |

Tests to change: `packages/core/test/cycle-workflow.test.ts:793-825` ("still reads back a calibration recorded before it retired") is rewritten to CAL-1. `targets-one-rule.test.ts:168`, `e2e/s04-annual-cycle.spec.ts:78-86` and `apps/web/test/cycle-horizons.test.ts` assert the retired form and the rule text and stay as they are. CAL-2 is one component test on `running-cadence.tsx` with `calibration: null`; CAL-3 and CAL-4 join the archive round-trip suite.

#### Open questions

| # | Question | Recommendation |
|---|---|---|
| K-Q3 | Who approves this section (plan §7.3) | Answered: Agung approved it on 4 December 2026 |
| R-Q2 | `calibration` is a required key in the `workflow.read` response. Keep it as always `null` in 0.11.0 and remove it in 0.12.0, or remove it now? | Keep it in 0.11.0. Removing a required key in the same release breaks a REST or agent client that reads it, which PLAN §5.1 spreads over two releases. **Answered a) by Agung on 4 December 2026** |
| R-Q3 | R-Q1 says 0.11.0 stops "all three reads", the person export among them. The person export is how somebody gets back what they wrote. Stopping it while the rows still exist means for one release a person's calibration notes are stored and not handed back. a) Keep the person export reading the table until 0.12.0 drops it. b) Stop it in 0.11.0 as R-Q1 says | a). It touches stored personal data, which CLAUDE.md leaves to the owner, and the cost is one Drizzle definition kept one more release. **Answered a) by Agung on 4 December 2026** |

## 4. The contract

New actions in the registry, which regenerates REST, OpenAPI, the CLI and the agent tools:

| Action | Access | Purpose |
|---|---|---|
| `practice.read`, `practice.update`, `practice.applyProfile` | read, `full` | The settings screen and the API |
| `goals.tree` | read | One read for the list and the diagram: a cycle's objectives, key results, alignment and dependencies for a scope, plus every parent in another cycle (an annual objective) as read-only context |
| `goals.patch`, `goals.patchKeyResult` | edit | One field at a time, for inline editing, with an optimistic concurrency token, so a stale edit is refused with the current value rather than overwriting it |
| `goals.changeTarget` | edit | Records the change in `key_result_target_changes`, asks the policy whether a reason is needed |
| `goals.removeKeyResult` | edit | Soft delete; there was no way to remove a key result before it |
| `goals.setKind` | edit | Committed or aspirational, recorded in the activity |
| `goals.publishDraft`, `goals.approveDraft` | edit, reviewer | For workspaces whose mid-cycle objectives start as drafts, and for a mid-cycle addition that is a draft until it passes the checks set to block |
| `workflow.publish` gains `step: "company" \| "teams"`, absent for whatever is left | full | The two publish steps (METHOD v2 §4.5). Each step judges only what it publishes, and only a gate at block holds it |
| `spaces.setHolidays` | edit on the space | Holiday periods (METHOD v2 §7.4) |
| `goals.moveToSpace` (G-1) | edit on both spaces | Moves an objective with its key results, check-ins, dependencies and alignment, recorded as one dated change (METHOD v2 §2.9) |
| `people.setLeave` (G-2) | the member, or `full` | Leave with a delegate (METHOD v2 §7.4) |

Removed: the `guided` input on `goals.create` and `goals.addKeyResult`. The two-release rule applies to the input field: it is accepted and ignored for one release.

## 5. Robustness, the ten rules this phase holds to

| # | Rule | How it is enforced |
|---|---|---|
| R1 | One policy decides every practice refusal, whoever calls | `requirePolicy` plus the source test in §2.2 |
| R2 | Every setting is declared once, with a schema, a default and a source | `PRACTICE` registry; conformance against METHOD.md §12.1 |
| R3 | Settings changes are audited and closed cycles keep their rules | `practice.update` audit row; `cycles.practice_snapshot` |
| R4 | No setting loses data or refuses a read | §2.5, with a test per row |
| R5 | Concurrent inline edits never silently overwrite | Concurrency token on `goals.patch*`; the refusal carries the current value |
| R6 | History is data, not prose | Target changes, kind changes, mid-cycle additions and score adjustments are rows the close reads |
| R7 | Deterministic first | `decide`, `resolvePractice` and `applyEnforcement` are pure; AI only drafts |
| R8 | Every profile is tested end to end | A profile matrix: each of the five profiles × each intent, as a unit property test, plus one end-to-end spec per profile that writes, publishes and closes |
| R9 | Agents obey the same settings | The Coach and the Champion read the resolved practice; a trigger whose rule is off never fires, and the trigger-emitter gate checks the mapping |
| R10 | Importers produce the same model | CSV and FlowyTeam map kinds and key result kinds, and their writes go through `requirePolicy` with notification suppressed, as every import write does |

## 6. Acceptance criteria

| # | Given | When | Then |
|---|---|---|---|
| A1 | A fresh workspace on the recommended profile, a cycle whose earlier phases are incomplete | A member with edit access adds an objective and a key result, from the screen, the API or the CLI | Both are created; the phase checklist shows what is missing; nothing is refused |
| A2 | The same workspace switched to the governed profile | The member tries again | The create is refused with the reason and the rule key, from every caller alike |
| A3 | An objective "Launch the new mobile app" with one key result that has a target, a date and an owner | The set is published | Publishing succeeds; OBJ-1 shows a warning with its coaching prompt |
| A4 | A workspace that sets OBJ-1 to block | The same set is published | Publishing is refused until OBJ-1 passes or an admin overrides with a recorded reason |
| A5 | A key result from 40 to a target of 100 | Its owner eases the target to 80 without a reason | Refused: "Easing a target needs a written reason". With a reason it saves, and both 100 and 80 show at the close. Raising it to 110 saves with no reason |
| A6 | A committed key result scored 1.0 at the close | The scoring reveal runs | No "too safe" note appears; a committed key result at 0.8 asks for its explanation |
| A7 | A closed cycle scored under score bands 1.0 / 0.6 / 0.3 | An admin changes the bands to Doerr's colours | The closed cycle's verdicts are unchanged; the open cycle uses the new colours |
| A8 | A workspace with reviewers off | A champion publishes a check-in | No acknowledgement is owed, and no reviewer step appears in any ladder |
| A9 | Any of the five profiles | The profile end-to-end spec runs | A member writes, the set publishes or refuses per the profile, and the cycle closes |
| A10 | `pnpm method:check` after P9-T21 | It runs | It passes against the full revised METHOD.md, and `p9-t00-method-v2.md` no longer exists |

## 7. Decisions

**Decided by Akmal on 2 October 2026: all six as recommended.** D1 approves `@xyflow/react` and `@dagrejs/dagre` as runtime dependencies of `apps/web`, for P9-T09.

| # | Decision | Recommendation |
|---|---|---|
| D1 | Approve two runtime dependencies for the diagram: `@xyflow/react` (React Flow, MIT) and `@dagrejs/dagre` (MIT). CLAUDE.md requires approval for any new runtime dependency | Approve. The alternative, extending the hand-built `/goals/studio` canvas, costs about three tasks and still lacks drag-to-connect, a minimap and tested accessibility. Both are bundled at build time, so the air gap holds. See [okr-writing.md](okr-writing.md) §5 |
| D2 | Kind for a new objective when the workspace uses both | Aspirational. A committed objective is a deliberate promise, so making it the choice someone makes on purpose is the safer default |
| D3 | Existing workspaces after the upgrade | Move everyone to the recommended profile, and say so in the release notes. The only existing instances are the demo and early adopters on 0.1.2. The alternative is a "classic" profile that keeps today's locks, which preserves behaviour at the cost of keeping a sixth profile alive |
| D4 | Version | 0.2.0. Practice defaults change for every workspace, which is a minor version under PLAN.md §5.1, with the change named in the notes |
| D5 | Agung's sidebar regroup and the "Goals" to "OKRs" rename from [okr-entry-points.md](okr-entry-points.md) §3.1 | Adopt it in P9-T07a. It is the part of that proposal this design keeps; its gate stance is superseded by Akmal's decision |
| D6 | The "Champion" label | Keep the stored role, and leave the label to terminology. "Owner" is offered as the suggested alternative on the terminology card |

## 8. Risks

| Risk | Mitigation |
|---|---|
| The phase changes practice for every existing workspace | D3 and D4; release notes name every behaviour change; the governed profile restores the strict behaviour in one click |
| METHOD.md lags the code, or the code lags METHOD.md, during the phase | The banner on METHOD.md, the target file, and the per-task section map in §6. `method:check` stays green after every task |
| Settings multiply into a configuration maze | Five profiles cover the common flavours; the settings screen shows only what differs from the chosen profile, with "reset to profile" on each card |
| Loosened gates let weak OKRs through | The coach still warns on every check, and the strength score still drops. The governed profile exists for organisations that want the gates |
| The diagram is slow on large workspaces | Scoped to one cycle and one scope, collapsed beyond a node budget, measured against TECHNICAL-PLAN §13.1 in P9-T09 |
