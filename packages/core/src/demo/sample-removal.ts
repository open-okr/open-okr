/**
 * Removing the sample company (docs/design/sample-data-removal.md).
 *
 * The plan and the removal share every predicate, so what the preview counts
 * is exactly what the removal touches (S12). Everything is keyed on the open
 * rows of the sample ledger, `sample_records` with no `removed_at`: a row is
 * sample when the ledger names it, and nothing else decides that (S1).
 *
 * Words used below:
 *
 * - **root**: a row the ledger names (S2).
 * - **child**: a row that hangs from a root, such as a key result, a check-in,
 *   a comment or a KPI reading. Children go with their root.
 * - **real child**: a child created after the load's ledger row, so somebody
 *   wrote it after the sample was there (S5 as built). It goes with its root
 *   too, and the preview counts it first.
 * - **kept container**: a sample space, cycle, KPI category or KPI tree that
 *   holds a real row. It is not removed, and the audit row lists it (S6).
 *
 * Written in SQL rather than through the query builder because every
 * statement is one predicate over the ledger, and a predicate repeated in two
 * dialects is a predicate that drifts. Every statement names `deleted_at`.
 */
import { type SQL, sql } from "drizzle-orm";
import type { OperationTx } from "../operations/operation.ts";

/** What goes, by kind. Children included. */
interface SampleRemovedCounts {
  readonly members: number;
  readonly spaces: number;
  readonly cycles: number;
  readonly goals: number;
  readonly keyResults: number;
  readonly checkIns: number;
  readonly comments: number;
  readonly kpiCategories: number;
  readonly kpiTrees: number;
  readonly kpis: number;
  readonly kpiReadings: number;
  readonly sessions: number;
  readonly workflowItems: number;
}

/** What people in the workspace wrote on sample roots, which goes too (S5). */
interface SampleRealCounts {
  readonly keyResults: number;
  readonly checkIns: number;
  readonly comments: number;
  readonly kpiReadings: number;
}

/** Real rows that pointed at sample rows and are kept with the pointer cleared (S6). */
interface SamplePointerCounts {
  /** Real goals aligned under a sample goal or key result, real KPIs under a sample KPI. */
  readonly parentLinks: number;
  /** Real goals and KPIs owned by a sample person, passed to the remover. */
  readonly owners: number;
  /** Real goals reviewed by a sample person. */
  readonly reviewers: number;
  /** Real members whose manager is a sample person. */
  readonly managers: number;
  /** Kept cycles whose sponsor or facilitator is a sample person. */
  readonly facilitators: number;
}

type KeptContainerType = "space" | "cycle" | "kpi_category" | "kpi_tree";

interface KeptContainer {
  readonly type: KeptContainerType;
  readonly id: string;
  readonly name: string;
}

export interface SampleRemovalPlan {
  /** The loads with open ledger rows. Empty: nothing to remove. */
  readonly loadIds: readonly string[];
  readonly removed: SampleRemovedCounts;
  readonly realRowsRemoved: SampleRealCounts;
  readonly pointersCleared: SamplePointerCounts;
  readonly keptContainers: readonly KeptContainer[];
  /** Sample members somebody signs in as. Any here refuses the removal (S7). */
  readonly blockedBy: readonly { readonly id: string; readonly name: string }[];
  /** The annual frame stays, and the preview links to it (S3). */
  readonly frameKept: boolean;
}

// ── Predicates ──────────────────────────────────────────────────────────

/** True when the ledger has an open row naming `column` as a `type`. */
const named = (workspaceId: string, type: string, column: string): SQL =>
  sql`exists (select 1 from sample_records r
     where r.workspace_id = ${workspaceId}
       and r.subject_type = ${type}
       and r.subject_id = ${sql.raw(column)}
       and r.removed_at is null
       and r.deleted_at is null)`;

/** The ledger's cutoff for a root: when its load was recorded (S5 as built). */
const cutoffOf = (workspaceId: string, type: string, column: string): SQL =>
  sql`(select r.created_at from sample_records r
      where r.workspace_id = ${workspaceId}
        and r.subject_type = ${type}
        and r.subject_id = ${sql.raw(column)}
        and r.removed_at is null
        and r.deleted_at is null
      limit 1)`;

