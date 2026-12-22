# Removing the sample company

Status: **Design approved by Agung on 21 December 2026**, with every open question answered as recommended. (§7: Q1 b, Q2 a, Q3 a, Q4 a, Q5 a). Proposed 21 December 2026 (release 0.12.0, row H3, decision N9 answered "a) design first"). It deletes stored data and adds a table, so it waits for an explicit "design approved" before any code.

Authority: REQUIREMENTS and UIUX-PLAN S-34 (the setup wizard offers the sample company), `northwind-year-seed.md` for what the builder writes, `operation-pipeline.md` for how every write runs, `workspace-erasure.md` for the nearest existing deletion.

## 1. What exists today

| Fact | Where |
|---|---|
| The wizard's last step calls `buildDemoWorkspace()` directly, not through the registry | `apps/web/app/welcome/actions.ts`, `buildDemo` |
| The builder writes through `callAction` and `runOperation`, so every row went through the pipeline and is audited | `packages/core/src/demo/builder.ts` |
| **Every row names the person who pressed the button as its author.** The audit trail and the feed name them, on purpose | The builder's own notes |
| **No row is marked as sample.** There is no column, no ledger and no flag. The only exact trace is the seven `demo.createMember` audit rows for the invented people (no `user_id`) | `builder.ts`, `createCast` |
| `pnpm demo:prepare` recognises a sample workspace by company objective titles (`DEMO_COMPANY_TITLES`). A title can be edited, so that test is a guard, not an identity | `packages/core/src/demo/personas.ts` |
| What the builder creates: 7 members and their manager chain, spaces and space roles, the last quarter's cycle, the frame, KPIs with a category, a tree, a formula and six months of readings, a recovery objective, company and team goals with key results, dependencies, votes, check-ins and an acknowledgement, a review session with scores and a diagnostic, workflow items, comments, a reaction and a subscription | `builder.ts`, `okrs.ts`, `metrics.ts`, `last-quarter.ts` |
| Evidence | One owner erased the sample people one at a time and then closed the workspace. A second workspace still holds the sample |

## 2. Decisions

| # | Decision | Why |
|---|---|---|
| S1 | **A row is sample when the sample ledger names it.** A new table `sample_records` (`workspace_id`, `load_id`, `subject_type`, `subject_id`, `created_at`, `removed_at`). The builder writes one ledger row for each root it creates, in the same transaction as the root | Titles and authors cannot tell sample from real. A ledger can, and it costs one insert per root |
| S2 | **Only roots are recorded**: member, space, cycle, goal, KPI category, KPI tree, KPI, session, workflow item. Children (key results, check-ins, history, KPI readings, comments, votes, reactions, subscriptions, dependencies, nudges, inbox rows) go with their root | The delete paths already know a goal's children. A second list of them would drift |
| S3 | **Not sample**: the workspace itself, its settings and practice profile, the frame, the founder's member row, a cycle the workspace had before the sample was loaded, and a starting template (§7, Q3). The frame is listed in the preview with a link to edit it | These are the owner's, or were there first |
| S4 | **One step, not a choice of parts.** "Remove the sample company" removes every root of the load. The screen first shows a preview with counts per kind | Picking parts leaves a goal aligned to a removed parent, a KPI tree with half its branches, a session scoring goals that are gone. One step has no half-states |
| S5 | **Something a real person wrote on a sample root goes with it**, and the preview names it before anything is removed: "3 check-ins, 2 comments and 1 key result written by people in this workspace will be removed with the sample goals they are on." "Real" means any row the ledger does not cover, under a sample root | A comment on a sample goal has no home without the goal. Listing it first turns a silent loss into a stated one |
| S6 | **A real root that only points at sample data is kept, and the pointer cleared.** A real goal aligned under a sample goal loses its parent. A real goal in a sample space or the sample last-quarter cycle keeps that space or cycle, which is then not removed and is reported. A real goal owned by a sample person passes to the person removing the sample. A real member whose manager is a sample person loses the manager | Removing sample data never removes a real goal. "One owner per goal" (METHOD.md §1) holds throughout |
| S7 | **A sample member with somebody behind them is not removed** (a `user_id`, as `pnpm demo:prepare` gives on the demonstration instance). The removal is refused and names them | A real account is a real person, whatever the name |
| S8 | **Soft delete**, the repository default, through each kind's existing delete path. Nothing is erased in place. Soft-deleted rows leave with the workspace's erasure, as every other soft-deleted row does | One deletion rule for the repository. Invented people hold no personal data, so nothing here needs `people.erase` |
| S9 | **One registry action, `workspace.removeSample`**, through the Operation pipeline, in one transaction: the deletes, the pointer clears, `removed_at` on the ledger rows, one activity row, one audit row, and the outbox rows (search reindex, alignment recompute for the touched cycles). Signed-in only (`refuseUnlessSignedIn`), `agentSurface: false`, not on the MCP catalogue | Every write is one transaction through the pipeline (hard rule). Deleting a company's worth of rows is not something a token or an agent should start |
| S10 | **Access: `ACCESS_LEVELS.full` on the workspace context**, which a workspace administrator holds. The authorisation runs before the transaction against freshly loaded ledger rows, as the pipeline requires | The same level that loaded the sample through the wizard |
| S11 | **The audit row**: action `workspace.sampleRemoved`, target the workspace, payload `{ loadId, removed: { goals, keyResults, checkIns, kpis, kpiReadings, members, spaces, cycles, sessions, comments, ... }, realRowsRemoved: { checkIns, comments, keyResults, ... }, pointersCleared: { parentLinks, owners, managers }, keptContainers: [ids] }`. Counts only, no titles | One row a person can read, and the ledger keeps every id for whoever needs the detail. The builder's own audit rows stay: the audit trail is append-only |
| S12 | **The preview is a read action, `workspace.sampleRemovalPreview`**, same access, returning the payload S11 will write. The confirm button sends the preview's counts back, and the write refuses with `conflict` when they no longer match | Nothing removed is a surprise, and a second tab cannot change what was confirmed |
| S13 | **Where it is offered**: Settings, General, a "Sample company" block shown only while the ledger holds rows with no `removed_at`. One confirmation dialog with the preview. Every string through the message catalogue | The owner looks for it where workspace-wide actions live |
| S14 | **Loading the sample again after removal is allowed**, through the same builder, as a new `load_id` | The builder's own check (company objectives exist) still stops a second load on top of real work. Loading while the sample is still present is a no-op (`alreadySeeded`), not an error. The loading user's member is found by user account, never by directory position, because `people.directory` has no order |
| S15 | **Size.** The quarter sample is a few thousand rows, which fits one transaction. The build measures it on the real sample; if one removal runs over five seconds, stop and ask rather than batch, because batching breaks S9 | Measured, not assumed |

