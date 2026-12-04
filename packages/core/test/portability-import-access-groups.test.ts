/**
 * An archive import keeps the bindings that name the workspace's standard
 * group and a matched member's own group (a K12 follow-up,
 * docs/design/kpi-access.md §4.1.11, docs/design/ids-across-a-move.md §6).
 *
 * The target workspace was provisioned with its own `workspace_standard`
 * group, and a member matched by email may already have a `member` group
 * there. Both are one-per-workspace or one-per-member under a unique index,
 * so the archived row collides and is skipped. Before this change every
 * binding naming it then failed its foreign key: a goal, a space or a task
 * shared with everyone arrived shared with nobody.
 */
import { withWorkspace } from "@openokr/db";
import { workerDb } from "@openokr/test-support/db";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ensureMemberGroup } from "../src/access/contexts.ts";
import { callAction } from "../src/actions/registry.ts";
import { readArchive } from "../src/portability/archive.ts";
import { exportWorkspace } from "../src/portability/export.ts";
import {
  type ImportDifference,
  importWorkspace,
} from "../src/portability/import.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

const ANA = "44444444-4444-4444-8444-444444444444";
const OWNER_B = "55555555-5555-4555-8555-555555555555";
const BEA = "66666666-6666-4666-8666-666666666666";
const PASSPHRASE = "correct horse battery staple";

let pool: Pool;
let sourceWorkspaceId: string;
let targetWorkspaceId: string;
let targetOwnerMemberId: string;

