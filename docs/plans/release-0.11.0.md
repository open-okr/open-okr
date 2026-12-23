# Plan: release 0.11.0

Proposed by Agung on 30 November 2026. Release owner: Akmal.

Status: **built and ready to cut. Reviewed a second time on 17 December 2026.** Sections 0, 2, 3a and 3b are on `main`. Section 10 says what is built. Section 11 is the second review and its recommendation. Section 12 is the work left before the tag, row by row. What is not built moves to [0.11.1](release-0.11.1.md) or 0.12.0, and section 11.3 says which. A-Q1 and A-Q2 still need Akmal's answer: the recommendation is to ship now. The first review, of 3 December, is section 9.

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
| B-Q3 | B4 improves the built-in drafting prompt. A built-in prompt change reaches every workspace | Does each prompt change need Akmal's approval? | a) Yes, each one. b) Only the final one | **a)** | B4 | **a)**, each one that reaches `main`, with the scores before and after. Trials on a branch need none. Akmal, 23 December 2026 |
| B-Q4 | B5 wants the latest benchmark on the AI usage card, and B2 says the command writes nothing | Where does the number live? | a) A file committed with the prompt change, shipped in the image, the same on every instance. b) A table, with a migration and a design. c) Drop B5 and keep the number in the key result's check-in | **a)** or **c)**. b) is a lot of schema for one number | B2, B5 | **c)**, Agung, 4 December 2026: B5 dropped |
| B-Q5 | `ai.updatePrompt` changes one workspace's prompt, not the built-in one | Does B4 change the built-in prompt in code, or only OKRGoal's own workspace prompt? | a) The built-in prompt, as a normal change. b) One workspace only | **a)**, because the key result is about what the product drafts | B4 | **a)**. Akmal, 23 December 2026 |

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

## 10. Progress, 17 December 2026

Everything below is on `main` at `b4a7f65e`. Pull request #244 merged on 4 December. This table replaces the progress note of 4 December, which described work not yet committed.

Three Dependabot pull requests merged after the review (#258, #261, #262). `main` is now at `3033d182`, with CI run 50084691366 and Code scanning green, and twenty pending changesets. None of the three touches a row below, and protobufjs is still 7.6.5, so P2 stands.

| Row | State | Where |
|---|---|---|
| U1 | Done | `8b5f4c19`, `349d4dde`. The nightly Upgrade run has been green since, with one failure on 15 December that row P3 below explains |
| U2 | Done | `9f96da9a`. The baseline holds a KPI and a share, and the run checks `0038_kpi_contexts_sweep` after the upgrade |
| K12, K9, K10, K11 | Done | `f7b90069`, `a2eb111f`. Data change 0038, migration 0175, archive import, one access path, `kpi_shares` no longer read |
| R1, R2 | Done | `fd324e30`, `8930af7d` |
| F1, F2, F6, F7, F8 | Done | `d7a19b7e`, `ea354ed2`, `1af1e30e`, `2d16b268`, `77c2af3f`. The `dir="auto"` gap F1 found in lists is closed by `3c926f3e` |
| F3 | Done, with a finding | `fa85ce65`, [the live runs report](../report/ai-live-runs-0.11.0.md). 20 of 285 fixtures answered in English when another language was asked for, worst in Indonesian and Malay. Not fixed in 0.11.0. See 11.5 |
| G1, G2 | Done | `60040265`, `d21197af`, `0fbe6025` |
| B1, B2, B3 | Done | `17f00255`, `fa85ce65`. Baseline 14 of 30 on `openai/gpt-6-luna`. B5 dropped (B-Q4 c) |
| F10 | Done | #239, #240, #241, #243 merged |
| F5 | **Not done** | A manual run with the relay and the worker on. Moves to [0.11.1](release-0.11.1.md) |
| F9 | **Not done** | Waits for a Malay speaker. Not tied to a release |
| B4 | **Not done** | B-Q3 and B-Q5 were answered on 23 December 2026. It is H5 of [0.12.0](release-0.12.0.md), with the writing-language fix |
| O2, O3, O4 | **Not started** | Wait for okri.io to serve the export (O-Q1). Not tied to this release, as A-Q1 b) recommends |
| K13 | 0.12.0 | As planned |

