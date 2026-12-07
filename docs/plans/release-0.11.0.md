# Plan: release 0.11.0

Proposed by Agung on 30 November 2026. Release owner: Akmal.

Status: **reviewed by Akmal on 3 December 2026.** The review checked the draft against the code at `v0.10.0`. Its corrections and additions are written into the sections below and listed in section 9. Section 7 shows which decisions are answered and which are still open. No target date yet. Design approvals for K9 to K12 and R1 still wait for an explicit "design approved".

0.10.0 was released on 29 November 2026 (tag `v0.10.0`). It already carries the okri.io branding, stand-alone key result check-ins and tasks with no project (#235).

This minor release does five things. It repairs the upgrade gate, which every other check depends on. It proves the okri.io import against a real company once okri.io serves the export endpoint. It finishes the second half of the KPI access change that 0.10.0 started, without dropping anything a 0.10 pod still reads. It closes the follow-ups that 0.10.x left open. It adds the language picker to sign-up and sorts every language list. The AI drafting benchmark runs beside it as tooling.

Each numbered row is one change in the CLAUDE.md change loop. **S** is under a day, **M** is a few days and **L** is about a week or more.

## 0. The upgrade gate, first

The nightly Upgrade workflow has failed on `main` every night since about 11 November 2026. Commit `b4765cbc2` cut `/api/health` down to `{"status":"ok"}` and updated the smoke test, but `.github/workflows/upgrade.yml` line 228 still asserts the `scheduler` and `tenantFloor` fields. Releases 0.9.0, 0.9.1 and 0.10.0 shipped with it red. The Helm job passes; the Compose job fails on that one stale assertion.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| U1 | Nothing visible. The nightly upgrade run is green again and a red run means something | Make the Compose job's last step assert what the instance now answers. Keep the role check (`openokr_app` is not a superuser and does not bypass row-level security). Read the scheduler and the tenant floor from wherever 0.10.0 reports them, or drop those two assertions and say why in the workflow | No | S | None |
| U2 | Nothing visible. The upgrade run proves the KPI change | The baseline instance holds at least one KPI and one KPI share before the upgrade. A KPI is created while the old and the new build both serve. After the upgrade the run checks that `0038_kpi_contexts_sweep` is complete in the ledger, every KPI has its own access context, and a workspace export served by the old build still works. This is also where languages AC-12 belongs, because it needs two builds on one database | No | M | U1, K9 |

## 1. okri.io import

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| O2 | An okri.io admin can connect OKRGoal and import | FlowyTeam side: PR #1419 (`okrgoal-export`) merged to `dev` and deployed on okri.io with the new catalogue. Its vendored catalogue must equal `contract/flowyteam-queries.json` as shipped in 0.10.0 | No | Outside this repo | O-Q1 |
| O3 | A real okri.io company imports without errors | Dry run, then a write run, against a copy of the okri database. Fix what the report names. Check the count-KPI fold (several values in one period folded into a count, 0.10.0 changelog) against the real readings. Fixes land as 0.10.x patches if they are urgent, otherwise here | No | M | O2 |
| O4 | What the source holds and the import leaves behind is a decision, not an accident | TECHNICAL-PLAN §7.2 still has rows marked as pending a decision. Each gets an answer in O-Q3 to O-Q6, the mapping is updated in the same change, and what is decided as "import" is built with the converters that already exist for task comments and task files | Only `objective_accesses`, which is an access change | S to M per row | O-Q3 to O-Q6, O3 dry run |

## 2. KPI access, second release

[KPI access design](../design/kpi-access.md) §4 records this work for 0.11.0. It is a migration and an access change, so the design update needs "design approved" before code. The review found that the design's list cannot be built as written: 0.10.0 still reads `kpi_shares`, and one write path still makes KPIs with no access context. The rows below are corrected, and the design update must carry the same corrections.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| K9 | Nothing visible. Every KPI has its own access context after the upgrade | Data change `0038_kpi_contexts_sweep`: the SQL of 0037 under a new name, **plus** one more step. 0.10.x wrote activities about a KPI with no context onto the workspace context (`packages/core/src/activities/context.ts`), and 0037 only re-points activities whose context is null, so the sweep must re-point those too. A 0.11.0 migration names it with `-- openokr:requires-data-change: 0038_kpi_contexts_sweep` and carries a guard that refuses while a KPI has no context, as `docs/design/data-change-conventions.md` asks | Yes, update §4 of the design | S to M | K-Q1 |
| K12 | A workspace restored from an older archive shows its KPIs | Workspace archive import (`packages/core/src/portability/import.ts`) copies `kpis` rows as they are and never creates an access context. A 0.9.x archive is still accepted, so today it produces KPIs that only the fallback can show. Import creates the context and the standard and owner bindings for every KPI that arrives without one. **Must land before K10**, or those KPIs become invisible to everyone, the owner included | Yes, same update | S to M | None |
| K10 | Nothing visible. KPI access is decided one way only | `kpiContextResolver` becomes `ownContextResolver("kpi")`. The three fallbacks go: `packages/core/src/access/reads.ts` (about line 527) and the two in `packages/core/src/kpis/access.ts` (`requireKpiAccess`, `visibleKpiIds`). So does the no-context branch in `kpis.shares` (`packages/core/src/actions/kpis.ts` about line 3200). Check the indirect users: search subjects, embeddings governing, review proposals and the operation context. Tests and specs that build a KPI with no context are rewritten or retired with the code they cover: `packages/core/test/goals.test.ts`, `kpi-access-context.test.ts`, `kpi-read-access.test.ts`, `e2e/s42b-ordinary-member.spec.ts`, `e2e/s20d-kpi-guest-access.spec.ts`. Design AC-24 and AC-25 describe the fallback and are retired in the design. Query budgets checked again, `kpis.grid` (raised 3 to 5 in 0.10.0) included | Yes, same update | M | K9, K12, K-Q1 |
| K11 | Nothing visible. Nothing reads `kpi_shares` any more | **0.11.0 stops reading the table. It does not drop it.** 0.10.0 still marks it `export` in `packages/core/src/portability/policy.ts`, so every workspace export counts its rows, and a drop in 0.11.0 would break exports served by 0.10 pods during a rollout. Remove it from the portability policy (and the table count at the top of that file), from `packages/core/src/people/export.ts`, from the Drizzle schema (`packages/db/src/schema/kpis.ts`) and the `packages/db` exports. Update TECHNICAL-PLAN §4 and the §7.2 mapping row, DATABASE.md, and the two tests that pin the lists (`portability-policy.test.ts`, `people-export.test.ts`). An archive that still lists the table imports cleanly | Yes, same update | S | K-Q2 |
| K13 | Nothing visible | Migration drops `kpi_shares`. **Release 0.12.0, not this one.** Listed so it is not forgotten | Yes | S | K11 shipped in 0.11.0 |

## 3. Follow-ups from 0.10.x

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| F1 | Nothing visible. Regressions in KPI access and language are caught | Tests for KPI AC-13 (guest search in the app and through MCP `search`), AC-14 (copilot and MCP `fetch`), AC-39 (AI off). Languages AC-18 (`dir="auto"` fields) and AC-24 (AI off, French coach labels). **Not** languages AC-14, which is already a CI gate, and not AC-12, which moves to U2. Also go through the language criteria no test cites (AC-11, 13, 15, 20, 25, 33) and either cite the test that already covers each or write one. The KPI AC-18 test repeats the lookup instead of calling delivery; make it call `deliver` and assert the outcome is `withheld` | No | M | None |
| F2 | Review inbox and notifications load with fewer queries | `resolveMemberLanguage` (`packages/core/src/settings/member-language.ts`) is one `people.readMember` call, plus `workspace.overview` and the instance setting when the member has no language. It cost `review.inbox` five statements and `notifications.list` four. The web layout resolves the language again on every page (`apps/web/lib/locale.ts`), so a page pays twice. Resolve once per request, then lower the budgets raised in 0.10.0 (`review.inbox` 17 back toward 12, `notifications.list` 7 back toward 3) | No | S to M | None |
| F3 | Copilot and agent replies are checked in every language | One live `pnpm ai:evaluate` run per locale, results recorded. Costs real money | No | S | F-Q1 |
| F4 | Withdrawn | The draft said a webhook owner without KPI access gets a `null` summary. That is not what happens: the delivery is withheld and nothing is sent (`packages/core/src/webhooks/deliver.ts`, W1 in the outbound webhooks design). A field saying why would tell the receiver about a KPI the owner cannot see. The missing test is in F1 | | | |
| F5 | Mail, notifications, chat and exports are checked in a language other than English | The 0.10.0 checks left these unverified: account mail and notification mail in a non-English locale, a chat template, and the account export and workspace archive through the background worker. Run each with the relay and the worker on, record the result. Measure the container image size after the bundled Noto fonts | No | S to M | None |
| F6 | The words 0.10.0 left in English are translated | The 0.10.0 changelog names them: the horizon note, the `sessions.*` labels in the API, budget refusals, and the Coach and Champion run-log lines | No | S to M | None |
| F7 | A person is told when a KPI is shared with them | Today a share writes an activity and nothing else, and the upgrade runbook tells admins to tell people by hand. Send the person a notification through the existing notification path, in their own language. If the design shows it is a new proactive message kind instead, it carries a rule key, a nudge row, deduplication and a snooze path as CLAUDE.md requires | Short design note | S | F-Q3 |
| F8 | Nothing visible. Comments and designs say what is true | Five code comments say something is unbuilt that is built (`directory-sync/scim.ts`, `blobs/provisioning.ts`, `verdict-dot.tsx`, `goals/service.ts`, `actions/sessions.ts`). `copilot-background-runs.md` says there is no stop control, and `languages.md` says "done in 0.10.1", a release that was folded into 0.10.0 | No | S | None |
| F9 | Malay reads the way a Malay speaker would write it | The 13 open wording items in `docs/report/malay-review-0.9.0.md`, among them "keputusan utama" against "hasil utama" for key result. Needs a Malay speaker to answer, then one catalogue change | No | S | A Malay speaker |
| F10 | Nothing visible. Open pull requests are in | #239 (Report a bug in the avatar menu, carries its changeset) and Dependabot #240 and #241, all green on 3 December | No | Merge | None |

## 3a. Removals that are overdue

Both were promised for "the next release" in 0.2.0. The same two-step rule as K11 applies: stop reading now, drop one release later.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| R1 | A calibration recorded before 0.2.0 no longer shows on the cycle screen | `cycle_calibrations` has been retired since migration 0118. `workflow.read` still reads it (`packages/core/src/actions/cycle-workflow.ts`), and so do the people export and the portability policy. 0.11.0 stops all three reads. The rows stay in the database. The table is dropped in 0.12.0 with K13 | Yes, it is a schema path and stored data | S | R-Q1 |
| R-Q2 | Raised by the R1 design (adaptable-practice.md §3.1). `calibration` is a required key in the `workflow.read` contract | Remove the key in 0.11.0? | a) Keep it, always null, in 0.11.0 and remove it in 0.12.0. b) Remove it now | **a)**, because removing a required key breaks API clients in one release | R1 | **a)**, Agung, 4 December 2026 |
| R-Q3 | Raised by the R1 design. Stopping the read also stops the people export of calibration notes while the rows still exist | Keep exporting them until the 0.12.0 drop? | a) Keep the people export and its Drizzle definition until 0.12.0. b) Stop it now | **a)**, because a person's stored data should stay exportable | R1 | **a)**, Agung, 4 December 2026 |
| K-Q4 | Raised by the K design (kpi-access.md §4.1). If a 0.9.x Helm deployment is rolled to 0.11.0 anyway, KPIs created during the rollout become invisible | How are they recovered? | a) A runbook detection query, then archive export and re-import. b) An operator repair command | **a)**, because b) adds a surface for a path the runbook forbids | K9, K10 | **a)**, Agung, 4 December 2026 |
| R2 | An API client that still sends `guided` sees no difference | The `guided` input on `goals.create` and `goals.addKeyResult` has been accepted and ignored since 0.2.0. Remove it from the two schemas and regenerate `contract/openapi.json`, `cli.json` and `mcp.json`. The schemas are not strict, so a client that still sends it is not refused; a test proves that | No | S | None |