/** A live goal the ledger does not name: somebody's real goal. */
const realGoal = (w: string, alias: string): SQL =>
  sql`${sql.raw(alias)}.workspace_id = ${w}
      and ${sql.raw(alias)}.deleted_at is null
      and not ${named(w, "goal", `${alias}.id`)}`;

const realKpi = (w: string, alias: string): SQL =>
  sql`${sql.raw(alias)}.workspace_id = ${w}
      and ${sql.raw(alias)}.deleted_at is null
      and not ${named(w, "kpi", `${alias}.id`)}`;

/**
 * A sample container that holds a real row, so it is kept (S6).
 *
 * The wizard's sample writes no task and no initiative, so every live one in a
 * sample space is somebody's own. A removed space takes both off every screen.
 */
const kept = (w: string, type: KeptContainerType, column: string): SQL => {
  const id = sql.raw(column);
  switch (type) {
    case "space":
      return sql`(exists (select 1 from goals g where ${realGoal(w, "g")} and g.space_id = ${id})
        or exists (select 1 from kpis k where ${realKpi(w, "k")} and k.space_id = ${id})
        or exists (select 1 from tasks x
          where x.workspace_id = ${w} and x.deleted_at is null and x.space_id = ${id})
        or exists (select 1 from initiatives x
          where x.workspace_id = ${w} and x.deleted_at is null and x.space_id = ${id})
        or exists (select 1 from okr_sessions s
          where s.workspace_id = ${w} and s.deleted_at is null and s.space_id = ${id}
            and not ${named(w, "session", "s.id")}))`;
    case "cycle":
      return sql`(exists (select 1 from goals g where ${realGoal(w, "g")} and g.cycle_id = ${id})
        or exists (select 1 from okr_sessions s
          where s.workspace_id = ${w} and s.deleted_at is null and s.cycle_id = ${id}
            and not ${named(w, "session", "s.id")}))`;
    case "kpi_category":
      return sql`exists (select 1 from kpis k where ${realKpi(w, "k")} and k.category_id = ${id})`;
    case "kpi_tree":
      return sql`exists (select 1 from kpis k where ${realKpi(w, "k")} and k.tree_id = ${id})`;
  }
};

/** The key results of the ledger's goals, live or not. */
const sampleKeyResultIds = (w: string): SQL =>
  sql`select k.id from key_results k
       where k.workspace_id = ${w} and ${named(w, "goal", "k.goal_id")}`;

// Pointer predicates over a real row, each the `where` of a count and of an
// update, so the preview and the removal cannot disagree.
const parentGoalPointer = (w: string): SQL =>
  sql`${realGoal(w, "t")}
      and (${named(w, "goal", "t.parent_goal_id")}
        or t.parent_key_result_id in (${sampleKeyResultIds(w)}))`;
const parentKpiPointer = (w: string): SQL =>
  sql`${realKpi(w, "t")} and ${named(w, "kpi", "t.parent_kpi_id")}`;
const goalOwnerPointer = (w: string): SQL =>
  sql`${realGoal(w, "t")}
      and (${named(w, "member", "t.champion_id")}
        or ${named(w, "member", "t.member_id")})`;
const kpiOwnerPointer = (w: string): SQL =>
  sql`${realKpi(w, "t")}
      and (${named(w, "member", "t.owner_member_id")}
        or ${named(w, "member", "t.member_id")})`;
const reviewerPointer = (w: string): SQL =>
  sql`${realGoal(w, "t")} and ${named(w, "member", "t.reviewer_id")}`;
const managerPointer = (w: string): SQL =>
  sql`t.workspace_id = ${w} and t.deleted_at is null
      and not ${named(w, "member", "t.id")}
      and ${named(w, "member", "t.manager_id")}`;
const facilitatorPointer = (w: string): SQL =>
  sql`t.workspace_id = ${w} and t.deleted_at is null
      and (not ${named(w, "cycle", "t.id")} or ${kept(w, "cycle", "t.id")})
      and (${named(w, "member", "t.sponsor_id")}
        or ${named(w, "member", "t.facilitator_id")})`;