Since #244, `main` also took the 0.10.1 security patch (#247), cross-spawn 7.1.2 (#248), the minimatch override (`50222870`), the December annual review fix (#257) and five Dependabot groups.

## 11. Second review, 17 December 2026

Akmal asked whether 0.11.0 is ready, and for a review with a recommendation. The review read `main` at `b4a7f65e`, the nineteen pending changesets, the upgrade runbook and the continuous integration history. It also read OKRGoal's own hosted instance, which runs 0.10.0, through read-only transactions.

### 11.1 Verdict

**0.11.0 is ready to cut once the three rows in section 12 are done. Each is under a day.** Nothing else on the list should hold it.

| Check | Result |
|---|---|
| `main` | Green. CI run 48951654332 and Code scanning on `b4a7f65e` |
| Version | Nineteen changesets. `kpi-contexts-sweep.md` is a minor bump in `@openokr/db`, so the fixed group moves every package to 0.11.0 |
| Upgrade runbook | `docs/runbooks/upgrade.md` has "0.10 to 0.11". It names migration 0175, data change 0038, the 0.9 rule and the recovery query |
| Publish path | `release.yml`, `image.yml` and `.github/actions` are unchanged since `v0.10.1`, so no release candidate is needed |
| Open decisions | A-Q1 (when to ship) and A-Q2 (final scope) have no answer. Recommended below |

### 11.2 What the hosted instance showed

| # | Finding | What it means for this release |
|---|---|---|
| 1 | Ten of its twenty KPIs have no access context. Data change 0037 recorded itself complete there with 0 rows in 0.10.0, because the role that runs data changes owns the tables and is not a superuser | This is exactly the case 0038 was written for. The upgrade repairs them. Check it on the staging copy first (section 12, "After the tag") |
| 2 | `kpi_shares` holds 0 rows and `cycle_calibrations` holds 0 rows | K-Q2's condition for the 0.12.0 drop is met for that instance |
| 3 | Nobody there has chosen a language other than the workspace's. Every workspace is English | G1 (the picker on sign-up) is the change in this release most likely to matter to a new visitor. F9 and the writing-language fix do not block |
| 4 | **Almost everything the database holds was written by the scheduler about nothing.** A workspace nobody has opened in weeks gains about 385 audit rows, 385 activity rows and 480 outbox rows a day. Audit rows are append-only | Not caused by 0.11.0 and not fixed by it. It is the reason for [0.11.1](release-0.11.1.md), which should follow at once |
| 5 | The OKR Champion calls the model once an hour for every overdue objective, to draft a check-in it then throws away because a proposal is already waiting | Same. Row Q2 of 0.11.1 |
| 6 | A person who signs up and does not come back is sent a summary by email every day, and their inbox fills with one item an hour for the same overdue check-in. No reminder was ever recorded as acted on, because nothing sets that column | Same. Rows Q3, Q9 and Q10 of 0.11.1 |
| 7 | The scheduler tries a closed workspace on every tick and logs a failure each time, about 2,700 lines a week for one workspace | Same. Row Q6 of 0.11.1 |

Usage figures for that instance are with the release owner and are not written here.

### 11.3 Recommendation

1. **Answer A-Q1 with "now".** Sections 0, 2, 3a and 3b are complete. Section 3 is complete except F5 and F9, and neither changes what the release does.
2. **Cut 0.11.0 after section 12.** It carries two dependency security fixes (cross-spawn, minimatch) that are not in any published release yet.
3. **Start 0.11.1 the same week.** It is small, it needs six short decisions from Akmal, and every day without it adds rows to an audit trail that can never be pruned.
4. **Do not start new features before 0.11.1 is out.** The instance shows the next problem is what happens after a person's first day, not what the product lacks.