## 3b. Languages

Asked for by Akmal in the review, 3 December 2026.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| G1 | `/sign-up` offers the same language picker as `/sign-in` | `/sign-in` draws `LanguageMenu` with `setVisitorLanguage` (`apps/web/app/(auth)/sign-in/`). `/sign-up` has none, so a visitor who lands there reads the browser's or the instance's language and cannot change it. Draw the same control there, writing the same visitor cookie, so a choice made on either page holds on both. Extend `e2e/s35h-visitor-language.spec.ts` | No | S | None |
| G2 | Every language list is in alphabetical order | The lists follow the order of `LOCALES` in `packages/formats/src/locales.ts`: English, Malay, Simplified Chinese, Spanish, Arabic, German, Portuguese, French, Italian, Indonesian. Sort by the name the list shows, in one shared helper in `packages/formats`, and use it everywhere a list is drawn: the visitor menu (`apps/web/lib/language-menu.tsx`), the account picker (`apps/web/lib/appearance.tsx`), the instance card (`apps/web/lib/instance-language-card.tsx`), Admin > General and the member language select on People. "Follow workspace" stays first where it exists. A unit test pins the order, and a test fails when a list is drawn without the helper | No | S | G-Q1 |

## 4. Tooling beside the release

The [AI drafting benchmark](ai-drafting-quality-benchmark.md) is Agung's Q4 2026 key result. It adds a command and fixtures. The review found three things in it that contradict each other or the code, marked below; B-Q4 and B-Q5 settle them before B2 starts.