beforeEach(async () => {
  const wb = await workerDb();
  pool = wb.appPool;
  await wb.truncateAllTables();
  await wb.admin.query(
    `insert into users (id, name, email)
     values ($1, 'Ana', 'ana@example.com'),
            ($2, 'Target Owner', 'target-owner@example.com'),
            ($3, 'Bea', 'bea@example.com')`,
    [ANA, OWNER_B, BEA],
  );
  sourceWorkspaceId = (
    await provisionWorkspaceForUser(pool, { id: ANA, name: "Ana" })
  ).workspaceId;
  const target = await provisionWorkspaceForUser(pool, {
    id: OWNER_B,
    name: "Target Owner",
  });
  targetWorkspaceId = target.workspaceId;
  targetOwnerMemberId = target.memberId;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

const call = <T>(
  workspaceId: string,
  userId: string,
  name: string,
  input: unknown,
) =>
  callAction(
    { pool, workspaceId, actor: { kind: "human", userId } },
    name as never,
    input as never,
  ) as Promise<T>;

/** A target member on the built-in Member role, with a sign-in. */
async function addTargetMember(userId: string, name: string): Promise<string> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, user_id, name, kind, status, role_id)
     select gen_random_uuid(), $1, $2, $3, 'human', 'active', r.id
       from workspace_roles r
      where r.workspace_id = $1 and r.builtin_key = 'member'
     returning id`,
    [targetWorkspaceId, userId, name],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("member insert returned no row");
  return id;
}

/** A space, a goal in it and a task in it, all made by Ana in the source. */
async function seedSource(): Promise<void> {
  const cycle = await call<{ id: string }>(
    sourceWorkspaceId,
    ANA,
    "cycles.create",
    {
      on: "2030-02-15",
      mode: "quarterly",
    },
  );
  const space = await call<{ id: string }>(
    sourceWorkspaceId,
    ANA,
    "spaces.create",
    {
      name: "Moved space",
    },
  );
  await call(sourceWorkspaceId, ANA, "goals.create", {
    title: "Moved goal",
    cycleId: cycle.id,
    level: "team",
    ownerKind: "space",
    spaceId: space.id,
    weight: 1,
  });
  await call(sourceWorkspaceId, ANA, "tasks.create", {
    spaceId: space.id,
    title: "Moved task",
  });
}

async function moveIntoTarget(): Promise<ImportDifference> {
  const exported = await withWorkspace(drizzle(pool), sourceWorkspaceId, (tx) =>
    exportWorkspace({
      tx,
      workspaceId: sourceWorkspaceId,
      passphrase: PASSPHRASE,
      instance: "test-source",
    }),
  );
  const archive = readArchive(exported.bytes, { passphrase: PASSPHRASE });
  return withWorkspace(drizzle(pool), targetWorkspaceId, (tx) =>
    importWorkspace({
      tx,
      workspaceId: targetWorkspaceId,
      archive,
      dryRun: false,
      actorMemberId: targetOwnerMemberId,
    }),
  );
}

/** Live bindings on the context of one imported object, as `kind:level:tag`. */
async function bindingsOf(
  table: "goals" | "spaces" | "tasks",
  column: "title" | "name",
  value: string,
): Promise<string[]> {
  const wb = await workerDb();
  const resourceType =
    table === "goals" ? "goal" : table === "spaces" ? "space" : "task";
  const { rows } = await wb.admin.query<{ binding: string }>(
    `select concat_ws(':',
              case when g.kind = 'member' then 'member:' || g.member_id
                   else g.kind end,
              b.level, coalesce(b.tag, '-')) as binding
       from ${table} o
       join access_contexts c
         on c.resource_id = o.id and c.resource_type = $3 and c.deleted_at is null
       join access_bindings b on b.context_id = c.id and b.deleted_at is null
       join access_groups g on g.id = b.group_id
      where o.workspace_id = $1 and o.${column} = $2
      order by 1`,
    [targetWorkspaceId, value, resourceType],
  );
  return rows.map((row) => row.binding);
}

describe("an archive import keeps the bindings of the target's existing groups", () => {
  it("a goal, a space and a task shared with everyone stay shared with everyone, and a plain member lists them", async () => {
    await seedSource();
    const bea = await addTargetMember(BEA, "Bea");
    expect(bea).toBeTruthy();

    await moveIntoTarget();

    const { goals } = await call<{ goals: Array<{ title: string }> }>(
      targetWorkspaceId,
      BEA,
      "goals.list",
      {},
    );
    expect(goals.map((goal) => goal.title)).toContain("Moved goal");
    const spaces = await call<Array<{ name: string }>>(
      targetWorkspaceId,
      BEA,
      "spaces.list",
      {},
    );
    expect(spaces.map((space) => space.name)).toContain("Moved space");
    const tasks = await call<Array<{ title: string }>>(
      targetWorkspaceId,
      BEA,
      "tasks.list",
      {},
    );
    expect(tasks.map((task) => task.title)).toContain("Moved task");

    expect(await bindingsOf("goals", "title", "Moved goal")).toContain(
      "workspace_standard:10:-",
    );
    expect(await bindingsOf("spaces", "name", "Moved space")).toContain(
      "workspace_standard:10:-",
    );
    expect(await bindingsOf("tasks", "title", "Moved task")).toContain(
      "workspace_standard:10:-",
    );

    // The one standard group the target already had, and no second one.
    const wb = await workerDb();
    const groups = await wb.admin.query<{ n: string }>(
      `select count(*)::text as n from access_groups
        where workspace_id = $1 and kind = 'workspace_standard' and deleted_at is null`,
      [targetWorkspaceId],
    );
    expect(groups.rows[0]?.n).toBe("1");
  });

  it("a member matched by email keeps the bindings that name them, on the group they already had", async () => {
    await seedSource();
    // Ana is already in the target, with her own member group.
    const anaInTarget = await addTargetMember(ANA, "Ana");
    const anaGroup = await withWorkspace(
      drizzle(pool),
      targetWorkspaceId,
      (tx) =>
        ensureMemberGroup(tx, {
          workspaceId: targetWorkspaceId,
          memberId: anaInTarget,
        }),
    );

    const diff = await moveIntoTarget();
    expect(diff.merged.map((member) => member.email)).toContain(
      "ana@example.com",
    );

    expect(await bindingsOf("goals", "title", "Moved goal")).toContain(
      `member:${anaInTarget}:100:champion`,
    );
    const wb = await workerDb();
    const groups = await wb.admin.query<{ id: string }>(
      `select id from access_groups
        where workspace_id = $1 and kind = 'member' and member_id = $2
          and deleted_at is null`,
      [targetWorkspaceId, anaInTarget],
    );
    expect(groups.rows.map((row) => row.id)).toEqual([anaGroup]);
  });
});