/** A live root the ledger names and that is not kept. */
const removable = (
  w: string,
  type: string,
  container?: KeptContainerType,
): SQL =>
  sql`t.workspace_id = ${w} and t.deleted_at is null
      and ${named(w, type, "t.id")}
      ${container ? sql`and not ${kept(w, container, "t.id")}` : sql``}`;

/** Each root kind with its table, in the order the removal stamps them. */
const ROOT_TABLES: readonly {
  readonly key: keyof SampleRemovedCounts;
  readonly type: string;
  readonly table: string;
  readonly container?: KeptContainerType;
}[] = [
  { key: "goals", type: "goal", table: "goals" },
  { key: "kpis", type: "kpi", table: "kpis" },
  {
    key: "kpiTrees",
    type: "kpi_tree",
    table: "kpi_trees",
    container: "kpi_tree",
  },
  {
    key: "kpiCategories",
    type: "kpi_category",
    table: "kpi_categories",
    container: "kpi_category",
  },
  { key: "sessions", type: "session", table: "okr_sessions" },
  { key: "workflowItems", type: "workflow_issue", table: "cycle_issues" },
  {
    key: "workflowItems",
    type: "workflow_priority",
    table: "cycle_priorities",
  },
  { key: "spaces", type: "space", table: "spaces", container: "space" },
  { key: "cycles", type: "cycle", table: "cycles", container: "cycle" },
  { key: "members", type: "member", table: "workspace_members" },
];

// Children of the ledger's live goals and KPIs. `real` adds "written after
// the load", which is S5's real row.
const childKeyResults = (w: string, real: boolean): SQL =>
  sql`select count(*)::int as n from key_results c
       join goals g on g.id = c.goal_id and g.deleted_at is null
      where c.workspace_id = ${w} and c.deleted_at is null
        and ${named(w, "goal", "g.id")}
        ${real ? sql`and c.created_at > ${cutoffOf(w, "goal", "g.id")}` : sql``}`;
const childCheckIns = (w: string, real: boolean): SQL =>
  sql`select count(*)::int as n from check_ins c
       join goals g on g.id = c.subject_id and g.deleted_at is null
      where c.workspace_id = ${w} and c.deleted_at is null
        and c.subject_type = 'goal'
        and ${named(w, "goal", "g.id")}
        ${real ? sql`and c.created_at > ${cutoffOf(w, "goal", "g.id")}` : sql``}`;
const childComments = (w: string, real: boolean): SQL =>
  sql`select count(*)::int as n from comments c
       join goals g on g.deleted_at is null and g.workspace_id = ${w}
        and ${named(w, "goal", "g.id")}
        and (
          (c.subject_type = 'goal' and c.subject_id = g.id)
          or (c.subject_type = 'key_result' and c.subject_id in (
            select k.id from key_results k where k.goal_id = g.id))
          or (c.subject_type = 'check_in' and c.subject_id in (
            select ci.id from check_ins ci
             where ci.subject_type = 'goal' and ci.subject_id = g.id))
        )
      where c.workspace_id = ${w} and c.deleted_at is null
        ${real ? sql`and c.created_at > ${cutoffOf(w, "goal", "g.id")}` : sql``}`;
const childKpiReadings = (w: string, real: boolean): SQL =>
  sql`select count(*)::int as n from kpi_records c
       join kpis k on k.id = c.kpi_id and k.deleted_at is null
      where c.workspace_id = ${w} and c.deleted_at is null
        and ${named(w, "kpi", "k.id")}
        ${real ? sql`and c.created_at > ${cutoffOf(w, "kpi", "k.id")}` : sql``}`;

async function count(tx: OperationTx, query: SQL): Promise<number> {
  const result = await tx.execute<{ n: number }>(query);
  return Number(result.rows[0]?.n ?? 0);
}

const countWhere = (table: string, where: SQL): SQL =>
  sql`select count(*)::int as n from ${sql.raw(table)} t where ${where}`;

// ── The plan ────────────────────────────────────────────────────────────