| # | Change | Size | Depends on |
|---|---|---|---|
| B1 | Fixed test set of 30 drafting requests | S | B-Q1 |
| B2 | `pnpm ai:benchmark --provider --model`: `draftObjective`, then the quality canon, then the pass rate. Never in CI. The benchmark plan says it "writes nothing" and also promises a report file per run; say which, and where the file goes | M | B1, B-Q4 |
| B3 | Baseline run on the production model | S | B2, B-Q2 |
| B4 | Improve the drafting prompt, rerun after each change. `ai.updatePrompt` saves a prompt for **one workspace**, so it does not reach every workspace as the draft said. Changing what every workspace receives means changing the built-in prompt in the code, which is an ordinary change with a changeset and the evaluation set | M | B3, B-Q3, B-Q5 |
| B5 | Latest benchmark on the AI usage card. The card computes its evaluation result against the mock on each render and stores nothing, so there is nowhere to read a benchmark number from today. It needs either a table (a migration and a design) or a number shipped in the image, which is the same on every instance | S to M | B3, B-Q4 |

Decisions already taken by Agung on 30 November 2026, as the benchmark plan recommends: a pass is no Block and no Warn, `draftObjective` is scored first, and the command lives in the repository beside `ai:evaluate`.

## 5. Checks before the release

