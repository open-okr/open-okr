/**
 * Records the sample company in workspaces that loaded it before the ledger
 * existed (docs/design/sample-data-removal.md §3 option b, as built in §9 B3,
 * approved by Agung on 21 December 2026).
 *
 * **Conservative by construction.** A root is recorded only when the audit
 * trail proves the sample load wrote it:
 *
 * 1. The workspace holds exactly seven `demo.createMember` audit rows, by one
 *    actor, naming exactly the seven invented people of the quarter sample.
 *    Anything else (the twelve-person Northwind year, a load repeated, a
 *    name changed in the payload) is not provably the wizard's sample, and
 *    the load is skipped and counted.
 * 2. The load's window runs from the first of those rows to the same actor's
 *    first `workflow.setCapacityNotes` after it, which is the builder's last
 *    write. No end, or a window over an hour, and the load is skipped.
 * 3. Inside the window, by that actor, each audit row whose action is one the
 *    builder uses to create a root names a candidate. A candidate is recorded
 *    only when its row exists, is live, and was created inside the window.
 *    Every other candidate is skipped and counted.
 *
 * A row's `created_at` is its transaction's start, and the audit row's `at`
 * is stamped in application code a moment later, so the first member is a
 * few milliseconds older than the window's start. The row check allows one
 * minute before the start for that; the audit row naming it is still inside.
 *
 * **What it cannot tell apart.** `pnpm db:seed --quarter` runs the same
 * builder as the wizard, as the same person, and leaves the same audit
 * trail, so a workspace an operator seeded that way is recorded too (design
 * §9 B9). The Northwind year is not: it creates twelve people.
 *
 * The ledger rows carry the window's end as `created_at`, which is the cutoff
 * a removal uses to tell sample children from real ones (§9 B2).
 *
 * **Why it may run unattended.** It deletes nothing: it writes ledger rows,
 * and `workspace.removeSample` shows a preview of every count before it
 * removes anything, so the preview is the dry run a person reads (§9 B3).
 *
 * One workspace at a time, inside its own tenant setting, as 0038 does.
 * Idempotent: a load whose people the ledger already names is skipped, and the
 * insert ignores a root already recorded.
 */
import type {
  DataChangeBatchResult,
  DataChangeClient,
  DataChangeScript,
} from "../data-change.ts";
import { newId } from "../id.ts";

const BATCH_SIZE = 100;

/** The quarter sample's invented people, frozen as they shipped. */
const SAMPLE_PEOPLE = [
  "Amara Diallo",
  "Daniel Osei",
  "Jonas Weber",
  "Mei Lin",
  "Priya Raman",
  "Sara Nasser",
  "Tomás Herrera",
];

/** The longest a wizard load is believed to take. */
const MAX_WINDOW_MS = 60 * 60 * 1000;

const UUID = "'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'";

/** How each root kind is named in the audit trail, and where its row lives. */
const ROOTS: readonly {
  readonly type: string;
  readonly action: string;
  /** SQL for the id, over audit row `a`. */
  readonly id: string;
  readonly table: string;
}[] = [
  {
    type: "member",
    action: "demo.createMember",
    id: "a.target_id",
    table: "workspace_members",
  },
  {
    type: "space",
    action: "spaces.create",
    id: "a.target_id",
    table: "spaces",
  },
  { type: "goal", action: "goals.create", id: "a.target_id", table: "goals" },
  {
    type: "goal",
    action: "kpis.launchRecovery",
    id: `case when a.payload->>'goalId' ~ ${UUID} then (a.payload->>'goalId')::uuid end`,
    table: "goals",
  },
  {
    type: "kpi_category",
    action: "kpis.createCategory",
    id: "a.target_id",
    table: "kpi_categories",
  },
  { type: "kpi", action: "kpis.create", id: "a.target_id", table: "kpis" },
  {
    type: "kpi_tree",
    action: "kpis.createTree",
    id: "a.target_id",
    table: "kpi_trees",
  },
  {
    type: "cycle",
    action: "cycles.create",
    id: "a.target_id",
    table: "cycles",
  },
  {
    type: "session",
    action: "sessions.create",
    id: "a.target_id",
    table: "okr_sessions",
  },
  {
    type: "workflow_issue",
    action: "workflow.addIssue",
    id: `case when a.payload->>'issueId' ~ ${UUID} then (a.payload->>'issueId')::uuid end`,
    table: "cycle_issues",
  },
  {
    type: "workflow_priority",
    action: "workflow.addPriority",
    id: `case when a.payload->>'priorityId' ~ ${UUID} then (a.payload->>'priorityId')::uuid end`,
    table: "cycle_priorities",
  },
];

interface Outcome {
  readonly recorded: number;
  readonly skipped: number;
}

