# @openokr/db

## 0.11.0

### Minor Changes

- [#244](https://github.com/open-okr/open-okr/pull/244) [`f7b9006`](https://github.com/open-okr/open-okr/commit/f7b90069b936a90dbfcb4bbd0dc14f1b37776256) Thanks [@agungksidik](https://github.com/agungksidik)! - Every KPI must now have its own access context. Migration 0175 runs data change 0038 first, which gives any KPI still without one its context and bindings and moves the feed rows 0.10 wrote on the workspace context, then refuses the upgrade while a KPI still has none. 0038 also does the work 0037 skipped on an instance whose data changes run as the table owner rather than a superuser.
  
  Upgrade note: from 0.10 a rolling upgrade is safe. From 0.9, stop the old pods before upgrading (Compose does this already; on Helm scale the deployments to 0 first). See the upgrade runbook, "0.10 to 0.11".

### Patch Changes

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `kpi_shares` table is no longer read. A workspace archive leaves it out, and the personal data export no longer names it. An archive from 0.10.x that still lists the table imports as before. The table stays in the database until 0.12.0 drops it.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`1af1e30`](https://github.com/open-okr/open-okr/commit/1af1e30e9c7a5a06f3e8396b5837ae3df4a7000f) Thanks [@agungksidik](https://github.com/agungksidik)! - The horizon note, run and revisit lines on the cycle guidance rail, the AI budget refusals, and the OKR Coach's and the OKR Champion's lines in the agent run log now read in the member's language. Coach and Champion runs written before this release keep their English log. Labels returned through the API stay English.
- Updated dependencies []:
  - @openokr/config@0.11.0

## 0.10.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.10.1

## 0.10.0

### Minor Changes

- [#234](https://github.com/open-okr/open-okr/pull/234) [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace admin can connect OKRI.io over OAuth with PKCE, approved by an OKRI.io company admin, and disconnect it again. The access token is envelope-encrypted, re-wrapped by `pnpm keys:rotate`, never logged and never returned, and a disconnect revokes it at OKRI.io. Migration 0174 adds `import_connections` with row-level security. Three new instance settings: `OPENOKR_FLOWYTEAM_URL` (empty means https://okri.io, and `off` hides the connect step), `OPENOKR_FLOWYTEAM_CLIENT_ID` and `OPENOKR_FLOWYTEAM_CLIENT_SECRET`.

### Patch Changes

- [#223](https://github.com/open-okr/open-okr/pull/223) [`97a935d`](https://github.com/open-okr/open-okr/commit/97a935dec5b970c66b94afd6804c4d9993b83c17) Thanks [@agungksidik](https://github.com/agungksidik)! - Existing KPIs receive their access contexts and owner bindings.
- Updated dependencies []:
  - @openokr/config@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.9.0

## 0.8.1

### Patch Changes

- [#212](https://github.com/open-okr/open-okr/pull/212) [`2402aca`](https://github.com/open-okr/open-okr/commit/2402acae10d5434d7af6f4addf9e02ffc254b57d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:change run` works again. 0.8.0 refused `run` as an argument it did not know, so an upgrade script written for an earlier version, which needed it, stopped halfway at the data changes. `run` is now accepted as the name of the default, which runs every script not yet complete, and the usage line says so. `run --status` is refused as a usage error, since the two ask for opposite things.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`bf4ae58`](https://github.com/open-okr/open-okr/commit/bf4ae5818f1d97dff8f1e42a10192e3d56d75593) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Check-ins, key results and blockers now reach search and the copilot. Each of these writes recorded its activity against the objective or the space, and only that was indexed, so no check-in, and no key result or blocker after it was created, could be found by search or used by the copilot to answer a question. Objectives and key results created by carrying kept objectives into the next cycle, or by launching a KPI's recovery, are indexed too. After upgrading, run the data changes (`./openokr data-change`, or `pnpm db:change`) to queue what was written before: data change 0035 queues every check-in, key result, blocker and objective that neither index holds, and the relay indexes them in the background. An instance whose AI provider can embed text pays for those embeddings once.
- Updated dependencies []:
  - @openokr/config@0.8.1

## 0.8.0

### Minor Changes

- [#206](https://github.com/open-okr/open-okr/pull/206) [`06a4ef3`](https://github.com/open-okr/open-okr/commit/06a4ef30127da7876cb40465d56de7beebf8be65) Thanks [@agungksidik](https://github.com/agungksidik)! - A person can delete their own account from the foot of Your account. Confirmed with their password, or a fresh sign-in for an account with none, it signs them out everywhere and runs 14 days later; signing in again before then keeps the account. When it runs, every workspace they belong to erases them as an administrator's erasure does, what they wrote stays under a placeholder name, each workspace's administrators and their manager are told what now needs an owner, and the account is anonymised. Refused for demonstration accounts, members a directory manages, and the last owner of any workspace. Migration 0167 adds `account_deletions`; the scheduler runs due deletions every hour, and `pnpm account:delete-due` runs them now.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1) Thanks [@agungksidik](https://github.com/agungksidik)! - A single sign-on domain can be proved with a DNS TXT record. Enforcement can be turned on only for verified domains, a free-mail domain can never be verified, one workspace on an instance owns a verified domain, and a new password sign-up on a verified, enforced domain is refused. Verified domains are checked again every day and lose verification after three failed checks. Connections that already enforce keep enforcing for their members. An instance administrator can mark a domain verified by hand on an instance with no public DNS.

### Patch Changes

- Updated dependencies [[`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9)]:
  - @openokr/config@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.5.0

## 0.4.0

### Minor Changes

- [#131](https://github.com/open-okr/open-okr/pull/131) [`81676aa`](https://github.com/open-okr/open-okr/commit/81676aaf950d5b45db102005539015c04af9ec4a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Session prose is stored as documents only.
  
  The monthly review's shifts and decisions, the quarterly review's management
  answers and private stage notes, the weekly note for leadership and the
  revalidation's two notes were written twice in 0.3, as a document and as
  plain text. Migration 0144 drops the plain text. It first checks that every
  piece of prose has its document, and if any does not, as on an instance that
  came straight from 0.2, it refuses before dropping anything and names what is
  waiting: run `pnpm db:change`, then start again. Nothing a person sees
  changes.
  
  `sessions.setShifts`, `sessions.recordDecision`,
  `sessions.setManagementAnswer`, `sessions.setStageNote`,
  `sessions.setCoordinatorNote` and `workflow.setRevalidation` take editor JSON
  only and refuse a string, as the 0.3 notes announced. The read actions keep
  their plain text fields, computed from the document.

### Patch Changes

- [#130](https://github.com/open-okr/open-okr/pull/130) [`e717b8f`](https://github.com/open-okr/open-okr/commit/e717b8fb88600e9fb2930590e18be2ecb736eddc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace archive from an earlier release imports cleanly into this one.
  
  A column the archive carries that this release no longer has is left out of
  each row, and the preview says which, where the row used to fail and be
  counted as skipped. Session prose an earlier release stored as plain text
  arrives as a document with the same paragraphs, so moving a 0.2 workspace
  into a later release loses none of it.
  
  `pnpm db:change` also counts a data change as done once the migration that
  removed the columns it read has run and found nothing left to convert.
- Updated dependencies []:
  - @openokr/config@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.3.1

## 0.3.0

### Patch Changes

- [#122](https://github.com/open-okr/open-okr/pull/122) [`37a1fdc`](https://github.com/open-okr/open-okr/commit/37a1fdc1cbb3369deefc3985cc31e82ec40f5276) Thanks [@agungksidik](https://github.com/agungksidik)! - The account the setup wizard creates is verified, so an instance with mail
  configured before its first run no longer locks its operator out.
  
  With mail configured, a verified address is required to sign in, and the
  wizard's account was created unverified: finishing setup failed, and every
  later sign-in was refused with the same words as a wrong password. The first
  account is now created verified and signed in straight away. The data-change
  `0025_verify_first_account` verifies the earliest account on an existing
  instance (run `pnpm db:change`). A correct password on an unverified address
  now says to open the confirmation link instead of "Those details did not
  match".

- [#122](https://github.com/open-okr/open-okr/pull/122) [`760b0a7`](https://github.com/open-okr/open-okr/commit/760b0a7d5cd65266688d9770afaf87394894bd0b) Thanks [@agungksidik](https://github.com/agungksidik)! - A KPI's healthy and watch thresholds follow the workspace unless the KPI sets
  its own, so moving them on Rhythm recolours existing KPIs.
  
  Each KPI used to copy the workspace's thresholds when it was created, so a
  change on /admin/rhythm reached only KPIs created afterwards. Migration 0139
  makes both columns optional, where empty means the workspace's current value,
  and changing either threshold recomputes every KPI that follows it. A KPI
  given its own line through `kpis.update` keeps it; sending null returns it to
  the workspace. Run `pnpm db:change` after upgrading: data change
  `0026_kpi_corridor_follows_workspace` clears every stored line that equals
  the workspace's current one or the canon's 90 and 70, and rereads the band
  of each KPI judged on the ratio.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`04bddd1`](https://github.com/open-okr/open-okr/commit/04bddd137037b8427c32c6af5248c6114f7eda9c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A weekly session's note for leadership is written with the editor.
  
  The coordinator's note can carry bold, lists and links. The digest, its
  narration and a post to the space's channel still carry it as one line
  after "For leadership:". Migration 0142 adds a document column beside it,
  and data change 0031 (`pnpm db:change`) turns every note written before
  into a document with the same paragraphs; until it runs, each reads exactly
  as before.
  
  For this release the note is written twice, the document and its plain
  text, so the release before still reads it during an upgrade.
  `sessions.setCoordinatorNote` takes editor JSON, and still takes plain
  text, which is wrapped as a document; `sessions.digest` returns
  `noteDocument` beside the plain `note`. The plain column, and the plain
  text input, go a release later. `RichTextField` takes `hideLabel`, for a
  field a heading beside it already names.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`0020453`](https://github.com/open-okr/open-okr/commit/0020453719e5ac8bf330e4d185f9f7e46322be81) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A monthly review's shifts note and its decisions are written with the editor.
  
  The resource or priority shifts and each decision can carry bold, lists and
  links, and a decision shows as written on the review, the goal page and the
  cycle page. Migration 0140 adds a document column beside each, and data
  changes 0027 and 0028 (`pnpm db:change`) turn every note and decision
  written before into a document with the same paragraphs; until they run,
  each reads exactly as before.
  
  For this release both are written, the document and its plain text, so the
  release before still reads them during an upgrade. `sessions.setShifts` and
  `sessions.recordDecision` take editor JSON, and still take plain text, which
  is wrapped as a document; the read actions return `shiftsDocument` and each
  decision's `textDocument` beside the plain text. The plain columns, and the
  plain text input, go a release later.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`376b799`](https://github.com/open-okr/open-okr/commit/376b799a9ff7223868645d8050cc9fc233b60d7c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A quarterly review's management retro answers and the facilitator's private
  stage notes are written with the editor.
  
  Each answer and each note can carry bold, lists and links, and an answer
  shows as written on the review. The minutes still give each answer on one
  line. Migration 0141 adds a document column beside each answer, and data
  changes 0029 and 0030 (`pnpm db:change`) turn every answer and stage note
  written before into a document with the same paragraphs; until they run,
  each reads exactly as before.
  
  For this release an answer is written twice, the document and its plain
  text, so the release before still reads it during an upgrade. A stage note
  lives in a map with no second column, so the release before shows a note
  written in this one as empty; the facilitator alone reads it.
  `sessions.setManagementAnswer` and `sessions.setStageNote` take editor JSON,
  and still take plain text, which is wrapped as a document;
  `sessions.managementRetro` returns each answer's `bodyDocument` beside the
  plain text, and `sessions.read` returns each stage note as a document. The
  plain column, and the plain text input, go a release later.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`832595b`](https://github.com/open-okr/open-okr/commit/832595bf39d5f4996567a3bb7d1813a4fec34a32) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A quarter's revalidation notes, what changed and the focus areas, are
  written with the editor.
  
  Both notes can carry bold, lists and links. A member who cannot edit the
  cycle sees them as written rather than as a form they cannot submit.
  Migration 0143 adds a document column beside each, and data change 0032
  (`pnpm db:change`) turns every note written before into a document with
  the same paragraphs; until it runs, each reads exactly as before.
  
  For this release each note is written twice, the document and its plain
  text, so the release before still reads it during an upgrade.
  `workflow.setRevalidation` takes editor JSON, and still takes plain text,
  which is wrapped as a document; `workflow.read` returns
  `revalidationDocuments` beside the plain `revalidation`. The plain columns,
  and the plain text input, go a release later.
- Updated dependencies []:
  - @openokr/config@0.3.0

## 0.2.0

### Minor Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`fecd1c1`](https://github.com/open-okr/open-okr/commit/fecd1c18556e938627c4f5094b22a751297aedca) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stage 9 of the quarterly review is "Keep, modify, abandon or defer"
  (METHOD.md §8.8). An objective now closes as one of five decisions:
  achieved, keep, modify, defer or abandon, each with its meaning on the
  screen. An unfinished aspirational objective shows "Proposed: Keep" where
  the workspace carries forward, and the room still chooses.
  
  A deferred objective is fed forward to the next cycle's issue list when the
  cycle is archived, at the carry-forward impact, once.
  
  Migration 0136 widens the close decision on goals and on review decisions.
  Every stored decision stays valid.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`bf256ef`](https://github.com/open-okr/open-okr/commit/bf256eff36f8e8b601559bc381c624b2fa2ad9eb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Closing a cycle carries every kept or modified objective into the next one
  as a draft (METHOD.md §8.9). Each key result starts from the last value it
  recorded, with the same target. A milestone already done stays behind, and
  a measured baseline comes back as a metric with its target to set. The
  draft is an ordinary objective: it passes Phase 4's checks and Phase 5's
  gates like any other, and one somebody deletes stays deleted. An objective
  whose champion has left is named on the closed cycle instead of carried.
  
  A deferred objective reaches the issue list whether it was deferred at the
  review or from its own page, whichever was decided later. The lowest
  process-health statement is now called the next cycle's improvement action
  in phase 3.
  
  Stage 10 of the quarterly review is "Learnings". The minutes report the
  committed key results met apart from the cycle score, on the screen and in
  both exports.
  
  Migration 0137 adds `goals.carried_from_goal_id`, nullable, with a unique
  index per cycle. `cycles.feedForward` and `cycles.close` report `drafts`
  and `notCarried`, and `workflow.read`'s closure reports `carriedDrafts` and
  `notCarried`. `sessions.minutes` reports `summary.committed`.

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.0