Where each unbuilt row goes:

| Row | Goes to | Why |
|---|---|---|
| F5 | 0.11.1, as a check before that release | It is a manual verification, not a change |
| F9 | Whenever a Malay speaker answers the 13 items | Catalogue-only. Any release can carry it |
| F3's finding (replies in English) and B4 | 0.12.0 | Both change the built-in prompts, which B-Q3 and B-Q5 govern. Both were answered on 23 December 2026 |
| O2, O3, O4 | When okri.io serves the export | Another team's deploy |
| K13 and the `cycle_calibrations` drop | 0.12.0 | Two-release rule |

### 11.4 Section 5 checks, as they stand

| Check | State on 17 December |
|---|---|
| Upgrade from 0.10.x | Green nightly, with the U2 additions. Latest run 50010405339 |
| Direct upgrade from 0.9.x | Green on 4 December (run 47260654381, baseline `v0.9.1`, Compose and Helm), on the commit that added 0175. `main` has moved since. **Row P1 runs it again** |
| Nothing reads what 0.12.0 will drop | Confirmed by search. `kpi_shares` appears only as an `exclude` entry in the portability policy. `cycle_calibrations` is read only by the person export and keeps its Drizzle definition, both on purpose (R-Q3 a) |
| Archive round trip | Covered by tests AC-40 to AC-43. No manual round trip is recorded. Not blocking |
| KPI access unchanged for people | The KPI end-to-end specs pass in CI with the fallback removed |
| okri.io import | Not done. Moved, see 11.3 |
| Full suites | CI on `b4a7f65e`, green |

### 11.5 Known issues to name in the release pull request

| Issue | Where it is tracked |
|---|---|
| An AI reply can come back in English when the member's language is Indonesian, Malay, French, Spanish, Italian, German, Portuguese or Arabic: 20 of 285 fixtures on `openai/gpt-6-luna` | [Live runs report](../report/ai-live-runs-0.11.0.md), 0.12.0 |
| The scheduler records housekeeping that did nothing, and the Champion drafts the same check-in every hour | [0.11.1](release-0.11.1.md) Q1 to Q4 |
| Mail, chat templates and the two exports were not checked in a language other than English with the worker on | F5, a 0.11.1 check |

## 12. Work left before the tag

Three rows. Each is one change in the CLAUDE.md change loop: restate it, tests first where there is code, one signed-off commit on its own branch, the local tier (`pnpm check:fast` and `pnpm test:changed`), then stop. **Do not push and do not open a pull request until Akmal says so.** Work in a worktree of `origin/main`, never in the shared checkout: other sessions build there.

### P1. Prove the direct upgrade from 0.9.1 on today's `main`

| | |
|---|---|
| Kind | A check. No branch, no commit |
| Why | Section 5 asks for it. The last run was on 4 December, before thirty-one more commits |
| Do | `gh workflow run upgrade.yml --ref main -f baseline=v0.9.1`, then find the run with `gh run list --workflow upgrade.yml --event workflow_dispatch --limit 3 --json databaseId,headSha,conclusion,createdAt` and watch it to its end with `gh run watch <id>` |
| Done when | "Upgrade on Compose (from v0.9.1)" and "Upgrade on the Helm chart (from v0.9.1)" both end in success. Report the run id. It goes in the release pull request body |
| If it fails | Read `gh run view <id> --log-failed`. If the failing line is "an audit row written with the worker on was not chained within two minutes", that is row P3: do P3 first, then run this again. Anything else: stop and report. Do not fix it inside this row |

### P2. protobufjs 7.6.6, past its two advisories

