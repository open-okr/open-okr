/**
 * Archive import gives every KPI its access context (plan 0.11.0 K12,
 * docs/design/kpi-access.md §4.1.3, AC-40 to AC-44).
 *
 * A 0.9.x archive is built from a 0.10.0 one by taking out what 0.9.x never
 * wrote: the space KPI's context and its bindings, and the standard and owner
 * bindings on the spaceless KPI's context. Its activities sit on no context,
 * or on the source's workspace context, as 0.10.x wrote for a KPI with none.
 */
import { withWorkspace } from "@openokr/db";
import { workerDb } from "@openokr/test-support/db";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { ensureKpiAccessBindingsInTx } from "../src/kpis/access.ts";
import {
  type ArchiveRecord,
  type ReadArchiveResult,
  readArchive,
} from "../src/portability/archive.ts";
import { exportWorkspace } from "../src/portability/export.ts";
import {
  type ImportDifference,
  importWorkspace,
} from "../src/portability/import.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

const OWNER_A = "44444444-4444-4444-8444-444444444444";
const OWNER_B = "55555555-5555-4555-8555-555555555555";
const PASSPHRASE = "correct horse battery staple";

let pool: Pool;
let sourceWorkspaceId: string;
let sourceMemberId: string;
let targetWorkspaceId: string;
let targetMemberId: string;

beforeEach(async () => {
  const wb = await workerDb();
  pool = wb.appPool;
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3), ($4, $5, $6)",
    [
      OWNER_A,
      "Ana",
      "ana@example.com",
      OWNER_B,
      "Target Owner",
      "target-owner@example.com",
    ],
  );
  const source = await provisionWorkspaceForUser(pool, {
    id: OWNER_A,
    name: "Ana",
  });
  sourceWorkspaceId = source.workspaceId;
  sourceMemberId = source.memberId;
  const target = await provisionWorkspaceForUser(pool, {
    id: OWNER_B,
    name: "Target Owner",
  });
  targetWorkspaceId = target.workspaceId;
  targetMemberId = target.memberId;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

const asSource = (name: string, input: unknown) =>
  callAction(
    {
      pool,
      workspaceId: sourceWorkspaceId,
      actor: { kind: "human", userId: OWNER_A },
    },
    name as never,
    input as never,
  );

/** A space KPI and a spaceless KPI owned by Ana, each with two values. */
async function seedSource(): Promise<{ spaceKpi: string; spaceless: string }> {
  const [space] = (await asSource("spaces.list", {})) as { id: string }[];
  const spaceKpi = (await asSource("kpis.create", {
    title: "Weekly active teams",
    frequency: "monthly",
    ownerKind: "space",
    spaceId: space?.id,
    ownerMemberId: sourceMemberId,
  })) as { id: string };
  const spaceless = (await asSource("kpis.create", {
    title: "Net revenue retention",
    frequency: "monthly",
    ownerMemberId: sourceMemberId,
  })) as { id: string };
  for (const kpiId of [spaceKpi.id, spaceless.id]) {
    await asSource("kpis.record", {
      kpiId,
      on: "2026-10-01",
      actualValue: 10,
    });
    await asSource("kpis.record", {
      kpiId,
      on: "2026-11-01",
      actualValue: 12,
    });
  }
  return { spaceKpi: spaceKpi.id, spaceless: spaceless.id };
}

async function exportSource(): Promise<ReadArchiveResult> {
  const exported = await withWorkspace(drizzle(pool), sourceWorkspaceId, (tx) =>
    exportWorkspace({
      tx,
      workspaceId: sourceWorkspaceId,
      passphrase: PASSPHRASE,
      instance: "test-source",
    }),
  );
  return readArchive(exported.bytes, { passphrase: PASSPHRASE });
}

/** The archive as 0.9.x wrote it, from the 0.10.0 one. */
function as09(
  archive: ReadArchiveResult,
  kpis: { spaceKpi: string; spaceless: string },
): ReadArchiveResult {
  const rows = (table: string) =>
    archive.records.flatMap((record) =>
      record.r === "row" && record.t === table
        ? [record.d as Record<string, unknown>]
        : [],
    );
  const contextOf = (kpiId: string) =>
    String(
      rows("access_contexts").find(
        (row) => row.resource_type === "kpi" && row.resource_id === kpiId,
      )?.id,
    );
  const workspaceContext = String(
    rows("access_contexts").find((row) => row.resource_type === "workspace")
      ?.id,
  );
  const standardGroup = String(
    rows("access_groups").find((row) => row.kind === "workspace_standard")?.id,
  );
  const spaceCtx = contextOf(kpis.spaceKpi);
  const spacelessCtx = contextOf(kpis.spaceless);

  let spaceActivity = 0;
  const records = archive.records.flatMap((record): ArchiveRecord[] => {
    if (record.r !== "row") return [record];
    const row = record.d as Record<string, unknown>;
    if (record.t === "access_contexts" && row.id === spaceCtx) return [];
    if (record.t === "access_bindings") {
      if (row.context_id === spaceCtx) return [];
      if (
        row.context_id === spacelessCtx &&
        (row.tag === "owner" || row.group_id === standardGroup)
      ) {
        return [];
      }
    }
    if (record.t === "activities" && row.subject_type === "kpi") {
      if (row.subject_id === kpis.spaceKpi) {
        // One on no context, one on the workspace context.
        const contextId = spaceActivity === 0 ? null : workspaceContext;
        spaceActivity += 1;
        return [{ ...record, d: { ...row, context_id: contextId } }];
      }
      return [{ ...record, d: { ...row, context_id: null } }];
    }
    return [record];
  });
  return { ...archive, records };
}

