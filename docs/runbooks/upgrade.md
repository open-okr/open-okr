# Upgrading, and how to go back

## Before you upgrade

Nothing. `./openokr upgrade` takes a backup itself and refuses to proceed
without one.

That refusal is the whole shape of this document. Migrations are
forward-only, so the moment one applies, the previous image is looking at a
schema it does not know. **"Run the previous tag" is not a rollback.** Starting the old image against
the new database is a second failure on top of the first.

```
cd deploy/docker
./openokr upgrade
```

The helper takes the backup, keeps the last three, pulls, and restarts.
Migrations run in the entrypoint, take an advisory lock, and are safe to
repeat and safe with more than one replica. Once the instance is healthy
again it runs the data changes the release brought, to the end, and prints
what ran ([backfills](#backfills-never-hold-up-a-boot)).

## If your database is backed up somewhere else

```
OPENOKR_SKIP_BACKUP=1 ./openokr upgrade
```

A variable rather than a flag, because it is a thing you decide once about a
deployment and not something to think about on each upgrade. Use it when an
external Postgres has its own backups, and not to get past a backup that
failed: a failing backup on upgrade day is the backup you were about to need.

## Going back

```
./openokr down
OPENOKR_IMAGE=<the previous tag> docker compose create app
docker compose up -d --wait db
./openokr restore <the backup directory the upgrade wrote>
OPENOKR_IMAGE=<the previous tag> ./openokr up
./openokr status
```

In that order. `restore` stops and starts the application container that
already exists, and that container runs the migrations when it starts. If the
container is still on the new image, it migrates the restored database forward
again. Creating the container on the previous image first, without starting
it, means the new image never runs against the restored data. The schema
moved, so the old image cannot read the new database until the restore has
put the old one back.

The backup directory is self-contained and sealed with the instance's root
key: a database dump, the blob storage, a manifest and a checksum. `restore`
refuses a damaged one rather than restoring half of it.

## How far behind you can be

Any release upgrades directly to any later release in the same major, with no
stops in between. Crossing a major means stopping at the last release of the
current major first.

That direct jump is what lets old migrations retire at a major boundary.
Without it every migration ever written would have to stay runnable forever.

## What is checked, and by whom

| Check | Where | What it catches |
|---|---|---|
| `pnpm db:lint` | every commit | A migration that drops or renames a column without saying which earlier release added the replacement. On Kubernetes, pods of two releases serve together during a rollout, so a silent drop breaks every request those pods are serving |
| The upgrade matrix | nightly, and on demand | A real instance on the baseline, seeded through the product, upgraded to the current commit. Asserts the workspace is intact, the audit trail has not shrunk, and a backup exists |

The linter runs first on purpose. The matrix's own worst case is a migration
that drops a column the baseline still reads, and that is a migration the
linter should already have refused hours earlier, on the commit that wrote
it.

## Backfills never hold up a boot

Schema migrations run on start. Data changes run separately, once the new
release is serving: `./openokr data-change` on Docker Compose, or
`pnpm db:change` from a checkout. Either runs every script not yet complete
and names what it ran, or says nothing was left. A boot is never held open by
a long backfill, with one exception below.

**On Docker Compose `./openokr upgrade` runs them for you** (plan 0.8.0 H10g),
after the health wait, so the instance is already serving the new release
while they run. To the end rather than to a budget: you are watching the
terminal, and stopping it with Ctrl-C loses nothing, because each batch
commits and the next run resumes. A script that fails leaves the upgrade
done and the instance serving, names the script, and exits non-zero; fix the
cause and run `./openokr data-change`. To leave them for a quieter hour:

```
OPENOKR_SKIP_DATA_CHANGE=1 ./openokr upgrade
```

prints what is pending instead, as `./openokr status` does.

**On Kubernetes the chart runs them for you.** After each install and
upgrade a Job, `<release>-data-change-<revision>`, runs every script not yet
complete for up to `dataChanges.timeBudgetSeconds`, 240 by default. At the
budget it stops between two batches, says which scripts are left, and exits
cleanly; nothing is lost, and the next upgrade resumes them. To finish them
now:

```sh
kubectl -n <namespace> exec deploy/<release> -- \
  node --experimental-strip-types --no-warnings \
  /app/migrator/packages/db/src/bin/data-change.ts
```

A script that fails fails the release, as a failed migration does, and the
Job is kept for its log: `kubectl -n <namespace> logs job/<release>-data-change-<revision>`.
With `--atomic` (`--rollback-on-failure` in Helm 4) Helm then rolls the pods
back too. That is safe, because the previous release runs against the new
schema, but it rolls back the application for a backfill's bug, so read the
Job's log before you retry. `dataChanges.enabled=false` turns the hook off,
and then the `kubectl exec` line above is how they run.

**The exception: a backfill a migration needs.** A migration that tightens a
column, such as 0.8.0's not-null on `short_id`, cannot apply while rows are
still waiting for the backfill that fills it. Such a migration names that
data change, and when this instance has not finished it, the migrator runs it
first, in its own batches, then applies the migration. Only then, and only on
an instance that skipped that data change. The start log names it, with its
batches, rows and seconds:

```
openokr: 0165_short_ids_not_null.sql needs data change 0034_short_ids first, which has not run here. Running it now: ...
openokr: 0034_short_ids finished: 3 batch(es), 2412 row(s) changed, in 1.8s.
```

Stopping it part way loses nothing: the next start resumes it.

`./openokr status` names the data changes not yet complete, and
`pnpm db:change --status` does the same from a checkout. Both only read, so
they are safe to run while a data change is going.

Run it with `OPENOKR_ENCRYPTION_KEY` in the environment. The data change that
seals identity-provider tokens stored before they were encrypted needs the
root key, and refuses to finish without it rather than report them sealed.
[Security](../admin/security.md#what-is-encrypted-at-rest) says more.

## 0.11 to 0.12.0

Two migrations drop tables nothing reads any more: **0176** drops `kpi_shares` and **0177** drops `cycle_calibrations`. Both held 0 rows on the hosted instance on 18 December 2026. Nothing needs setting.

| Change | What you notice |
|---|---|
| `kpi_shares` dropped (0176) | Nothing. KPI shares have been access bindings since 0.10 |
| `cycle_calibrations` dropped (0177), `workflow.read` | The response no longer has the `calibration` key, which was always `null` since 0.11. A client that reads it gets `undefined`. During a rolling upgrade, a person export answered by a 0.11 pod after 0177 ran fails with "relation cycle_calibrations does not exist". It writes nothing, so nothing is lost: ask again once every pod is on 0.12 |
| `sample_records` added (0180), data change 0039 | Nothing. A workspace that loaded the sample company from the setup wizard before 0.12.0 gets a Sample company card on Admin, General, which removes it after a preview. 0039 records the sample from the audit trail, only what it can prove, and reports what it left out as skipped rows. It deletes nothing, so it runs with the other data changes after the upgrade |
| When the first check-in is due | An objective written before its cycle runs is first due after the set is published, or after the team publication window closes. Dates already set stay, until that set is published inside the window |
| Mail and chat for people who stopped (0183) | A member with no activity for 14 days, or for two of their check-in periods where that is longer, gets reminders in the inbox only and no daily summary. The weekly digest is still sent. Anything they do ends it. To turn it off, set the days of "Dormant member hold" to 0 in the rhythm settings. 0183 also builds an index on `activities`, which blocks writes to that table while it runs, so upgrade a large instance at a quiet hour |
| Scheduled agent runs that do nothing | Admin, Agents no longer lists them, and `agents.runChampion` and `agents.runCoach` answer `runId: null` for one. A run you start yourself is still listed |
| Data change 0040 | Older duplicate reminders in the inbox turn read. The newest one for each person, subject and kind of rule stays unread. Nothing is deleted, and it runs with the other data changes after the upgrade |
| Sign-in from an AI agent (0178, 0179, 0181) | A person may sign up or sign in from their own agent, by email, at `/api/mcp?signin=email`. **On by default, and it follows the registration policy the instance already has**: an instance that takes invited people only still takes nobody else. It needs a mail transport, except to claim a fresh instance with the setup code. To turn it off, use the "Sign-in from AI agents" card on Admin, General, or set `OPENOKR_AGENT_SIGN_IN=off`. The limits and lifetimes have defaults and no screen ([agent-sign-up.md](../design/agent-sign-up.md) §9) |
| Who may change instance settings | Only a member with full access to the instance's first workspace. Before, the owner of any workspace could. On a cloud it is the operator, as it was |
| Account mail | Confirming an address, changing a password or a sign-in email, and deleting an account are mailed in the person's language, then the instance's, then English. They always used the instance's | Nothing |
| Mentions and grouped notifications | A mention set to "immediate", which is the default, is now mailed at once. Before, no mail went. Grouped notifications go by the channel each person chose, where they always went by mail: people who chose a chat channel get them there, and people who chose "In the product only" stop getting that mail |
| Housekeeping rows in the feed | Digest drains, sweeps and scheduled agent runs no longer show in the feed, older ones included, because the filter is on the read. The audit rows already written stay: the trail is append-only |
| Inbox reasons `session` and `reminder` added (0184) | Nothing. A client that reads `reason` from the notification actions, or asks for `check_in` to list every reminder, now finds session reminders under `session`, acknowledgement reminders under `review` and the rest under `reminder`. Data change 0041 files the items already written the same way, and leaves read and unread as they are. During a rolling upgrade a 0.11 pod shows the new word untranslated |

## 0.10 to 0.11

One migration, **0175**, which changes no schema, and one data change,
**0038**, which the migration runs first when it has not run. Nothing needs
setting. Every KPI now has an access context of its own, and 0.11 has no
fallback for one that does not: a KPI without a context is shown to nobody,
its owner included. The steps below make sure that cannot happen.

### Migrations and data changes

| Step | What it does | What you do |
|---|---|---|
| Data change 0038 | Repeats what 0037 did in 0.10 for any KPI that still has no context: creates the context, a view binding for every human member and a full binding for the owner, and points the KPI's search entries and feed rows at it. It also moves the feed rows 0.10 wrote about such a KPI on the workspace's own context. Batched by workspace, and a second run changes nothing | Nothing. Migration 0175 runs it before applying, so the start waits for it ([the exception](#backfills-never-hold-up-a-boot)): seconds on an ordinary instance |
| Migration 0175 | Counts live KPIs with no context and refuses the upgrade when there are any, naming the count. It should never fire on the paths below | Nothing, unless it refuses. Its message says what to do: remove 0038's ledger row (`delete from _data_changes where name = '0038_kpi_contexts_sweep'`) and start again, and the migrator runs 0038 before the migration |

0038 also covers an instance where 0037 changed nothing in 0.10. 0037 read
the tables without a tenant setting, so when the role that runs data changes
is the table owner rather than a superuser it found no workspace and
recorded itself complete. 0038 opens each workspace as the application does.

### From 0.10: a rolling upgrade

A 0.10 pod gives every KPI it creates a context, so pods of both releases may
serve together while Helm rolls the deployment. Nothing to do.

### From 0.9: stop the old pods first

A jump from 0.9 straight to 0.11 is **not** a rolling upgrade. A 0.9 pod
creates a space KPI with no context, and one created after 0038 ran is
invisible in 0.11.

| Deployment | What to do |
|---|---|
| Compose | Nothing extra. `./openokr upgrade` stops the old container before the new one starts |
| Helm | Scale the web and worker deployments to 0 first, then upgrade: `kubectl scale deployment <fullname> <fullname>-worker --replicas=0`, where `<fullname>` is the name `kubectl get deployments` shows for the release, then `helm upgrade` as usual. The pre-upgrade hook runs the migrations, and 0038 with them, before any new pod serves. The upgrade sets the replica count back. With autoscaling on, the chart leaves the web replica count to the autoscaler, which does not act on a deployment at 0, so scale the web deployment back to your minimum by hand after the upgrade |

### If a 0.9 deployment was rolled anyway

KPIs created by a 0.9 pod after the hook finished are invisible. Find them
with this query, as the database admin role. It lifts the row-level floor for
its own transaction only, because a role that owns the tables and is not a
superuser sees no rows under it, and would read 0 here:

```sql
begin;
alter table workspaces no force row level security;
alter table kpis no force row level security;
alter table access_contexts no force row level security;
select w.slug, count(*) as kpis_without_context
  from kpis k
  join workspaces w on w.id = k.workspace_id
 where k.deleted_at is null
   and not exists (
     select 1 from access_contexts c
      where c.workspace_id = k.workspace_id
        and c.resource_type = 'kpi'
        and c.resource_id = k.id
        and c.deleted_at is null)
 group by w.slug
 order by w.slug;
rollback;
```

On Compose: `docker compose exec -T db psql -U openokr -d openokr` and paste
it. No rows means nothing to recover. The `rollback` puts the floor back.

For each workspace it names, recover through a workspace archive:

1. Stop the 0.9 pods if any still serve, so no more KPIs arrive without a
   context.
2. As an administrator of the workspace, take an archive in **Admin >
   Backups**, files included.
3. Create a new, empty workspace and, as its administrator, import the
   archive in **Admin > Imports**. Run the dry run first. Its report counts
   the KPI access contexts the import will create under `kpiAccess`.
4. Import for real. Every KPI arrives with its own context, the standard
   binding and its owner's binding, and its feed rows point at it.
5. Check that the owners see their KPIs, then move people to the new
   workspace and close the old one.

## 0.10.0 to 0.10.1

A security patch with nothing to do but upgrade. No migration and no data
change. The XML library the SAML sign-in uses moves to fast-xml-parser 5.12.1,
so a crafted SAML response can no longer keep the server busy. Only an
instance with a SAML connection was exposed. Upgrade it first.

## 0.9 to 0.10

Three migrations, **0172 to 0174**, all additive, and one data change,
**0037**, which Compose and Helm run for you. Nothing needs setting on an
instance that is already set up. Two things change what people see: a guest
now sees only the KPIs shared with them, and the interface comes in ten
languages. Read [KPIs and guests](#kpis-and-guests) before you upgrade if
your workspaces have guests.

### Migrations

None of the three drops, renames or rewrites anything, so a rolling upgrade is
safe: pods still on 0.9 keep working against the new schema.

| Migration | What it does | What you do |
|---|---|---|
| 0172 | Widens the check on `access_bindings.tag` to admit `owner` and `share`, the two tags access to one KPI is written with. Every existing row still satisfies it | Nothing |
| 0173 | Widens the check on `workspace_members.language` from two codes to the ten shipped languages. Every existing value still satisfies it. A 0.9 pod reads a member saved in a new language without an error, and sends that member's mail in English | Nothing |
| 0174 | Creates `import_connections`, a workspace's connection to OKRI.io for importing in the browser, with row-level security and its tenant policy in the same migration. The access token is envelope-encrypted, so `pnpm keys:rotate` re-wraps it | Nothing |

### Data changes

| Data change | What it does | What you do |
|---|---|---|
| 0037 | Gives every existing KPI an access context of its own: a view binding for every human member, and a full binding for its owner. Then it points the KPI's search entries and feed rows at that context. Batched by workspace, and a second run changes nothing | Nothing on Compose or Helm, which run it [as every data change runs](#backfills-never-hold-up-a-boot). From a checkout, `pnpm db:change`. `./openokr status` names it until it has finished |

Until 0037 reaches a KPI, every human member sees that KPI as in 0.9, and a
guest does not see it at all. A Member who owns such a KPI cannot change its
owner until then. The fallback stays for all of 0.10.x, because a 0.9 pod can
still create a KPI while the data change runs.

### KPIs and guests

| Who | 0.9 | 0.10 |
|---|---|---|
| Owner, Admin, Member, Viewer and custom roles | Every KPI | Every KPI, as before |
| A guest | Every KPI in the workspace could be read through the KPI list, even where a screen did not show it | Only the KPIs shared with them, on every screen, in search, in exports, in the copilot and through the agent endpoint |
| A KPI's owner | Their role's level | Full on that KPI, so they may share it and hand it to another owner |

**What you do:** on each KPI a guest should see, open the KPI and share it with
them at View or Edit. The KPI's owner may share it, and so may an Owner, an
Admin or a custom role with Manage on KPIs. In 0.10 the person is not
notified, so tell them; from 0.11 they get an inbox notification. A guest who can see no KPI in a space
reads "No KPIs here that you can see." on the space home.

A share covers only that KPI. Its parent, its children and the KPIs its formula
reads keep their own access.

### Importing from OKRI.io

| Change | What you do |
|---|---|
| Admin, Import has a card that connects a workspace to OKRI.io and imports in the browser: connect, choose what to bring across, preview, import, then invite the people who came across. Nothing is sent to anybody until an administrator chooses people and presses Send | Nothing to start using it |
| Four instance settings. `OPENOKR_FLOWYTEAM_URL`: empty means `https://okri.io`, and `off` hides the connect step. `OPENOKR_FLOWYTEAM_NAME`: the name shown on screen and in reports, OKRI.io by default. `OPENOKR_FLOWYTEAM_CLIENT_ID` and `OPENOKR_FLOWYTEAM_CLIENT_SECRET`: a registered OAuth client, and empty means this instance identifies itself with its own client metadata document | Nothing is contacted until an administrator presses Connect. On an instance that must not reach out, set `OPENOKR_FLOWYTEAM_URL=off`, as the [air-gap guide](air-gap.md) says. The card then shows the command line instead |
| Preview and import run as background jobs | They are refused while `OPENOKR_SCHEDULER=off` is set on every process |
| When the preview names KPIs that will become visible to more people than in the source, the import waits until an administrator accepts that. The command line does the same: `pnpm import:flowyteam --write` refuses such a company unless `--accept-broader-visibility` is given. The dry run never needs it | A script that imports with `--write` adds the flag, once somebody has read the dry run |
| `--only kpi-shares` imports per-person KPI access as shares, and the card's Choose step can untick kinds of data, as `--only` does | Nothing |
| A source cycle now lands on the workspace's existing cycle for the same period, instead of being skipped. Key result check-ins with no objective check-in are read, and a task with no project goes to its team's space | Nothing. "Import new data" on the card adds what is new and changes nothing already imported |

If the preview says the source needs an update, OKRI.io has not yet deployed
the export that matches this release. There is nothing to change on your side.

### Languages

| Change | What you do |
|---|---|
| Ten interface languages: English, Malay, Simplified Chinese, Spanish, Arabic, German, Portuguese (Brazil), French, Italian and Indonesian. Arabic lays out right to left. Chinese and Arabic render with fonts bundled in the image, so nothing is fetched | Nothing |
| A member chooses a language in the top bar or in Your account, or follows the workspace's. A visitor can choose one on the sign-in page, and it becomes theirs when they sign in | Nothing |
| `OPENOKR_DEFAULT_LANGUAGE`, the language new workspaces start in, takes any of `en`, `ms`, `zh-Hans`, `es`, `ar`, `de`, `pt`, `fr`, `it` and `id` | Nothing, unless new workspaces should start in another language |
| The copilot and the writing assists answer in the member's language. Exports translate their headers and keep values machine-readable. The minutes PDF is in the requester's language. Account mail uses the language of the page it was requested from | Nothing |
| The run log on Admin, Agents reads in the member's language for runs written from 0.10.0 on. Older runs keep their English lines | Nothing |
| The translations have had no review by a native speaker yet | Report a wrong phrase as an issue |

### Smaller changes

| Change | What you do |
|---|---|
| `./openokr erase` works inside the image. The migrator layer now carries the two packages the settings registry needs | Nothing |
| hono moves to 4.13.23 and @hono/node-server to 2.1.11, past seven published advisories. Both come in with the agent protocol library | Nothing |
| Better Auth moves from 1.7.25 to 1.7.27, and the OKR diagram to React Flow 13 | Nothing |

## 0.9.0 to 0.9.1

Data change `0036_session_role_permissions` fills the Sessions permission on
existing built-in roles. Owner and Admin get Manage, Member gets Edit and
Viewer gets View. The application uses these defaults during the upgrade.
Already saved permission levels are preserved. Assign Edit on Sessions to a
custom role in Admin, Roles if its members should schedule sessions in the
spaces they can edit. See [workspace-roles.md](../design/workspace-roles.md) §14.

The Content Security Policy uses the scheme in `BETTER_AUTH_URL`.
Public HTTP installations can load scripts and styles and sign in on
Safari. Public HTTPS installations still request secure assets, including
when a reverse proxy terminates TLS and connects to the app over HTTP.
If you manage your own reverse proxy, set `BETTER_AUTH_URL` to the
browser-facing origin, including its scheme and any nondefault port.

## 0.8 to 0.9

Four migrations, **0168 to 0171**, all additive. No data change is new, and
nothing needs setting on an instance that is already set up. A new install
has one extra step, the [setup code](#the-setup-code).

### Migrations

None of the four drops, renames or rewrites anything. Each adds something the
0.8 release never reads or writes, so a rolling upgrade is safe: pods still on
0.8 keep working against the new schema. Nothing is lost on the way up. Going
back is the [restore](#going-back), as always.

| Migration | What it does | What you do |
|---|---|---|
| 0168 | Adds `proposed_changes.reverse_payload` (jsonb, null). It holds what undoing an applied copilot edit needs. Null on every existing row. No new table, so the row's own tenant policy covers it | Nothing |
| 0169 | Widens two checks on `ai_tool_calls`: `source` admits `copilot` beside `mcp`, and a copilot row carries a member and no grant or token. Every existing row still satisfies both checks and none changes | Nothing |
| 0170 | Creates `ai_answer_ratings`, the thumbs up and down on copilot answers, with row-level security and its tenant policy in the same migration | Nothing |
| 0171 | Adds `workspace_members.width` (text, null), the member's content width. [The design](../design/content-width.md) has the detail. Null on every existing row, and null means Compact | Nothing. See [content width](#content-width) |

### Data changes

| Data change | What changed | What you do |
|---|---|---|
| 0035 | It now skips content whose indexing job is already queued, so a fresh seed no longer pays for one embedding twice. Its declared columns are unchanged, so the runner's checksum is too | Nothing. An instance that is part way through 0035 keeps running it |

The registry holds no other change since 0.8.1.

### The setup code

A **new** install needs a setup code before the wizard creates the first
account. It proves that whoever opens the address first also controls the
deployment. [The design](../design/setup-code.md) has the reasoning.

An instance that is already claimed needs nothing, and the code is never asked
for again.

| Deployment | Where the code is |
|---|---|
| Compose | `./openokr up` generates it, prints it and writes it to `secrets/app.env` as `OPENOKR_SETUP_CODE` |
| Helm | The chart generates it into its Secret, and the install notes show how to read it. The notes show this on a first install only |
| Your own Secret, or any other setup | Set `OPENOKR_SETUP_CODE` yourself. With none set, the server makes a code at first boot and keeps it in `setup-code` under the storage root (`/app/storage/setup-code` in the image). The wizard names the path, and the log names it too |

A code set in the environment decides alone. That also ends a generated one
left from an earlier boot. A script that claims an instance sends the code in
the `x-openokr-setup-code` header of the sign-up request.

### The Helm notes

The chart's notes no longer say "not set up" on `helm upgrade`. They say it on
a first install only. An upgrade is told how to check that setup finished.
Nothing to do.

### The copilot

| Change | What it means | What you do |
|---|---|---|
| Reads live data | It calls the product's read actions as the asking member, so it never sees more than that member can. It says what it read and links the records. A provider that cannot call tools, or AI off, answers from matching passages as before | Nothing |
| Cost | [Design §6](../design/copilot-live-data.md) estimates a tool loop at $0.02 to $0.08 on Sonnet 4.5. On GPT-6 Luna, the default on OpenRouter, it is about a thirtieth of that, and a five-call run is well under a cent | Nothing. A model chosen per tier is kept |
| Proposals in the first round | The model that chooses what to read may prepare the change card itself, so a question that asks for no change gets its first word sooner. A provider that cannot call tools asks for the card first, as in 0.8 | Nothing |
| Ask about this page | A record's page and the objective drawer offer "Ask about this objective" (or KPI, initiative, task) | Nothing |
| Undo | An applied copilot edit can be undone while the record still holds the values the edit left. A KPI period's value can now be removed through the API for this | Nothing |
| Thumbs | A member can rate an answer and add a note after a thumbs down. The note stays private to AI administrators unless the member shares the conversation. Hidden while AI is off | Nothing |

Ratings are kept as long as the agent activity record, which is
`agentToolCallRetentionDays` (90 days by default, 0 keeps every row) on the
Limits card. They are deleted with the conversation or the member, and never
leave the instance. The copilot's reads are recorded in the same activity
record, with `source` set to `copilot`, and follow the same window.

### Who may change the input pack

Only an Owner, an Admin or the cycle's facilitator may now mark an item
gathered, write its note or confirm distribution. The facilitator must be an
active human member with the Member role or above. Everybody else sees the pack
read only, with a line naming who may change it. The same rule holds through
the API, the command line and agents. Marks already made stay as they are.
Nothing to do, except to name a facilitator on a cycle where somebody else has
been changing the pack.

### Content width

After the upgrade every member sees Compact: the main content is capped at
1152 px and centred, so on a wide screen the column is narrower than in 0.8.
Each member can switch to Full width in the account menu (avatar, top right) or
in Your account > Appearance. The choice is stored per member and follows them
to another machine. There is no workspace-wide setting. Nothing to do.

### Settings pages and the AI console

| Change | What you do |
|---|---|
| Admin and account settings pages share one layout. A bar shows "Not saved yet" with the changed parts, and Discard puts the form back. Actions that apply at once (revoke, test, delete, generate a token) keep their own button and are not part of Save | Nothing |
| Admin, AI shows one provider at a time, as tabs with their on and verified chips. A provider's key is stored with its own button, and the other provider settings save through the footer. The key stays disabled until the provider is turned on | Nothing |
| Agent connections and Webhooks ask for confirmation in the card, not in a browser dialog | Nothing |
| Nudge volume controls still save at once | Nothing |
| The Google-style and Radical Focus practice profiles link to their sources | Nothing |

### Smaller changes

| Change | What you do |
|---|---|
| The OKR Coach and the OKR Champion start with the workspace's time zone, as a human member does. This applies to **new workspaces only**. An existing workspace's two agents keep the zone they have | Nothing |
| `okr mcp` refuses a profile address that is not https, except on localhost, and refuses to follow a redirect, so the agent token goes only to the address in the profile | If a profile uses plain http to a remote host, move it to https |
| Better Auth moves from 1.7.18 to 1.7.22 (session cookie expiry on sign-out, SAML assertion clock skew) | Nothing |
| The command palette lists what you opened lately first, and has tabs by type. Recents stay in the browser, per device | Nothing |

## 0.8.0 to 0.8.1

A patch release: no migration, one data change, and nothing to set.

- **Run the data changes after the upgrade.** Data change 0035 queues every
  check-in, key result, blocker and objective that neither search nor the
  copilot's index holds; before 0.8.1 those were never indexed, so the copilot
  could not find a single check-in. `./openokr upgrade` runs it for you (with
  `OPENOKR_SKIP_DATA_CHANGE=1` it waits for `./openokr data-change`), the Helm
  chart's data-change Job runs it, and from a checkout it is `pnpm db:change`.
  The relay then indexes them in the background. An instance whose AI provider
  can embed text pays for those embeddings once.
- **`pnpm db:change run` works again.** 0.8.0 refused `run` as an unknown
  argument, so an upgrade script written for an earlier version stopped at the
  data changes. It is accepted as the name of the default from 0.8.1.
- **On OpenRouter, the fast and balanced tiers default to GPT-6 Luna**, and the
  deep tier stays on Claude Sonnet 4.5. Only where nobody chose a model: a
  model picked per tier on Admin, AI, or in `ai.deployment.tierModels` for the
  deployment's own provider, is kept. To stay on another model, choose it there.
- **The copilot's answers stream on every deployment, and Stop stops them.**
  Until 0.8.1 a deployment that runs background work, which is the usual setup,
  showed each answer whole at the end and kept writing after Stop. Nothing to
  set.
- **Accepting a personal invitation confirms the address on every surface.**
  Over REST, the command line or an agent, the relay confirms it a moment after
  the acceptance, as the join page always did. During a rolling upgrade, an
  older relay still running does not know the new outbox row and dead-letters
  it; that person stays unconfirmed until they use the confirmation link, as
  before 0.8.1.
- **Signed-out pages follow the visitor's browser language** when the product
  ships it (English and Malay today), then the instance's. A Malay browser now
  sees a Malay sign-in on an English instance. Signed in, a person's own choice
  still wins.
- **`./openokr up` says "finish setup" only while setup is unfinished.** On an
  instance already set up it now says where it is ready.

## 0.7 to 0.8

- **Every short identifier is now required.** Migration 0165 makes
  `short_id` not null on cycles, goals, key results, initiatives, tasks,
  documents and sessions, the seven tables 0.7.0 gave one. Nothing to do if
  you ran the data changes after upgrading to 0.7: data change 0034 is
  complete and the migration applies in a moment. If you did not, or you are
  coming straight from 0.6 or earlier, the migrator runs 0034 first and the
  start waits for it ([the exception](#backfills-never-hold-up-a-boot)):
  seconds for an ordinary instance, a minute or two for a hundred thousand
  goals and a million tasks.

  To keep that wait out of the upgrade, run 0034 on 0.7 beforehand:
  `./openokr data-change` on Compose, `pnpm db:change`, or on Kubernetes the
  `kubectl exec` line [above](#backfills-never-hold-up-a-boot), which the 0.7
  image runs too. On Helm the
  migration hook runs it under `helm upgrade --timeout`, five minutes unless
  you set it, so give a very large instance a longer one. A hook stopped by
  the timeout loses nothing: the next attempt resumes 0034 where it stopped.

  The migration also counts any row still empty after 0034 finished, which
  should never happen, and refuses with the table and the count. Its message
  says what to do: remove 0034's ledger row
  (`delete from _data_changes where name = '0034_short_ids'`) and start
  again, and the migrator runs 0034 before the migration.

- **Installing and upgrading with pgvector.** Until 0.8.0, migration 0031
  stopped every database where the `vector` extension was installed: it built
  an index pgvector refuses. 0.8.0 rewrites that part of 0031 and builds no
  index. An instance that already applied 0031 did so without the extension,
  so nothing it has changes; the migrator accepts the checksum it recorded
  and updates it, once. Any other edit to a shipped migration is still
  refused.

  Migration 0166 makes `embeddings.embedding` a vector when the extension is
  there and the column is still text, which is the case for an instance whose
  migrations could not create it. pgvector is not a trusted extension: only a
  superuser can create it (on RDS, a member of `rds_superuser`), so create it
  before you upgrade if the role that runs migrations cannot. Until the column
  is a vector, semantic search keeps to full text, and nothing raises.

  **Adding pgvector after upgrading to 0.8.** Create the extension as a
  superuser, then convert the column yourself as the owner of the tables:

  ```sql
  create extension if not exists vector;
  alter table embeddings alter column embedding type vector using embedding::vector;
  ```

  Chunks written before have no vector, and get one when their text next
  changes; until then the full-text half of search finds them.

- **How a visitor's address is read.** Until 0.8.0 the instance read
  `X-Forwarded-For` when it held one address and `X-Real-IP` when it did not.
  A proxy that appends to `X-Forwarded-For`, such as an AWS load balancer,
  leaves `X-Real-IP` as the caller sent it, so a caller could choose the
  address every per-address limit counted them under. Now the visitor is the
  `X-Forwarded-For` entry `OPENOKR_TRUSTED_PROXY_HOPS` places from the right,
  1 by default, which is the entry the nearest proxy wrote. `X-Real-IP` is
  read only with one proxy and no `X-Forwarded-For` at all. The Compose
  install and one ingress controller in Helm need nothing set. A cloud load
  balancer in front of the ingress controller is
  `OPENOKR_TRUSTED_PROXY_HOPS=2` (Helm: `instance.trustedProxyHops`).
- **A chain whose length varies, or a CDN, is named instead.**
  `OPENOKR_TRUSTED_PROXIES` (Helm: `network.trustedProxies`) lists the
  proxies in front, or `OPENOKR_CLIENT_ADDRESS_HEADER`
  (`network.clientAddressHeader`) names the one header a CDN writes, and
  either replaces the hop count. After the upgrade the log says which reading
  is in force on its `caller address:` line, Admin, General says so when the
  instance meets a visitor it cannot place, and the first boot writes one
  `instance.caller_address_configured` row to the instance audit chain.
  [Behind a CDN or a load balancer](../install/behind-a-proxy.md) says which
  to set. A malformed entry, two of the three variables set, or `0.0.0.0/0`
  refuses the boot, naming the variable. A person's sessions show no address
  until they next sign in.

## 0.6 to 0.7

Twelve migrations, **0151 to 0164** (0156 and 0160 are unused numbers), and
two data changes, **0033 and 0034**. The migrations run on their own as the
new version starts. Run the data changes after it is up: `./openokr
data-change` on Compose, or `pnpm db:change`; `./openokr status` lists any
still to run. Nothing on screen waits for them.

- **A short identifier on every goal, key result, cycle, initiative, task,
  document and session.** Migration 0163 adds a nullable `short_id` and a
  unique index to each of the seven tables, the ten-character address KPIs
  already have. Every write from 0.7.0 fills it. Rows written before the
  upgrade, and any a 0.6 replica writes while a rolling upgrade is under way,
  have none until you run the data changes (`./openokr data-change`, or
  `pnpm db:change`): **data change 0034** fills them a thousand rows at a
  batch and is safe to stop and run again. Nothing on screen waits for it.
  **Run it before you upgrade to 0.8.0** if you can: 0.8.0's migration makes
  the column not null on all seven tables, and on an instance that has not
  run 0034 it runs it first, which holds that start until it finishes
  ([0.7 to 0.8](#07-to-08)). `./openokr status` lists 0034 until it is
  complete.

- **Outbound webhooks.** Migration 0164 adds `webhooks` and
  `webhook_deliveries`. Nothing is sent until an administrator adds a hook,
  so an upgrade changes nothing a receiver sees. A hook's signing secret is
  sealed under the root key like a channel credential, and
  `./openokr rotate-key` re-wraps it. A hook may not post inside the network
  unless `OPENOKR_WEBHOOKS_ALLOW_PRIVATE=true` is set on a self-hosted
  instance; it is ignored with the cloud flag on, and the cloud metadata
  addresses are refused either way. A workspace archive taken from 0.7.0
  carries each hook off and without its secret.

- **Ended cycles move to Closing.** Within the hour after the upgrade, every
  cycle whose last day has passed and that nobody has closed moves to
  Closing, with an audit row each; the cycle's sponsor or facilitator may
  then hear the daily "the cycle ends unscored" reminder. Nothing is frozen:
  check-ins, edits and scores go on, only publishing stops. With
  `OPENOKR_SCHEDULER=off`, `pnpm cadence:sweep` does it.

- **A dependency names the key result that delivers it.** Migration 0162
  adds `key_result_dependencies.provider_key_result_id`, with a check and a
  partial index. It is additive and there is nothing to choose: every
  existing entry names no key result and reads as it did. Once one is named,
  on the cycle's dependency register or as the providing team confirms, the
  register, the goal page and the monthly review show whether it has
  delivered.

- **The outbox rate.** Migration 0159 adds `outbox.claimed_at` and a partial
  index on it. Nothing changes unless you set
  `OPENOKR_CLOUD_OUTBOX_ROWS_PER_MINUTE` (60 or more; 0, the default, is
  unlimited). With it set, one workspace's burst of mail and nudges waits
  its turn rather than delaying everybody else's.

- **The stored alignment score.** Migration 0161 adds `alignment_scores`,
  which every structural write now fills for its cycle. Cycles planned
  before the upgrade have no row until something changes their structure,
  so the Work Map computes their score as it did before, and the answer is
  the same. An hourly job stores those rows within the hour;
  `pnpm alignment:fill` stores them now, and is how an instance running with
  `OPENOKR_SCHEDULER=off` gets them. Nothing to configure, and no data change
  to run.

- **Trials.** Migration 0158 adds two columns to `tenants`. Nothing changes
  until an operator sets a trial on a workspace's console page. An hourly
  job then ends each trial past its date: a live subscription carries on,
  people who fit the default plan move to it, and a workspace whose people
  do not fit goes read-only until somebody subscribes or makes them fit.
  `pnpm cloud:trials` shows what is due; `--write` ends them now. The
  owners and administrators are emailed seven days before a trial ends and
  again when it ends, and see a notice in the trial's last week.

- **Seats used on the operator console.** Migration 0157 adds `seat_count`
  to the usage snapshot. The console's list now shows seats used, as the
  plan's limit counts them, against the plan's seats, and reads "not
  measured" until the next hourly measure or `pnpm cloud:usage`.

- **Registration on a cloud.** The setup wizard no longer saves a
  registration policy. A cloud set up before 0.7.0 still holds the Invitation
  only the wizard saved then, so new customers cannot sign up. Open the
  console's Instance screen: its Registration card says "Saved by the setup
  wizard before 0.7.0", and a choice there replaces it. A self-hosted
  instance is unaffected, except that `OPENOKR_REGISTRATION` now works after
  setup where nothing else was saved.
- **Every agent call is now recorded.** Migration 0153 adds `ai_tool_calls`: the tool, where the call stopped and the ids it named, never what was sent or read back. It is kept 90 days by default, set on Admin, General, Limits; 0 keeps every row. A daily sweep removes older rows.
- **Five actions need the destructive scope.** `cycles.close`,
  `sessions.close`, `people.suspend`, `people.convertToGuest` and
  `workspace.setState` were plain writes; each now needs a token or agent
  connection holding `destructive`. A script whose token has read and write is
  refused with `insufficient_scope`, naming the scope. The command line asks
  for read and write when nobody says, so log in with
  `okr login --scopes read,write,destructive` to keep doing these. The
  browser, single sign-on directory sync and the built-in agents are
  unaffected, because they never check a scope.
- **A file in a comment or a document opens for its readers.** Migration 0155
  lets an attachment row hang on a comment and records who placed it. From
  0.7 each write that saves a comment's or a document's text records a row for
  every file the text names, so everybody who reads the comment or the
  document can open the file, where before only its uploader could. A write
  naming somebody else's private file is refused. Text written before 0.7 has
  no rows until you run the data changes (`./openokr data-change`, or
  `pnpm db:change`). **What 0033 opens:** for each file in a comment or a
  document, a row when the file was uploaded by whoever wrote that text, or
  when the comment came from an import, such as the inline images an import
  stored, which until now only the person who ran the import could open. Any other file, for instance a colleague's private file named in
  somebody's comment, is skipped and counted, and stays as closed as it was.
  `pnpm db:change` prints the count.
- **A file still uploading is refused.** A rich text write naming an
  `attachment` that is still `uploading`, or `ready` with no file behind it,
  is refused with "A file in this text is still uploading. Wait for it to
  finish, then save." The browser already waited; a script sending its own
  editor JSON has to send finished files.

- **Repeated wrong passwords hold an account for a while.** Migration 0154
  adds `sign_in_attempts`. After several wrong passwords in a row the next
  attempt waits, a little longer each time, and the account holder gets one
  email saying so. A correct sign-in, or a password reset, clears it. The
  second factor has its own lock, recorded in the audit log. Nothing needs
  configuring; a person locked out uses "Forgot password".
- **Agent tokens and support access say why they ended.** Migrations 0151
  and 0152 add the reasons behind three inbox notices and an API token's
  revocation. Nothing to do.
- **A token's scopes now hold for everything a call causes.** A REST or agent
  token without the destructive scope can no longer apply an agent's or the
  copilot's proposal whose action is destructive; it is answered
  `insufficient_scope`, naming the action. Applying from the review inbox in
  the browser is unchanged. An integration that applies proposals with a
  write-only token needs a token with the destructive scope.
- **Error reporting is off until you turn it on.** Setting
  `OPENOKR_ERROR_DSN` to a tracker that speaks Sentry's protocol (Sentry,
  GlitchTip, Bugsink) sends every unexpected error there as well as to the
  log; leave it unset and nothing leaves the instance. A value that is not a
  DSN stops the instance starting, so check it before you upgrade. See
  [Sending errors to a tracker](observability.md#sending-errors-to-a-tracker).
- **A saved prompt version is now the one sent.** A system prompt saved on
  the AI console before 0.7.0 was stored but never sent; from 0.7.0 the newest
  version is sent while it passes its evaluation examples, and the built-in
  text goes otherwise. The usage card shows which. Check a saved version
  still says what you want.
- **A plan can carry its own limits** (cloud only). `limits` in the plan
  catalogue replaces the instance's actions-a-minute and concurrent actions
  for that plan's workspaces. Without it, nothing changes.
- **A custom agent's instructions are versioned.** The text an agent was made
  with is its version 0; nothing moves. "Plan a run" appears on Admin, Agents
  where an AI provider is configured.

### Helm: coming from 0.5

`helm upgrade --reuse-values` keeps the values your release was installed
with and adds nothing. When a release adds a chart value, the new templates
read a key your old values lack, and Helm stops with a nil pointer error.
`--reset-then-reuse-values` (Helm 3.14 or later) keeps your settings and adds
the new chart's defaults, so use it for any upgrade that crosses a release.

Two upgrades hit this:

- **To 0.6.0.** The templates read `cloud.erasure.schedule` and
  `cloud.enabled`, which 0.5 values do not have:
  `nil pointer evaluating interface {}.erasure`.
- **To 0.7.0, from 0.5 or 0.6.0.** The secrets template reads
  `secrets.metricsTokenKey`, new in 0.7: `index $existing.data .key: value is
  nil`.

Upgrade to 0.7.0 with `--reset-then-reuse-values` in place of
`--reuse-values`, straight from 0.5 if you like. 0.7.1 is expected to make
`--reuse-values` work again. If an upgrade already failed, run
`helm history <release>` and `helm status <release>`: Helm rolls a failed
upgrade back only with `--atomic`, so confirm which revision is running before
you retry. Compose is not affected.

## 0.5 to 0.6: one AI key for every workspace, and budgets that hold

0.6 adds six migrations, 0145 to 0150, and no data change. They add tables
for billing and AI credits, one column, and a change to the audit trail's
guard so that erasing a closed cloud workspace can delete its audit rows.
Every other route to an audit row is still refused. None of them refuses to
run, so `./openokr upgrade` is the whole upgrade, and no setting needs
choosing. An instance coming from an older release still meets the sections
below, and the one that can stop an upgrade is 0.3 to 0.4.

On Helm, upgrade with `--reset-then-reuse-values`: the 0.6.0 chart fails on
the values of a 0.5 release under `--reuse-values`. See
[Helm: coming from 0.5](#helm-coming-from-05).

Look at these before you upgrade.

**A deployment AI key now serves every workspace that has none of its own.**
`OPENOKR_AI_PROVIDER` and `OPENOKR_AI_API_KEY` name one provider and key for
the whole instance. Up to 0.5 a workspace used them only after turning on
that same provider itself, so on most instances they did nothing. From 0.6,
every workspace without a provider of its own routes to them. **On a
self-hosted instance that sets them, AI turns on in every such workspace.**
A workspace with its own key keeps using its own.

| Where it would be set | How to look |
|---|---|
| Compose | `grep OPENOKR_AI_PROVIDER deploy/docker/secrets/app.env` |
| Helm | Nothing to look at. The chart had no way to pass it before 0.6, which adds `extraEnv` and `extraEnvFrom` |
| Anywhere else | The environment you start the server with |

If AI should stay off where nobody chose it, remove both variables before you
upgrade.

**AI budgets start to apply.** Up to 0.5 no AI call was recorded, so the
usage card on Admin, AI always read zero and no budget ever stopped anything.
0.6 records every call, including a copilot answer somebody stops partway.
Once a workspace's budget is used up, every AI feature in that workspace is
off until the period ends. If you set a budget earlier, look at it on Admin,
AI in each workspace before people meet it.

**A workspace that never chose its models moves to the current ones**:
Claude Haiku, Sonnet and Opus 5.5, GPT-6 Luna, GPT-6.1 Terra and Sol, and
Gemini 2.5 Flash Lite, 3.5 Flash Lite and 3.8 Flash. A workspace that chose a
model keeps it. The built-in prices now match what each provider charges
today, and cached tokens count at their cheaper rate, so usage figures move
with them.

**Only if you run a cloud with a plan catalogue** (`OPENOKR_CLOUD=true` and
plans set):

| What changes | What to do |
|---|---|
| A plan's AI allowance is now `aiCredits`. `aiMonthlyUsd` is ignored rather than refused, so the catalogue still loads | Give each plan that includes AI an `aiCredits` number. A budget `aiMonthlyUsd` wrote into a workspace earlier stays as that workspace's budget, and now applies |
| The deployment key serves a workspace only when its plan has `aiCredits` above zero. A workspace with no plan, or a plan without credits, brings its own key. Up to 0.5 such a workspace could turn on the deployment's provider and use your key with no limit | The same: set `aiCredits` on the plans that should spend your key |
| A workspace's own administrator can no longer change its plan, lift a suspension or the read-only mode that follows an unpaid subscription, or reopen a closed workspace. The one exception: an owner who closed an active workspace may reopen it until it is deleted | Change plans from the operator console |
| A personal invitation holds a seat from the moment it is sent | Nothing. An invitation past the limit is refused when sent, naming both numbers |

Everything else 0.6 adds is off or empty until you set it: billing
(`OPENOKR_BILLING_PROVIDER`), the plan a new workspace starts on
(`OPENOKR_CLOUD_DEFAULT_PLAN`), erasing closed workspaces
(`OPENOKR_CLOUD_CLOSURE_RETENTION_DAYS`, 0 by default, so nothing is erased),
and the instance's own source, terms, privacy and support links.
[Running a cloud](../install/cloud.md) says how to turn each one on.

**Compose: the helper has two new commands.** `./openokr operator` grants the
cloud operator role and `./openokr erase` erases closed workspaces past their
window. They are in the `deploy/docker/openokr` file itself, which
`./openokr upgrade` does not replace. In a clone, `git fetch --tags` and
`git checkout v0.6.0` brings them. On a server that holds only a copy of
`deploy/docker/`, copy the file across from the release.

What an API client may meet: no action was removed.

| Where | Change |
|---|---|
| `workspace.setLifecycle` | Needs a token with the destructive scope. Closing needs `confirmSlug`, the workspace's address. No longer one of an external agent's tools. Only a cloud workspace has a lifecycle |
| `workspace.changePlan` | On a cloud, refused for a workspace's own administrator. No longer one of an external agent's tools |
| `billing.summary`, `billing.startCheckout`, `billing.changePlan`, `billing.buyCredits`, `billing.openPortal`, `billing.settleEnded` | New, for a cloud with billing on |

What people in an upgraded workspace will notice:

| Area | In 0.6 |
|---|---|
| Buttons | A control that is saving shows a spinner after 200 milliseconds and cannot be pressed twice. It keeps keyboard focus while it waits |
| Language | More messages follow the chosen language: account security, the coach strip, drafting assists, capacity, space membership, the operator lifecycle and the session screens |
| AI drafting | Drafting, rewriting, check-in wording and thread summaries now work on Claude Sonnet 5.5, Opus 5.5 and Fable 5.1, where they quietly showed nothing. A model added by hand now answers too |
| Account menu | The link to the code reads "Source code". Where sign-up is open to a person, the menu can start another workspace for them. Under invitation only, the default once an instance is claimed, it cannot |
| Sign-up | Shows the terms and privacy links once the instance sets them |

## 0.4 to 0.5: who may sign up, and a check for new releases

0.5 adds no migration and no data change, so `./openokr upgrade` is the whole
upgrade. No setting needs choosing. An instance coming from an older release
still meets the sections below, and the one that can stop an upgrade is 0.3
to 0.4.

Look at these before you upgrade.

**`OPENOKR_REGISTRATION` now takes effect, and it can open your instance.**
0.4 documented this variable and never read it. 0.5 reads it when no policy
has been saved in the application. So an instance with `open` in its
configuration, which stayed closed only because the variable did nothing,
starts admitting anybody.

| Where it would be set | How to look |
|---|---|
| Helm | `helm get values <release>`, and look for `instance.registration` |
| Compose | `grep OPENOKR_REGISTRATION deploy/docker/secrets/app.env`. The Compose file does not pass it, so it is only there if somebody added it |
| Anywhere else | The environment you start the server with |

| What you have | After the upgrade |
|---|---|
| Not set, or `auto`, which is the default | No change: invitation only once the instance is claimed |
| A policy saved in the application, such as closing registration in the setup wizard | No change: a saved policy wins over the variable |
| `invite_only` | No change on a claimed instance |
| `open`, with no policy saved | **Anybody can sign up and start a workspace.** If you do not want that, change the value to `auto` before you upgrade |

Afterwards, the Registration card on Admin, General shows the policy and what
decides it, and it adds a third choice, Company email addresses. Every change
made there is written to the instance audit chain.

**The server now asks GitHub whether a newer release exists.** An
administrator sees the running version at the foot of every screen, and a
link when the instance is behind. To know that, the server asks
`api.github.com` at most once a day, or once an hour while GitHub does not
answer, and only when an administrator loads a page. No page waits for it.
The request carries nothing about the instance, and GitHub sees only the
server's address. The check is on by default, so an instance on a restricted
network should turn it off:

| Deployment | How |
|---|---|
| Any | Untick it on Admin, General |
| Compose | Add `OPENOKR_UPDATE_CHECK=off` to `deploy/docker/secrets/app.env`, then run `./openokr up` |
| Helm | Use Admin, General. The chart has no value for this variable |

A managed cloud never asks.

**A free mail provider can no longer be a trusted email domain.** Trusting
`gmail.com` offers a workspace to anybody with an address there, so 0.5 refuses
to save it. A workspace that already trusts one keeps offering itself to those
addresses, and its General settings will not save until the domain is removed.
Look at Trusted email domains on Admin, General in each workspace.

**An outbound gateway that reads `X-Api-Key`.** The Anthropic provider moves to
version 1 of Anthropic's SDK, which sends the key in the `Authorization` header.
OpenOKR always calls `api.anthropic.com`, so this only matters if a gateway
inspects that traffic and reads the old header. Change it to read
`Authorization`.

What an API client or a spreadsheet may meet: no action was removed.

| Where | Change |
|---|---|
| `practice.read`, `rhythm.read` | `section` is `4.5`, where it was `§4.5` |
| `settings.updateWorkspaceGeneral` | Refuses a free mail provider in `trustedEmailDomains` |
| Goal list exports | The column is headed `Owner`, where it was `Champion` |

What people in an upgraded workspace will notice:

| Area | In 0.5 |
|---|---|
| The word for who answers for a goal | Owner by default, where it was Champion. A workspace that renamed the term keeps its own word, and the OKR Champion agent keeps its name |
| Goals | Each objective is a card with its key results under it, and one Filter button replaces the row of filters |
| KPIs | Grid, Trees and Recovery board are redesigned and share one card |
| Work Map | A Company tab, a space picker and a cycle picker |
| Agents | The OKR Coach and the OKR Champion have faces that show a mood. Every face holds still for anyone who asks for reduced motion |
| Admin, Practice | The "Scoring" switch is gone. It never did anything, and key results are scored at the close as before |

## 0.3 to 0.4: session prose is stored as documents only

0.3 wrote each piece of session prose twice: as a document, and as its
plain text for the release before. 0.4 drops the plain text. The six
columns are the monthly review's shifts and decisions, the quarterly
review's management answers, the weekly note for leadership, and the
revalidation's two notes; the private stage notes are documents too.

**If the upgrade stops at migration 0144, nothing has been lost.** The
migration first checks that every piece of prose already has its document.
An instance that came straight from 0.2, or skipped `pnpm db:change` on 0.3,
has some that do not, and the migration refuses before it drops anything,
naming each column and how many rows wait:

```text
Migration 0144_drop_plain_prose_columns.sql failed. Nothing was applied.
Session prose is still waiting to be written as a document, so nothing was
dropped. Rows waiting: decisions.text (12) management_answers.body (4). ...
```

Run the data changes against the database, with the admin role, then start
again:

```sh
DATABASE_ADMIN_URL=... OPENOKR_ENCRYPTION_KEY=... pnpm db:change
```

What an API client meets: the six actions (`sessions.setShifts`,
`sessions.recordDecision`, `sessions.setManagementAnswer`,
`sessions.setStageNote`, `sessions.setCoordinatorNote` and
`workflow.setRevalidation`) take editor JSON only, as the 0.3 notes
announced, and refuse a string. The read actions still return the plain
text fields they always had, computed from the document.

## 0.2 to 0.3: fields that guide, and prose written with the editor

0.3 changes how fields look and what they accept. Nothing about the
practice changes, and no setting needs choosing. Its first published
release is 0.3.1: 0.3.0 was tagged and never published.

What people will notice:

| Area | In 0.2 | In 0.3 |
|---|---|---|
| Fields | Plain boxes, checked when saved | Each field says what it takes and refuses the rest before anything is sent: dates, times with their zone, numbers with their unit, people and goals picked from a list, domains, addresses, colours |
| Confidence | Shown as 0.0 to 1.0 | Shown as Admin, Practice says, "7 in 10" by default |
| Session prose | Plain text | The monthly review's shifts and decisions, the quarterly review's management answers and private stage notes, the weekly note for leadership and the revalidation's two notes are written with the editor |
| Limits | Some only in the browser | Every limit the browser shows is held on the server too |

What an API client may meet: a link's expiry over 365 days, an SSO address
that is not https (plain http on localhost aside), or an AI base URL that is
not http or https, is refused with a sentence. The session prose fields take
editor JSON and, for this release, still take the plain text they took
before.

**Run the data changes once after the upgrade.** Six of them, 0027 to 0032,
write each existing piece of session prose as a document beside its plain
text. Until they run, every screen reads the plain text as before, so nothing
is lost if they wait. The release after this one removes the plain columns,
so they must have run before then.

```sh
OPENOKR_ENCRYPTION_KEY=... pnpm db:change
```

## 0.1 to 0.2: the practice becomes yours to adapt

0.2.0 is the first release that changes how the practice behaves for an
instance already running. 0.1 enforced one way of running OKRs and refused
much of what it did not like. 0.2 ships the same method as **defaults**: a
best-practice starting point every workspace can adapt in **Admin, Practice**,
with only structural defects refused. [METHOD.md](../specification/METHOD.md)
§12 lists every setting and what it can be set to.

**Every workspace arrives on the Recommended profile.** 0.1 stored no practice
settings, so there is nothing to carry. The upgrade check asserts it.

What people in an upgraded workspace will notice:

| Area | In 0.1 | In 0.2, by default |
|---|---|---|
| Writing OKRs | Waited for the planning phases | Anybody can write an objective or a key result at any time. The phases guide and show what is missing |
| Publishing | Every gate blocked | Gates 1 and 2, the structural ones, block. Gates 3 to 5 warn. Gate 6 is off |
| Quality checks | Most refused the draft | Most coach beside the work and refuse nothing |
| Kinds | One kind of objective and of key result | Committed and aspirational objectives. Metric, maintain, milestone and baseline key results. Existing objectives are aspirational and existing key results are metrics, or maintains where their direction said so |
| Reviewer | Required on every goal | Optional |
| Changing OKRs mid-cycle | Not modelled | Additions are marked, stops and eased targets keep their reason, and the close reads them |
| Health | On track, caution or off track, as last reported | "At risk" is the label for caution. Health reads the pace of the cycle, and a check-in that disagrees with the data is flagged within a window |
| Scores | Fixed at the close | Adjustable with a reason, beside the computed score. A closed cycle keeps the rules it was graded under |
| The rhythm | One frequency for everybody | A space may choose its own frequency and mark holidays, and a member on leave has a stand-in |
| The quarterly review | 60 minutes, at the cycle's close | 90 minutes in four acts, about two weeks before the end, optionally split into a review and a retrospective. Five close decisions, and a kept objective arrives in the next cycle as a draft |
| Nudges | Named their rule | Also say the coach's line for the situation, in METHOD.md's words |

**The way back is the Governed profile.** An organisation that relied on 0.1's
refusals chooses **Governed** in Admin, Practice. It binds the phases, keeps
writing to the planning window, makes mid-cycle objectives drafts the reviewer
approves, requires a reviewer, blocks on gates 1 to 5, turns the level-skip
check on and puts the sponsor in the escalation ladders. Every setting can
still be changed one at a time afterwards.

**Run the data changes once after the upgrade.** Eleven of them carry 0.1's
settings and rows onto 0.2's: a strict Coach becomes strict mode, retired
thresholds leave the stored overrides, key results and KPIs get the kind and
target type their direction implied, and blockers move onto the check-in's
clock. Nothing is lost if they wait, and running them twice changes nothing.

```sh
OPENOKR_ENCRYPTION_KEY=... pnpm db:change
```