/** What a removal would do now. Reads only; runs in the caller's transaction. */
export async function planSampleRemoval(
  tx: OperationTx,
  workspaceId: string,
): Promise<SampleRemovalPlan> {
  const w = workspaceId;
  const loads = await tx.execute<{ load_id: string }>(sql`
    select distinct load_id from sample_records
     where workspace_id = ${w} and removed_at is null and deleted_at is null
     order by load_id`);

  const removed: Record<keyof SampleRemovedCounts, number> = {
    members: 0,
    spaces: 0,
    cycles: 0,
    goals: 0,
    keyResults: await count(tx, childKeyResults(w, false)),
    checkIns: await count(tx, childCheckIns(w, false)),
    comments: await count(tx, childComments(w, false)),
    kpiCategories: 0,
    kpiTrees: 0,
    kpis: 0,
    kpiReadings: await count(tx, childKpiReadings(w, false)),
    sessions: 0,
    workflowItems: 0,
  };
  for (const root of ROOT_TABLES) {
    removed[root.key] += await count(
      tx,
      countWhere(root.table, removable(w, root.type, root.container)),
    );
  }

  const realRowsRemoved: SampleRealCounts = {
    keyResults: await count(tx, childKeyResults(w, true)),
    checkIns: await count(tx, childCheckIns(w, true)),
    comments: await count(tx, childComments(w, true)),
    kpiReadings: await count(tx, childKpiReadings(w, true)),
  };

  const pointersCleared: SamplePointerCounts = {
    parentLinks:
      (await count(tx, countWhere("goals", parentGoalPointer(w)))) +
      (await count(tx, countWhere("kpis", parentKpiPointer(w)))),
    owners:
      (await count(tx, countWhere("goals", goalOwnerPointer(w)))) +
      (await count(tx, countWhere("kpis", kpiOwnerPointer(w)))),
    reviewers: await count(tx, countWhere("goals", reviewerPointer(w))),
    managers: await count(
      tx,
      countWhere("workspace_members", managerPointer(w)),
    ),
    facilitators: await count(tx, countWhere("cycles", facilitatorPointer(w))),
  };

  const keptContainers: KeptContainer[] = [];
  for (const [type, table, nameColumn] of [
    ["space", "spaces", "name"],
    ["cycle", "cycles", "name"],
    ["kpi_category", "kpi_categories", "name"],
    ["kpi_tree", "kpi_trees", "name"],
  ] as const) {
    const rows = await tx.execute<{ id: string; name: string }>(sql`
      select t.id, t.${sql.raw(nameColumn)} as name from ${sql.raw(table)} t
       where t.workspace_id = ${w} and t.deleted_at is null
         and ${named(w, type, "t.id")}
         and ${kept(w, type, "t.id")}
       order by t.id`);
    for (const row of rows.rows) {
      keptContainers.push({ type, id: row.id, name: row.name });
    }
  }

  const blocked = await tx.execute<{ id: string; name: string }>(sql`
    select t.id, t.name from workspace_members t
     where t.workspace_id = ${w} and t.deleted_at is null
       and t.user_id is not null
       and ${named(w, "member", "t.id")}
     order by t.name`);

  const frameKept =
    (await count(
      tx,
      sql`select count(*)::int as n from annual_frames
           where workspace_id = ${w} and deleted_at is null`,
    )) > 0;

  return {
    loadIds: loads.rows.map((row) => row.load_id),
    removed,
    realRowsRemoved,
    pointersCleared,
    keptContainers,
    blockedBy: blocked.rows,
    frameKept,
  };
}

// ── The removal ─────────────────────────────────────────────────────────

/**
 * Soft-deletes every removable root and its key results, clears the pointers
 * real rows hold, and closes the ledger. Runs inside the caller's Operation
 * transaction (S9); the caller has already checked the plan.
 *
 * Returns the cycle and space of every goal whose alignment changed, for the
 * caller to recompute.
 */