| Check | How |
|---|---|
| Upgrade from 0.10.0 | The Upgrade workflow (`.github/workflows/upgrade.yml`), green, with the U2 additions. It already runs Compose `./openokr upgrade` and a Helm rolling upgrade from a named baseline. `deploy/helm/cluster-test.sh` cannot do this: it installs and upgrades the same image |
| Direct upgrade from 0.9.x | The same workflow run by hand with `baseline: v0.9.1`. Not rolling, per K-Q1: the old pods are stopped first. The upgrade notes say so |
| Nothing reads what 0.12.0 will drop | After K11 and R1, a search of the code finds no read of `kpi_shares` or `cycle_calibrations` outside the migrations |
| Archive round trip | A 0.9.x archive and a 0.10.0 archive both import, and every KPI in them is visible to its owner (K12) |
| KPI access unchanged for people | The KPI access end-to-end specs pass with the fallback code removed |
| okri.io import | O3 report attached to the release pull request |
| Full suites | CI, as always |

## 6. Left out on purpose

| Item | Why |
|---|---|
| REQUIREMENTS §9 deferred items | Each needs its own owner decision; none was asked for |
| C7 of the [usability audit](../audits/okrgoal-usability-feedback-2026-11-02.md): phase 7 gaps per team | METHOD.md phase 7 does not break down by space. Changing that is a METHOD.md decision, not a fix |
| Native review of the Indonesian catalogue, the human screen-reader run | Human work, not code. Listed so it is not forgotten |
| Anything that writes back to okri.io | The FlowyTeam connect design is one-way by decision |
| Dropping `kpi_shares` and `cycle_calibrations` | 0.12.0 (K13). 0.11.0 only stops reading them |
| KPI trees: the S-18 edit panel and drag to re-parent | Specified and not built (`apps/web/app/kpis/trees/page.tsx`). M. Held for 0.12.0 |
| A way to remove sample data | No removal path exists. M, and an owner decision. Held for 0.12.0 |
| Workspace archives over 512 MB | Refused today; a streaming writer is the fix. L, design first. Held for 0.12.0 |
| Retiring the `assists.proposeObjectives` key | AI-NATIVE-PLAN marks it unused until decided, and the benchmark plan wants to score `proposeObjectives` later. Decide once, not in this release |
| The unused `motion` dependency | CLAUDE.md names Motion in the locked stack. Removing it is a stack decision |