| | |
|---|---|
| Kind | `fix/protobufjs-7-6-6`. Lockfile only |
| Why | Dependabot alerts #53 (medium, GHSA-vr58-973w-rrxh, unbounded recursion in `Any.fromObject`) and #52 (low, GHSA-85hq-9rm8-3w8q). Both fixed in 7.6.6. The lockfile holds 7.6.5, and the only path to it is `@google/genai` in `packages/adapters` |
| First | `gh pr list --search "protobufjs in:title"`. If Dependabot has opened its own pull request since, stop: that one is Akmal's to merge |
| Do | Read commit `7140fafb` (cross-spawn, the same kind of change) and repeat its method. Check that `@google/genai`'s range for protobufjs admits 7.6.6 with `pnpm why protobufjs -r`. Move the lockfile entry and nothing else. If the range does not admit it, stop and ask: an override in `pnpm-workspace.yaml` is a decision |
| Changeset | A patch naming `@openokr/web`, worded like `.changeset/cross-spawn-advisories.md`. Say whether the product can reach the fault: find where the Google driver in `packages/adapters/src/drivers/ai/` hands model output to the SDK, and write what you find, not what is convenient |
| Tests | No new test. `pnpm install --frozen-lockfile`, `pnpm check:fast`, `pnpm --filter @openokr/adapters test` |
| Done when | `pnpm why protobufjs -r` shows 7.6.6 only, and the local tier is green |

### P3. The Helm check that fails now and then

| | |
|---|---|
| Kind | `fix/helm-chain-check`. Test script only |
| Why | `deploy/helm/cluster-test.sh` failed with "an audit row written with the worker on was not chained within two minutes" on the nightly Upgrade run of 15 December (49654684222) and on Dependabot #260 (run 49327489867). The release pull request runs the same script |
| Read first | Both failed logs: `gh run view 49654684222 --log-failed` and `gh run view 49327489867 --log-failed`. Then `deploy/helm/cluster-test.sh`, about lines 487 to 506 |
| The likely cause | The step writes one unchained audit row, then waits until **no** row in the table has a null `seq`. The scheduler in the same cluster writes new audit rows all the time (a drain every five minutes, four Champion runs an hour, see 0.11.1), and each is unchained for up to a minute. So "none unchained" is a moving target, and a poll every five seconds can miss every gap for two minutes |
| Confirm it | In the failed log, find the count the loop last read. If the log does not show it, add the count to the failure message as part of this change. **If the logs show the chain job itself failing on the copied row, stop and report.** That is a product defect, not a test defect, and it is not this row |
| Change | Keep the id the insert returns (`$written` already holds it). Wait for that row: `select seq is not null from audit_events where id = '<id>'`. Keep the 120 second limit and the failure message. Say in the comment above the step why the check names its own row |
| Deployment scripts | The change is under `deploy/`, so run `sh deploy/helm/check.sh`. Where kind is installed, also run `sh deploy/helm/cluster-test.sh` as CLAUDE.md describes. Say which you ran |
| Changeset | `pnpm changeset --empty`. A running instance does not change |
| Done when | The script passes locally or in CI three times in a row on the branch, and the summary says which |

### Then, Akmal

| Step | How |
|---|---|
| Merge P2 and P3 | `/merge-prs`. No Dependabot pull request is open on 18 December |
| Cut the release | `/release`. It builds the release pull request, names `@openokr/web` in the changesets that lack it, and tags the merge commit |

### After the tag

For any instance whose data changes run as the table owner and not as a superuser, which includes OKRGoal's:

| Check | How | Expect |
|---|---|---|
| 0038 ran and found work | `select name, rows_changed, completed_at from _data_changes where name = '0038_kpi_contexts_sweep'` | `completed_at` is set, and `rows_changed` is above 0 where the instance had KPIs from before 0.10.0 |
| No KPI is left without a context | The detection query in `docs/runbooks/upgrade.md`, "If a 0.9 deployment was rolled anyway" | No rows |
| An owner still sees a KPI made before 0.10.0 | Sign in as that owner and open it | It opens |

Do these on the staging copy before production. OKRGoal's staging copy holds one such KPI and its production holds ten.
