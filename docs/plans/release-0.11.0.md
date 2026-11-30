# Plan: release 0.11.0

Proposed by Agung on 30 November 2026. Release owner: Akmal.

Status: **draft for Akmal's review.** Nothing here is approved. No target date yet. Section 7 lists the decisions the review needs to answer.

0.10.0 was released on 29 November 2026 (tag `v0.10.0`). It already carries the okri.io branding, stand-alone key result check-ins and tasks with no project (#235).

This minor release does three things. It proves the okri.io import against a real company once okri.io serves the export endpoint. It finishes the second half of the KPI access change that 0.10.0 started. It closes the follow-ups that 0.10.x left open. The AI drafting benchmark runs beside it as tooling and ships nothing to a running instance.

Each numbered row is one change in the CLAUDE.md change loop. **S** is under a day, **M** is a few days and **L** is about a week or more.

## 1. okri.io import

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| O2 | An okri.io admin can connect OKRGoal and import | FlowyTeam side: PR #1419 (`okrgoal-export`) merged to `dev` and deployed on okri.io with the new catalogue. Its vendored catalogue must equal `contract/flowyteam-queries.json` as shipped in 0.10.0 | No | Outside this repo | O-Q1 |
| O3 | A real okri.io company imports without errors | Dry run, then a write run, against a copy of the okri database. Fix what the report names. Fixes land as 0.10.x patches if they are urgent, otherwise here | No | M | O2 |

## 2. KPI access, second release

[KPI access design](../design/kpi-access.md) §4 records this work for 0.11.0. It is a migration and an access change, so the design update needs "design approved" before code.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| K9 | Nothing visible. Every KPI has its own access context after the upgrade | Data change `0038_kpi_contexts_sweep` (the SQL of 0037 under a new name). A 0.11.0 migration naming it with `-- openokr:requires-data-change: 0038_kpi_contexts_sweep` | Yes, update §4 of the design | S | K-Q1 |
| K10 | Nothing visible. KPI access is decided one way only | `kpiContextResolver` becomes `ownContextResolver("kpi")`. The straggler branches of §5 in `requireKpiAccess` and `visibleKpiIds` are deleted. Query budgets checked again | Yes, same update | M | K9, K-Q1 |
| K11 | Nothing visible | Migration drops `kpi_shares` (second release of KA-D8). Remove its rows from `packages/core/src/people/export.ts:233` and `packages/core/src/portability/policy.ts:768`. Update TECHNICAL-PLAN §4 and DATABASE.md | Yes, same update | S | K-Q2 |

## 3. Follow-ups from 0.10.x

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| F1 | Nothing visible. Regressions in KPI access and language are caught | Tests for KPI AC-13 (search and MCP `search`), AC-14 (copilot and MCP `fetch`), AC-39 (AI off), and languages AC-12, AC-14, AC-18, AC-24 | No | M | None |
| F2 | Review inbox and notifications load with fewer queries | `resolveMemberLanguage` (`packages/core/src/settings/member-language.ts`) costs about five queries a call. Resolve once per request, then lower the budgets raised in 0.10.0 (`review.inbox` 17 back toward 12, `notifications.list` 7 back toward 3) | No | S to M | None |
| F3 | Copilot and agent replies are checked in every language | One live `pnpm ai:evaluate` run per locale, results recorded. Costs real money | No | S | F-Q1 |
| F4 | A webhook owner without KPI access gets a `null` summary (R17 of the KPI access design) | Decide whether `null` is right or the summary should say why. Build what is decided | No | S | F-Q2 |

## 4. Tooling beside the release

The [AI drafting benchmark](ai-drafting-quality-benchmark.md) is Agung's Q4 2026 key result. It adds a command and fixtures, and changes no running instance until B4 changes a prompt.

| # | Change | Size | Depends on |
|---|---|---|---|
| B1 | Fixed test set of 30 drafting requests | S | B-Q1 |
| B2 | `pnpm ai:benchmark --provider --model`: `draftObjective`, then the quality canon, then the pass rate. Never in CI | M | B1 |
| B3 | Baseline run on the production model | S | B2, B-Q2 |
| B4 | Prompt changes through `ai.updatePrompt`, rerun after each. This part does change every workspace, so it carries a changeset | M | B3, B-Q3 |
| B5 | Latest benchmark on the AI usage card | S | B3 |

Decisions already taken by Agung on 30 November 2026, as the benchmark plan recommends: a pass is no Block and no Warn, `draftObjective` is scored first, and the command lives in the repository beside `ai:evaluate`.

## 5. Checks before the release

| Check | How |
|---|---|
| Upgrade from 0.10.0 | Compose: `./openokr upgrade` from the `v0.10.0` image. Helm: `deploy/helm/cluster-test.sh` with the pre-upgrade hook running 0038 |
| Direct upgrade from 0.9.x | Same, from the 0.9.1 image, because PLAN §5.1 allows any jump inside a major. See K-Q1 |
| KPI access unchanged for people | The KPI access end-to-end specs pass with the straggler code removed |
| okri.io import | O3 report attached to the release pull request |
| Full suites | CI, as always |

## 6. Left out on purpose

| Item | Why |
|---|---|
| REQUIREMENTS §9 deferred items | Each needs its own owner decision; none was asked for |
| C7 of the [usability audit](../audits/okrgoal-usability-feedback-2026-11-02.md): phase 7 gaps per team | METHOD.md phase 7 does not break down by space. Changing that is a METHOD.md decision, not a fix |
| Native review of the Indonesian catalogue, the human screen-reader run | Human work, not code. Listed so it is not forgotten |
| Anything that writes back to okri.io | The FlowyTeam connect design is one-way by decision |

## 7. Decisions

| # | Question | Recommended | Cost of the recommendation |
|---|---|---|---|
| O-Q1 | Which branch does okri.io deploy from, and who deploys PR #1419 there? | Ask Akmal. O3 cannot start before it | None, but O1 ships unusable for okri.io if this waits |
| K-Q1 | PLAN §5.1 allows a direct 0.9.x to 0.11.0 upgrade. During that rollout, 0.9.x pods still create KPIs with no context. The sweep runs before the 0.11.0 pods start, so those KPIs are missed, and 0.11.0 no longer has the fallback. What happens to them? | **Run 0038 a second time as a post-upgrade data change too**, and have `kpis.get` create a missing context lazily through `ensureKpiContextInTx` instead of answering not-found. Keep the straggler read rule out | One extra data change entry and a few lines. The alternative, telling admins to stop at 0.10.x, contradicts PLAN §5.1 |
| K-Q2 | May `kpi_shares` be dropped? Migration 0026 created it, and the design says nothing ever wrote it | **Yes.** Confirm on one real instance first that the table is empty (`select count(*) from kpi_shares`) | Dropping is irreversible. If a row is found, stop and ask |
| F-Q1 | May F3 spend money on a live run per locale, and on which provider key? | Yes, one run per locale on the production model, capped at about 1 US dollar in total | About 1 US dollar |
| F-Q2 | R17: should a webhook owner without KPI access get a `null` summary? | **Keep `null`**, and add a field saying the summary was withheld for access | S |
| B-Q2 | Which model and provider key does the benchmark use? | The model OKRGoal production uses; Akmal holds the key | About 1 US dollar a run |
| B-Q3 | Does a prompt change in B4 need Akmal's approval? | **Yes.** It changes what every workspace receives | Each change waits for a review |

## 8. Suggested order

| Step | Rows | Note |
|---|---|---|
| 1 | O-Q1, K-Q1 and K-Q2 asked | Questions first, because K9 to K11 and O3 wait on them |
| 2 | F1, F2, B1, B2 | No open decisions. Can run in parallel |
| 3 | Design update for K9 to K11, then "design approved" | One change |
| 4 | K9, K10, K11 | One branch, three commits only if each is a complete change |
| 5 | O3, F3, F4, B3 | When the answers arrive |
| 6 | B4, B5 | Through the rest of the quarter |
| 7 | Section 5 checks, release pull request | Akmal merges and tags |