## 7. Decisions for Akmal

Each question has the context needed to answer it on the spot. Write the answer in the last column: "as recommended", the letter of another option, or a sentence. Work that waits on a question is named in "Blocks".

**Review, 3 December 2026.** Akmal answered K-Q1, K-Q2, R-Q1, F-Q3 and G-Q1. F-Q2 is withdrawn. Still open: A-Q1, A-Q2, A-Q3, O-Q1 to O-Q6, K-Q3, K-Q4, R-Q2, R-Q3, F-Q1, B-Q2 to B-Q5.

### 7.1 Scope and timing

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| A-Q1 | 0.11.0 has no target date. Sections 0, 2, 3, 3a and 3b are about three weeks together; O3 and O4 depend on okri.io | When should 0.11.0 ship? | a) A fixed date. b) When sections 0, 2, 3, 3a and 3b are done. c) Together with the okri.io migration | **b)**, so the release does not wait on another team's deploy | Release planning | |
| A-Q2 | Sections 0 to 4 are the scope after the review. Section 6 lists what is left out | Is the scope right? Is anything missing that a customer or OKRGoal needs? | a) Approve as is. b) Add items. c) Remove items | **a)** | Everything | Reviewed 3 December 2026: sections 0, 3a and 3b and rows O4, K12, F5 to F10 were added, F4 withdrawn. Final approval of the whole scope still to give |
| A-Q3 | C7 of the usability audit wants phase 7 gaps per team. METHOD.md phase 7 does not break down by space, so this is a METHOD.md change | Keep C7 out of 0.11.0? | a) Keep out. b) Bring in, with a METHOD.md change first | **a)** | Nothing | |