export async function applySampleRemoval(
  tx: OperationTx,
  workspaceId: string,
  removerMemberId: string,
): Promise<{ cycleId: string | null; spaceId: string | null }[]> {
  const w = workspaceId;
  const now = new Date();
  const touched: { cycleId: string | null; spaceId: string | null }[] = [];

  // Pointers first: every predicate reads the ledger, which closes last.
  // openokr:allow-mutation: the Operation's own transaction (design S6, S9).
  const unparented = await tx.execute<{
    cycle_id: string | null;
    space_id: string | null;
  }>(sql`
    update goals t set parent_goal_id = null, parent_key_result_id = null,
           updated_at = ${now}
     where ${parentGoalPointer(w)}
    returning t.cycle_id, t.space_id`);
  for (const row of unparented.rows) {
    touched.push({ cycleId: row.cycle_id, spaceId: row.space_id });
  }
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update kpis t set parent_kpi_id = null, updated_at = ${now}
     where ${parentKpiPointer(w)}`);
  // One owner per goal holds throughout (METHOD.md §1): the remover takes it.
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update goals t set
      champion_id = case when ${named(w, "member", "t.champion_id")}
        then ${removerMemberId}::uuid else t.champion_id end,
      member_id = case when ${named(w, "member", "t.member_id")}
        then ${removerMemberId}::uuid else t.member_id end,
      updated_at = ${now}
     where ${goalOwnerPointer(w)}`);
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update kpis t set
      owner_member_id = case when ${named(w, "member", "t.owner_member_id")}
        then ${removerMemberId}::uuid else t.owner_member_id end,
      member_id = case when ${named(w, "member", "t.member_id")}
        then ${removerMemberId}::uuid else t.member_id end,
      updated_at = ${now}
     where ${kpiOwnerPointer(w)}`);
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update goals t set reviewer_id = null, updated_at = ${now}
     where ${reviewerPointer(w)}`);
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update workspace_members t set manager_id = null, updated_at = ${now}
     where ${managerPointer(w)}`);
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update cycles t set
      sponsor_id = case when ${named(w, "member", "t.sponsor_id")}
        then null else t.sponsor_id end,
      facilitator_id = case when ${named(w, "member", "t.facilitator_id")}
        then null else t.facilitator_id end,
      updated_at = ${now}
     where ${facilitatorPointer(w)}`);

  // A goal's key results go with it, stamped with the same instant, which is
  // what `goals.restore` reads to bring them back.
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update key_results t set deleted_at = ${now}
     where t.workspace_id = ${w} and t.deleted_at is null
       and t.goal_id in (
         select g.id from goals g
          where g.workspace_id = ${w} and g.deleted_at is null
            and ${named(w, "goal", "g.id")})`);
  // A removed space's memberships, and a removed member's memberships.
  // openokr:allow-mutation: the Operation's own transaction.
  await tx.execute(sql`
    update space_members t set deleted_at = ${now}
     where t.workspace_id = ${w} and t.deleted_at is null
       and (${named(w, "member", "t.member_id")}
         or t.space_id in (
           select s.id from spaces s
            where s.workspace_id = ${w} and s.deleted_at is null
              and ${named(w, "space", "s.id")}
              and not ${kept(w, "space", "s.id")}))`);

  // A container's verdict reads only real rows, which nothing below stamps,
  // so `removable` answers the same before and after each kind is stamped.
  const removedCycles = new Set<string>();
  for (const root of ROOT_TABLES) {
    const returning =
      root.table === "goals"
        ? sql`returning t.id, t.cycle_id, t.space_id`
        : sql`returning t.id, null::uuid as cycle_id, null::uuid as space_id`;
    // openokr:allow-mutation: the Operation's own transaction (design S8).
    const stamped = await tx.execute<{
      id: string;
      cycle_id: string | null;
      space_id: string | null;
    }>(sql`
      update ${sql.raw(root.table)} t set deleted_at = ${now}
       where ${removable(w, root.type, root.container)}
      ${returning}`);
    for (const row of stamped.rows) {
      if (root.table === "goals") {
        touched.push({ cycleId: row.cycle_id, spaceId: row.space_id });
      }
      if (root.table === "cycles") {
        removedCycles.add(row.id);
      }
    }
  }

  // openokr:allow-mutation: the Operation's own transaction (design S1).
  await tx.execute(sql`
    update sample_records set removed_at = ${now}, updated_at = ${now}
     where workspace_id = ${w} and removed_at is null and deleted_at is null`);

  return touched.filter(
    (scope) => scope.cycleId === null || !removedCycles.has(scope.cycleId),
  );
}