/** Proves and records one workspace's load. */
async function backfillWorkspace(
  client: DataChangeClient,
  workspaceId: string,
): Promise<Outcome> {
  const { rows: people } = await client.query<{
    target_id: string | null;
    actor_member_id: string | null;
    at: Date;
    name: string | null;
  }>(
    `select target_id, actor_member_id, at, payload->>'name' as name
       from audit_events
      where workspace_id = $1 and action = 'demo.createMember'
      order by at, id`,
    [workspaceId],
  );
  if (people.length === 0) {
    return { recorded: 0, skipped: 0 };
  }

  const names = people.map((row) => row.name ?? "").sort();
  const actors = new Set(people.map((row) => row.actor_member_id));
  const actor = people[0]?.actor_member_id ?? null;
  if (
    people.length !== SAMPLE_PEOPLE.length ||
    names.some((name, index) => name !== SAMPLE_PEOPLE[index]) ||
    actors.size !== 1 ||
    actor === null
  ) {
    return { recorded: 0, skipped: 1 };
  }

  const { rows: already } = await client.query(
    `select 1 from sample_records
      where workspace_id = $1 and subject_type = 'member'
        and subject_id = any($2::uuid[])
      limit 1`,
    [workspaceId, people.map((row) => row.target_id)],
  );
  if (already.length > 0) {
    return { recorded: 0, skipped: 0 };
  }

  const start = people[0]?.at as Date;
  const { rows: ends } = await client.query<{ at: Date | null }>(
    `select min(at) as at from audit_events
      where workspace_id = $1 and action = 'workflow.setCapacityNotes'
        and actor_member_id = $2 and at >= $3`,
    [workspaceId, actor, start],
  );
  const end = ends[0]?.at ?? null;
  if (
    end === null ||
    new Date(end).getTime() - new Date(start).getTime() > MAX_WINDOW_MS
  ) {
    return { recorded: 0, skipped: 1 };
  }

  const proven: { type: string; id: string }[] = [];
  let skipped = 0;
  for (const root of ROOTS) {
    const { rows } = await client.query<{
      id: string | null;
      proven: boolean;
    }>(
      `select c.id,
              (t.id is not null and t.deleted_at is null
                and t.created_at between $3::timestamptz - interval '1 minute' and $4) as proven
         from (select ${root.id} as id from audit_events a
                where a.workspace_id = $1 and a.action = $5
                  and a.actor_member_id = $2
                  and a.at between $3 and $4) c
         left join ${root.table} t
           on t.id = c.id and t.workspace_id = $1`,
      [workspaceId, actor, start, end, root.action],
    );
    for (const row of rows) {
      if (row.id !== null && row.proven) {
        proven.push({ type: root.type, id: row.id });
      } else {
        skipped += 1;
      }
    }
  }
  if (proven.length === 0) {
    return { recorded: 0, skipped: skipped + 1 };
  }

  const loadId = newId();
  let recorded = 0;
  for (const root of proven) {
    const { rows } = await client.query(
      `insert into sample_records
         (id, workspace_id, load_id, subject_type, subject_id, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $6)
       on conflict (workspace_id, subject_type, subject_id) do nothing
       returning id`,
      [newId(), workspaceId, loadId, root.type, root.id, end],
    );
    recorded += rows.length;
  }
  return { recorded, skipped };
}

export const backfillSampleRecords: DataChangeScript = {
  name: "0039_backfill_sample_records",
  summary:
    "Records the sample company in workspaces that loaded it before 0.12.0, from the audit trail, so it can be removed. Records only what the trail proves; counts the rest as skipped.",
  expects: [
    { table: "audit_events", column: "action", dataType: "text" },
    { table: "audit_events", column: "target_id", dataType: "uuid" },
    { table: "audit_events", column: "actor_member_id", dataType: "uuid" },
    { table: "audit_events", column: "payload", dataType: "jsonb" },
    {
      table: "audit_events",
      column: "at",
      dataType: "timestamp with time zone",
    },
    { table: "sample_records", column: "load_id", dataType: "uuid" },
    { table: "sample_records", column: "subject_type", dataType: "text" },
    { table: "sample_records", column: "subject_id", dataType: "uuid" },
    {
      table: "sample_records",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "workspace_members",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "goals",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "kpis",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "cycle_issues",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "cycle_priorities",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "okr_sessions",
      column: "created_at",
      dataType: "timestamp with time zone",
    },
  ],
  async runBatch(
    client: DataChangeClient,
    cursor: string | null,
  ): Promise<DataChangeBatchResult> {
    // The scheduler's read-only scan lists tenants without a role that
    // bypasses the floor (migration 0099). Local to this batch.
    await client.query("select set_config('app.system_scan', 'on', true)");
    const { rows: batch } = await client.query<{ id: string }>(
      `select id from workspaces
        where deleted_at is null
          and ($1::uuid is null or id > $1::uuid)
        order by id
        limit $2`,
      [cursor, BATCH_SIZE],
    );
    await client.query("select set_config('app.system_scan', '', true)");

    let changed = 0;
    let skipped = 0;
    for (const { id: workspaceId } of batch) {
      await client.query("select set_config('app.workspace_id', $1, true)", [
        workspaceId,
      ]);
      const outcome = await backfillWorkspace(client, workspaceId);
      changed += outcome.recorded;
      skipped += outcome.skipped;
    }
    await client.query("select set_config('app.workspace_id', '', true)");

    const last = batch.at(-1);
    return {
      done: batch.length < BATCH_SIZE,
      cursor: last?.id ?? undefined,
      rowsChanged: changed,
      rowsSkipped: skipped,
    };
  },
};