### 7.2 okri.io import

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| O-Q1 | 0.10.0 can import from okri.io, but okri.io must serve the export endpoint. That code is in FlowyTeam PR #1419, merged into `dev` only. No deploy pipeline for okri.io is in any repository | Which branch does okri.io deploy from, who deploys #1419 there, and when? | Free answer | Deploy #1419 to okri.io before 0.11.0 work on O3 starts | O2, O3 | |
| O-Q2 | O3 imports a real okri.io company and may find bugs. 0.10.0 is already released | Where do import fixes go? | a) 0.10.x patch releases. b) Wait for 0.11.0 | **a)** when a fix blocks a customer migration, otherwise **b)** | O3 | |
| O-Q3 | Weekly and biweekly cycles are skipped by the importer (5,799 on one instance, TECHNICAL-PLAN §7.2). What happens to the objectives inside them is undecided | What should the import do with them? | a) Keep skipping and name each in the report. b) Fold them into the quarter that holds their dates. c) Decide after the O3 dry run shows how many the migrating company has | **c)**, because the answer depends on real numbers | O4 | |
| O-Q4 | Comments on objectives and key results, and files on key result check-ins, are not imported. The converters for task comments and task files already exist | Import them? | a) Yes, with the existing converters. b) Report only | **a)** | O4 | |
| O-Q5 | `objective_accesses` (per-objective shares in the source) is not read. Carrying it over is an access change and needs a design, like KPI shares did | Import it in 0.11.0? | a) Yes, design first. b) Report what would not carry over, decide after the O3 dry run. c) No | **b)** | O4 | |
| O-Q6 | `keyresult_indicator`, `employee_teams`, `performance_settings` and source `checkins` are marked pending in §7.2. Watchers are not re-subscribed when somebody claims an imported account | Which of these does the migrating company need? | Free answer, per table | Decide after the O3 dry run, and mark the rest "no import, reported" in the mapping so none stays pending | O4 | |

### 7.3 KPI access, second release

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| K-Q1 | PLAN §5.1 lets an instance jump from 0.9.x straight to 0.11.0, but it promises mixed pods only for release N and N+1. On a rolling jump over 0.10, 0.9.x pods would keep creating KPIs with no access context after the sweep ran, and 0.11.0 has no fallback for them. The draft's option a) cannot be built: a finished data change is skipped on every later run, and creating a context on read is a write outside the Operation pipeline, which `check:boundaries` refuses. The short ids design (`docs/design/short-ids.md`) met the same limit and documented it | How are KPIs created mid-upgrade by 0.9.x pods handled? | a) Fix archive import (K12), keep the sweep, and document that a 0.9.x to 0.11.0 jump is not a rolling one: stop the old pods first, which Compose does anyway. b) As a), plus an hourly idempotent sweep on the scheduler, the way `alignment:fill` works. c) Keep the 0.10.0 fallback one more release | **a)** | K9, K10 | **a), as recommended.** Akmal, 3 December 2026 |
| K-Q2 | `kpi_shares` was created in migration 0026 and nothing ever wrote to it. 0.10.0 moved shares to `access_bindings`, but its workspace export still counts the table's rows, so a drop in 0.11.0 breaks a rolling upgrade from 0.10 | When is `kpi_shares` dropped? | a) 0.11.0 stops reading it, 0.12.0 drops it, after confirming it is empty on OKRGoal production (`select count(*) from kpi_shares`). b) Drop in 0.11.0 | **a)**. If a row is found, stop and ask again | K11, K13 | **a), as recommended.** Akmal, 3 December 2026 |
| K-Q3 | K9 to K12 and R1 are a migration, an access change and a schema path, so CLAUDE.md requires an approved design first. For 0.10.0 Agung approved both designs and answered questions addressed to Akmal; the 0.10.0 plan notes "Akmal should be told" | Who approves the design update? | a) Agung. b) Akmal. c) Both | Akmal's to choose. The review made no recommendation | K9 to K12, R1 | **a), Agung.** Both designs approved as recommended, 4 December 2026 |
| R-Q1 | `cycle_calibrations` has been retired since 0.2.0 and `workflow.read` still shows a calibration recorded before then. Stopping the read removes those old calibrations from the cycle screen. The rows stay until the table is dropped | Stop reading it in 0.11.0 and drop it in 0.12.0? | a) Yes. b) Keep showing old calibrations | **a)** | R1 | **a), as recommended.** Akmal, 3 December 2026 |