## 3. Workspaces that loaded the sample before this ships

The ledger does not exist for them. At least one hosted workspace holds the sample, and self-hosted ones are unknown.

| Option | What it does | Cost |
|---|---|---|
| a) No backfill | Those workspaces see no removal. The owner deletes by hand or closes the workspace | Nothing written. The known workspace stays as it is |
| b) A data change that backfills the ledger from the audit trail | Roots are the targets of the founder's audit rows written between the first `demo.createMember` and the end of that same run, with the action names the builder uses. Runs through the data-change runner, dry-run first, reports what it would record | Exact for the members. For the rest it is an inference from a time window: a real write made in that window would be recorded as sample |

Recommended: **b) with a dry run that a person reads first**, because the evidence is a real owner who wanted exactly this. It is stored data, so it is the owner's decision (§7, Q1).

## 4. Migration and data change (described, not written)

| Item | Detail |
|---|---|
| Migration | Creates `sample_records` with `workspace_id`, its row-level security policy in the same migration, a unique key on `(workspace_id, subject_type, subject_id)`, an index on `(workspace_id, removed_at)`, and soft delete like every business table. Forward-only, additive |
| Importer mapping | TECHNICAL-PLAN §7.2: "no legacy source". A sample load is not something FlowyTeam or a spreadsheet holds |
| Workspace export and portability | The table follows the workspace through export and erasure like every business table |
| Data change | Only under §3 option b. Separate from the migration, as the rules require |

## 5. Acceptance criteria

- Given a workspace that loaded the sample through the wizard after this ships, then every root the builder created has a `sample_records` row with one `load_id`.
- Given an administrator signed in, when they open the removal, then the preview shows counts per kind, the real rows that would go with sample roots, and the containers that would be kept.
- Given the administrator confirms, then every sample root and its children are soft-deleted in one transaction, the ledger rows get `removed_at`, and one `workspace.sampleRemoved` audit row and one activity row are written.
- Given a real goal aligned under a sample goal, when the sample is removed, then the real goal remains and has no parent.
- Given a real goal in the sample's last-quarter cycle, then the cycle is kept and the audit payload lists it in `keptContainers`.
- Given a real goal owned by a sample person, then after removal it is owned by the administrator who removed the sample.
- Given a real comment on a sample goal, then the preview names it in the count, and after removal it is gone with the goal.
- Given a sample member with a user account, when removal is asked for, then it is refused with a message naming that member and nothing is removed.
- Given a member without full access, or a caller using an API token or an agent, when they call `workspace.removeSample`, then it is refused and nothing changes.
- Given the preview was read and a real check-in was then added to a sample goal, when the stale confirmation arrives, then it is refused with `conflict`.
- Given the removal failed partway, then nothing was removed (one transaction).
- Given the sample was removed, when the owner loads it again from the wizard on an empty workspace, then a new `load_id` is recorded.
- Given a workspace with no unremoved ledger rows, then the block on Settings, General is not shown.

## 6. The fallback N9 names

If this design is not approved in time for 0.12.0, N9's option b applies: **the wizard stops offering the sample company until removal exists.** The change is one line, the `demo` entry in `STEPS` in `apps/web/app/welcome/wizard.tsx`, plus the step's catalogue strings left unused, and the e2e spec that walks the wizard. `pnpm db:seed` and `pnpm demo:prepare` are operator commands and stay. The starting templates step stays, so a new workspace still has a way to start with something in it.