function importIntoTarget(
  archive: ReadArchiveResult,
  dryRun: boolean,
): Promise<ImportDifference> {
  return withWorkspace(drizzle(pool), targetWorkspaceId, (tx) =>
    importWorkspace({
      tx,
      workspaceId: targetWorkspaceId,
      archive,
      dryRun,
      actorMemberId: targetMemberId,
    }),
  );
}

interface Arrived {
  readonly id: string;
  readonly ownerMemberId: string;
  readonly contexts: string[];
}

async function arrived(title: string): Promise<Arrived> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    id: string;
    owner_member_id: string;
  }>(
    "select id, owner_member_id from kpis where workspace_id = $1 and title = $2",
    [targetWorkspaceId, title],
  );
  const kpi = rows[0];
  if (!kpi) throw new Error(`${title} did not arrive`);
  const contexts = await wb.admin.query<{ id: string }>(
    `select id from access_contexts
      where workspace_id = $1 and resource_type = 'kpi'
        and resource_id = $2 and deleted_at is null`,
    [targetWorkspaceId, kpi.id],
  );
  return {
    id: kpi.id,
    ownerMemberId: kpi.owner_member_id,
    contexts: contexts.rows.map((row) => row.id),
  };
}

/** Live bindings on a context, as `kind:level:tag`, agents by their name. */
async function bindingsOn(contextId: string): Promise<string[]> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ binding: string }>(
    `select concat_ws(':',
              case when g.kind = 'member' and m.kind = 'agent' then 'agent'
                   when g.kind = 'member' then 'member:' || g.member_id
                   else g.kind end,
              b.level, coalesce(b.tag, '-')) as binding
       from access_bindings b
       join access_groups g on g.id = b.group_id
       left join workspace_members m on m.id = g.member_id
      where b.context_id = $1 and b.deleted_at is null
      order by 1`,
    [contextId],
  );
  return rows.map((row) => row.binding);
}