### 7.4 Follow-ups

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| F-Q1 | `ai:evaluate` has never run against a real model in each of the ten languages. It costs real money | May F3 run once per language, and with which provider key? | a) Yes, production model, about 1 US dollar in total. b) Not now | **a)** | F3 | **a)**, Agung, 4 December 2026, on an OpenRouter key the owner supplies |
| F-Q2 | Withdrawn. The question assumed a webhook receiver sees a `null` summary. The delivery is withheld instead and nothing is sent | | | | | Withdrawn in review, 3 December 2026 |
| F-Q3 | Sharing a KPI writes an activity and tells nobody. This adds a message the product does not send today | May 0.11.0 notify the person a KPI is shared with? | a) Yes. b) No | **a)** | F7 | **a), as recommended.** Akmal, 3 December 2026 |
| G-Q1 | Akmal asked for every language list in alphabetical order. The lists show each language in its own name (English, Bahasa Melayu, Deutsch), and a name can be sorted as shown or by its English name | Sort by which name? | a) The name the list shows. b) The English name | **a)**, because that is the order a reader sees | G2 | Alphabetical order asked for by Akmal, 3 December 2026. a) assumed unless he says otherwise |

### 7.5 AI drafting benchmark

Agung decided on 30 November 2026: a pass is no Block and no Warn, `draftObjective` is scored first, and the command lives in the repository.

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| B-Q2 | The benchmark sends 30 requests to a real model. The baseline should use the model OKRGoal runs in production | Which provider and model, and which key? | Free answer | The production model, about 1 US dollar a run | B3 | |
| B-Q3 | B4 improves the built-in drafting prompt. A built-in prompt change reaches every workspace | Does each prompt change need Akmal's approval? | a) Yes, each one. b) Only the final one | **a)** | B4 | |
| B-Q4 | B5 wants the latest benchmark on the AI usage card, and B2 says the command writes nothing | Where does the number live? | a) A file committed with the prompt change, shipped in the image, the same on every instance. b) A table, with a migration and a design. c) Drop B5 and keep the number in the key result's check-in | **a)** or **c)**. b) is a lot of schema for one number | B2, B5 | **c)**, Agung, 4 December 2026: B5 dropped |
| B-Q5 | `ai.updatePrompt` changes one workspace's prompt, not the built-in one | Does B4 change the built-in prompt in code, or only OKRGoal's own workspace prompt? | a) The built-in prompt, as a normal change. b) One workspace only | **a)**, because the key result is about what the product drafts | B4 | |

## 8. Suggested order

| Step | Rows | Note |
|---|---|---|
| 1 | U1, F10 | The upgrade gate green and the open pull requests merged before anything else lands |
| 2 | Remaining section 7 answers | K-Q3 blocks the designs. O-Q1 blocks O3 |
| 3 | F1, F2, F5, F6, F8, G1, G2, R2, B1 | No open decisions. Can run in parallel |
| 4 | Design update for K9 to K12 and R1, then "design approved" | One change |
| 5 | K12, K9, then K10, K11, R1 | K12 before K10. U2 lands with K9 |
| 6 | F7, F9, B2, B3 | When their answers arrive |
| 7 | O3 dry run, then O-Q3 to O-Q6, then O4 | When okri.io serves the export |
| 8 | F3, B4, B5 | Through the rest of the quarter |
| 9 | Section 5 checks, release pull request | Akmal merges and tags |

## 9. Review record, 3 December 2026

Akmal asked for a review of the draft and for anything else worth adding. The draft was read against the code at `v0.10.0` (`0090942c`). Nothing was built.

| Draft row | What the review found | Where it went |
|---|---|---|
| Section 5 | The Upgrade workflow has been red since about 11 November on a stale health assertion | U1, U2, section 5 |
| K9 | The 0037 SQL misses activities 0.10.x wrote on the workspace context; no guard on the migration | K9 |
| K10 | Archive import still makes KPIs with no context; `kpis.shares`, four indirect users and five test files were not named | K12, K10 |
| K11 | 0.10.0 still reads `kpi_shares` in workspace exports, so a drop breaks a rolling upgrade; the schema, the exports and §7.2 were not named | K11, K13, K-Q2 |
| K-Q1 | Option a) could not be built, and option b) did not break PLAN §5.1 | K-Q1 |
| F1 | Two listed criteria needed no test; six unlisted ones had none | F1, U2 |
| F2 | The cost is one action call, five and four statements, and the layout pays again | F2 |
| F4, F-Q2 | The delivery is withheld, never sent with `null` | Withdrawn |
| B2, B4, B5 | "Writes nothing" against a report file and a card; `ai.updatePrompt` is per workspace | B-Q4, B-Q5 |