## 7. Open questions

| # | Question | Options | Recommended |
|---|---|---|---|
| Q1 | Workspaces that loaded the sample before this ships (§3) | a) No backfill. b) Backfill the ledger from the audit trail, dry run first | **b)** |
| Q2 | Real writes on sample roots (S5) | a) Removed with the root, named in the preview first. b) Refuse removal until the owner moves or deletes them. c) Keep them detached | **a)**. b) blocks the owner on rows they may not care about; c) leaves comments on nothing |
| Q3 | Is a starting template sample data? | a) No, it is the owner's starting quarter and is meant to be edited. b) Yes, record it in the ledger too | **a)** |
| Q4 | Undo inside the product | a) None: soft-deleted rows stay until the workspace is erased, and an operator can restore from them. b) An undo for 24 hours | **a)**. An undo is a second feature with its own design |
| Q5 | Should `pnpm db:seed` (the Northwind year, the demonstration instance) also write the ledger? | a) No, an operator built it on purpose. b) Yes, the same builder rule | **a)** for 0.12.0 |

## 8. Specification change to make on approval

| Document | Change |
|---|---|
| TECHNICAL-PLAN §4 and DATABASE.md | The `sample_records` table |
| TECHNICAL-PLAN §7.2 | `sample_records`: no legacy source |
| UIUX-PLAN S-34 and the Settings, General screen | The sample company can be removed, and where |
| REQUIREMENTS (setup) | If it names the sample company, one sentence that it can be removed |

## 9. As built (21 December 2026)

Where the build differs from §2 to §4, decided with the coordinator on 21 December 2026. Each row is a deviation the owner should read.

| # | Design said | Built | Why |
|---|---|---|---|
| B1 | S1: one ledger row per root, in the same transaction as the root | The builder notes each root as it is created and writes the whole ledger in **one operation at the end of the load** (`demo.recordSample`, one audit row). A load that fails partway still writes the ledger for what it created before the error is rethrown | Every root is written by `callAction`, which opens its own transaction; the builder cannot join it. The ledger row's `created_at` is the load's cutoff (B2) |
| B2 | S5: "real" is any row the ledger does not cover, under a sample root | A **real child** is a child created **after its root's ledger row**. Children are never recorded (S2), so S5 read literally would make every child real | The cutoff is the end of the load, so a comment the builder wrote is sample and one somebody wrote later is real |
| B3 | §3 option b: a data change, dry run first, that a person reads | The data change `0039_backfill_sample_records` runs through the data-change runner like every other, unattended in the upgrade hook. **The dry run is the removal preview**, which every removal shows before anything is removed. The script records only roots it can prove from the audit trail and counts what it left out | Writing ledger rows deletes nothing and is idempotent. Backfills go through the runner only (CLAUDE.md) |
| B4 | S6 lists parent links, owners and managers | Also cleared: a real goal's **reviewer** who is a sample person, a real KPI's **parent KPI** that is sample (counted as a parent link), a real KPI **owned** by a sample person (passes to the remover, counted as an owner), and a kept cycle's **sponsor or facilitator** who is a sample person. The audit payload's `pointersCleared` gains `reviewers` and `facilitators` | The provisioned cycle and the sample's last quarter name Priya as facilitator; leaving the pointer would show a removed person |
| B5 | S6: a sample space or cycle holding a real goal is kept | Kept containers are a sample **space** holding a real goal, KPI or session, or any task or initiative (the sample writes neither), a sample **cycle** holding a real goal or session, a sample **KPI category** or **KPI tree** holding a real KPI. Their ledger rows are closed with the rest, so the card disappears and the container is the owner's from then on | One rule for every container kind |
| B6 | S8: through each kind's existing delete path | Only goals have one (`goals.delete`). The removal stamps `deleted_at` on each root, as that path does, and stamps a goal's key results with the same instant so `goals.restore` brings them back. Check-ins, comments, KPI readings and the rest stay as they are under a deleted root, which is what `goals.delete` already does. Space memberships of a removed space or person are stamped too | KPIs, trees, categories, sessions, cycles, spaces and members have no delete action to call |
| B7 | S11: `loadId` | The payload carries `loadId` (the first) and `loadIds` (every open load), because a backfilled load and a wizard load could both be open | Rare, but not impossible |
| B8 | §4: one migration | Migration 0180 also checks `subject_type` against the ten root kinds the removal knows how to stamp | A kind the removal cannot remove must not be recorded |
| B9 | Q5: an operator seed writes no ledger | True for the builder. Data change 0039 **cannot** tell a `pnpm db:seed --quarter` load from a wizard load: same builder, same person, same audit trail. It records both. The Northwind year (`pnpm db:seed`) is not recorded, because it creates twelve people, not seven. A recorded operator load only offers removal, with the preview first | Nothing in the trail differs, and guessing would break the rule to record only what is proven |

**Acceptance as built.** §5 holds with B2's reading of "real". The stale-confirmation test uses a comment rather than a check-in; both change the counts the confirmation carries.