describe("importing a 0.9.x archive gives every KPI its access context", () => {
  it("AC-40: a space KPI with no context gets one, with the standard and owner bindings", async () => {
    const kpis = await seedSource();
    const diff = await importIntoTarget(
      as09(await exportSource(), kpis),
      false,
    );

    const kpi = await arrived("Weekly active teams");
    expect(kpi.contexts).toHaveLength(1);
    expect(await bindingsOn(kpi.contexts[0] as string)).toEqual(
      [
        `member:${kpi.ownerMemberId}:100:owner`,
        "workspace_standard:10:-",
      ].sort(),
    );
    expect(diff.kpiAccess.contextsCreated).toBe(1);
  });

  it("AC-41: a spaceless KPI's agent-only context gains the standard and owner bindings, and no second context", async () => {
    const kpis = await seedSource();
    const archive = as09(await exportSource(), kpis);
    const agentsBefore = archive.records.filter(
      (record) =>
        record.r === "row" &&
        record.t === "access_bindings" &&
        record.d.tag == null &&
        record.d.level === 10,
    ).length;
    expect(agentsBefore).toBeGreaterThan(0);

    await importIntoTarget(archive, false);

    const kpi = await arrived("Net revenue retention");
    expect(kpi.contexts).toHaveLength(1);
    const bindings = await bindingsOn(kpi.contexts[0] as string);
    expect(bindings).toContain("workspace_standard:10:-");
    expect(bindings).toContain(`member:${kpi.ownerMemberId}:100:owner`);
    // The Champion's and the Coach's bindings are carried, never added.
    expect(bindings.filter((b) => b.startsWith("agent:"))).toEqual([
      "agent:10:-",
      "agent:10:-",
    ]);
  });

  it("AC-42: the KPI's activities, on no context or the workspace context, move to the KPI's context and a member's feed shows them", async () => {
    const kpis = await seedSource();
    await importIntoTarget(as09(await exportSource(), kpis), false);

    const wb = await workerDb();
    for (const title of ["Weekly active teams", "Net revenue retention"]) {
      const kpi = await arrived(title);
      const { rows } = await wb.admin.query<{ context_id: string | null }>(
        `select context_id from activities
          where workspace_id = $1 and subject_type = 'kpi' and subject_id = $2`,
        [targetWorkspaceId, kpi.id],
      );
      expect(rows).toHaveLength(2);
      expect(rows.map((row) => row.context_id)).toEqual([
        kpi.contexts[0],
        kpi.contexts[0],
      ]);
    }

    const feed = (await callAction(
      {
        pool,
        workspaceId: targetWorkspaceId,
        actor: { kind: "human", userId: OWNER_B },
      },
      "activities.workspaceFeed",
      {},
    )) as Array<{ subjectType: string; subjectId: string }>;
    const space = await arrived("Weekly active teams");
    expect(
      feed.filter(
        (item) => item.subjectType === "kpi" && item.subjectId === space.id,
      ),
    ).toHaveLength(2);
  });

  it("AC-43: a 0.10.0 archive whose KPIs have their contexts gets no new context", async () => {
    await seedSource();
    const diff = await importIntoTarget(await exportSource(), false);

    expect(diff.kpiAccess.contextsCreated).toBe(0);
    // The archive's `workspace_standard` group maps onto the target's own,
    // so its bindings travel with the owner bindings and K12 adds nothing.
    expect(diff.kpiAccess.bindingsAdded).toBe(0);
    for (const title of ["Weekly active teams", "Net revenue retention"]) {
      const kpi = await arrived(title);
      expect(kpi.contexts).toHaveLength(1);
      const bindings = await bindingsOn(kpi.contexts[0] as string);
      expect(
        bindings.filter((b) => b === "workspace_standard:10:-"),
      ).toHaveLength(1);
      expect(bindings.filter((b) => b.endsWith(":owner"))).toHaveLength(1);
    }
  });

  it("AC-44: a dry run writes nothing and counts the context it would create", async () => {
    const kpis = await seedSource();
    const archive = as09(await exportSource(), kpis);
    const wb = await workerDb();
    const count = async () =>
      Number(
        (
          await wb.admin.query<{ n: string }>(
            "select count(*)::text as n from access_contexts where workspace_id = $1",
            [targetWorkspaceId],
          )
        ).rows[0]?.n,
      );
    const before = await count();

    const dry = await importIntoTarget(archive, true);

    expect(await count()).toBe(before);
    expect(dry.kpiAccess).toEqual({ contextsCreated: 1, bindingsAdded: 4 });
    const real = await importIntoTarget(archive, false);
    expect(real.kpiAccess.contextsCreated).toBe(dry.kpiAccess.contextsCreated);
  });

  it("a second import of the same KPIs writes no context or binding", async () => {
    const kpis = await seedSource();
    await importIntoTarget(as09(await exportSource(), kpis), false);
    const kpi = await arrived("Weekly active teams");
    const before = await bindingsOn(kpi.contexts[0] as string);

    await withWorkspace(drizzle(pool), targetWorkspaceId, async (tx) => {
      expect(
        await ensureKpiAccessBindingsInTx(tx, {
          workspaceId: targetWorkspaceId,
          kpiId: kpi.id,
        }),
      ).toEqual({ contextsCreated: 0, bindingsAdded: 0 });
    });
    expect(await bindingsOn(kpi.contexts[0] as string)).toEqual(before);
  });
});

describe("kpi_shares is no longer read (0.11.0 K11)", () => {
  it("AC-52: an export lists no kpi_shares and carries none of its rows", async () => {
    await seedSource();
    const archive = await exportSource();
    expect(archive.manifest.tables).not.toContain("kpi_shares");
    expect(archive.manifest.counts.kpi_shares).toBeUndefined();
    expect(
      archive.records.some(
        (record) => record.r === "row" && record.t === "kpi_shares",
      ),
    ).toBe(false);
  });

  it("AC-53: a 0.10.x archive that lists kpi_shares imports and skips nothing for it", async () => {
    const kpis = await seedSource();
    const archive = await exportSource();
    // What a 0.10.x export wrote: the table in the manifest, and a row of it.
    const legacy: ReadArchiveResult = {
      ...archive,
      manifest: {
        ...archive.manifest,
        tables: [...archive.manifest.tables, "kpi_shares"],
        counts: { ...archive.manifest.counts, kpi_shares: 1 },
      },
      records: [
        ...archive.records,
        {
          r: "row",
          t: "kpi_shares",
          d: {
            id: "77777777-7777-4777-8777-777777777777",
            workspace_id: sourceWorkspaceId,
            kpi_id: kpis.spaceless,
            member_id: sourceMemberId,
            access: "read",
            created_by_id: sourceMemberId,
            created_at: "2026-10-01T00:00:00.000Z",
            updated_at: "2026-10-01T00:00:00.000Z",
            deleted_at: null,
          },
        } as ArchiveRecord,
      ],
    };

    const diff = await importIntoTarget(legacy, false);

    expect(diff.created.kpi_shares).toBeUndefined();
    expect(diff.skipped.kpi_shares).toBeUndefined();
    expect(diff.created.kpis).toBe(2);
    // The table is dropped in 0.12.0 (K13), so there is nothing to count: the
    // import succeeding with the row ignored is the whole claim.
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ n: string }>(
      "select count(*)::text as n from information_schema.tables where table_name = 'kpi_shares'",
    );
    expect(rows[0]?.n).toBe("0");
  });
});