Added from the repository's own record of unfinished work: O4 (TECHNICAL-PLAN §7.2 pending rows), R1 and R2 (removals promised in 0.2.0), F5 and F6 (the 0.10.0 checks and changelog), F7 (KPI access design §11), F8, F9 and F10. Added at Akmal's request: G1 and G2.

## 10. Progress, 4 December 2026

Built on `agung`, pull request #244. Nothing merged.

| Row | State |
|---|---|
| U1 | Done. A second fault was found and fixed: the seed step sent no setup code, so the v0.10.0 Compose baseline (never run on `main`, where the newest tag is the commit under test) got 422. Upgrade run 47043626160 green on all five jobs |
| F1 | Done. KPI AC-13, AC-14, AC-39 tested; AC-18 now calls `deliverWebhook` and asserts `withheld`; languages AC-11, 13, 15, 18, 20, 24, 25, 33 each cite a test. **Gap found:** languages AC-18 also says a saved title renders with `dir="auto"` in lists, and no list does that. Only the fields do. A follow-up row, not a test |
| F2 | Done. Review point: the workspace language is read directly, gated on active membership, instead of through `workspace.overview` |
| F6 | Done. Horizon note, budget refusals and the Coach and Champion run-log lines are translated (seven run-log codes added inside `jsonb`, no migration; an older release shows the stored sentence). The `sessions.*` API labels stay English by design: screens use the key numbers |
| F7 | Done. An ordinary notification (reason `role`, as for a task assignee), not a proactive message kind, so no rule key or nudge row. Told on a first share or a raise to edit, never the sharer. Design kpi-access.md §9.1 |
| F8, R2, G1, G2 | Done. G2: there is no member language select on People, so the row named one that does not exist |
| B1 | Done. 30 requests in `packages/agents/src/evaluation/benchmark-requests.ts`, at least five each for SaaS, manufacturing, retail and health care |
| K9, K12 | Built (uncommitted on `agung`): data change 0038 and guard migration 0175, archive import gives every KPI its context. Findings in kpi-access.md §4.1.11 |
| K12 follow-up | Built 4 December 2026 (uncommitted). The archive's `workspace_standard` group and a matched member's own group now map onto the target's, so a goal, space, task or KPI shared with everyone stays shared, and a person matched by email keeps what names them. AC-43 adds 0 bindings again. `repairImportedKpiAccess` kept: still needed for 0.9.x archives (AC-40 to AC-42). Design ids-across-a-move.md §6 |
| K10 | Built 4 December 2026 (uncommitted). Fallback removed in the resolver, `requireKpiAccess`, `visibleKpiIds` and `kpis.shares`; AC-24 and AC-25 tests retired, AC-49 and AC-50 added; `goals.test.ts`, `s20d` and `s42b` give their KPIs a context. Two deviations in kpi-access.md §4.1.11: the resolver keeps a live-KPI join, and `kpis.grid` stays at 5 (measured) |
| K11 | Built 4 December 2026 (uncommitted). `kpi_shares` is `exclude`, out of the person export, the Drizzle schema and the `packages/db` exports; AC-52 and AC-53 tested. The table stays until K13 |
| R1 | Built 4 December 2026 (uncommitted). `workflow.read` answers `calibration: null` (R-Q2 a), archive excludes `cycle_calibrations`, person export and Drizzle definition kept (R-Q3 a). S-11 code and its keys unchanged until 0.12.0. CAL-1 to CAL-5 tested; CAL-6 no contract drift (descriptions are not published) |
| F10 | Done outside #244 |
| U2, K13, O2 to O4, F3, F5, F9, B2 to B5 | Not started: they wait on K9, release 0.12.0, okri.io, a paid run, a manual run with the relay and worker, a Malay speaker, or the B-Q answers |
