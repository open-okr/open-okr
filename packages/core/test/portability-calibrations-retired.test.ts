/**
 * `cycle_calibrations` is no longer read (plan 0.11.0 R1,
 * docs/design/adaptable-practice.md §3.1, CAL-3 to CAL-5).
 *
 * The workspace archive leaves the table out and an older archive that lists
 * it still imports. The person export keeps handing each author their notes
 * until 0.12.0 drops the table (R-Q3 a).
 */
import { withWorkspace } from "@openokr/db";
import { workerDb } from "@openokr/test-support/db";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { buildPersonalExport } from "../src/people/export.ts";
import {
  type ArchiveRecord,
  type ReadArchiveResult,
  readArchive,
} from "../src/portability/archive.ts";
import { exportWorkspace } from "../src/portability/export.ts";
import { importWorkspace } from "../src/portability/import.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

const ANA = "44444444-4444-4444-8444-444444444444";
const OWNER_B = "55555555-5555-4555-8555-555555555555";
const PASSPHRASE = "correct horse battery staple";
const REASON = "The regulator moved the launch window to November";

let pool: Pool;
let sourceWorkspaceId: string;
let sourceMemberId: string;
let targetWorkspaceId: string;
let targetMemberId: string;
let cycleId: string;

beforeEach(async () => {
  const wb = await workerDb();
  pool = wb.appPool;
  await wb.truncateAllTables();
  await wb.admin.query(
    `insert into users (id, name, email)
     values ($1, 'Ana', 'ana@example.com'),
            ($2, 'Target Owner', 'target-owner@example.com')`,
    [ANA, OWNER_B],
  );
  const source = await provisionWorkspaceForUser(pool, {
    id: ANA,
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

  cycleId = (
    (await callAction(
      {
        pool,
        workspaceId: sourceWorkspaceId,
        actor: { kind: "human", userId: ANA },
      },
      "cycles.create" as never,
      { on: "2030-02-15", mode: "quarterly" } as never,
    )) as { id: string }
  ).id;
  // Written straight into the table, as a pre-0.2.0 instance left it.
  await wb.admin.query(
    `insert into cycle_calibrations (id, workspace_id, cycle_id, reason, author_member_id)
     values (gen_random_uuid(), $1, $2, $3, $4)`,
    [sourceWorkspaceId, cycleId, REASON, sourceMemberId],
  );
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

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

function importIntoTarget(archive: ReadArchiveResult) {
  return withWorkspace(drizzle(pool), targetWorkspaceId, (tx) =>
    importWorkspace({
      tx,
      workspaceId: targetWorkspaceId,
      archive,
      dryRun: false,
      actorMemberId: targetMemberId,
    }),
  );
}

describe("cycle_calibrations is no longer read (0.11.0 R1)", () => {
  it("CAL-3: an archive of a workspace holding a calibration does not list the table", async () => {
    const archive = await exportSource();
    expect(archive.manifest.tables).not.toContain("cycle_calibrations");
    expect(
      archive.records.some(
        (record) => record.r === "row" && record.t === "cycle_calibrations",
      ),
    ).toBe(false);
  });

  it("CAL-4: a 0.10.x archive listing calibrations imports, writes none, and skips nothing more", async () => {
    const archive = await exportSource();
    const legacy: ReadArchiveResult = {
      ...archive,
      manifest: {
        ...archive.manifest,
        tables: [...archive.manifest.tables, "cycle_calibrations"],
        counts: { ...archive.manifest.counts, cycle_calibrations: 1 },
      },
      records: [
        ...archive.records,
        {
          r: "row",
          t: "cycle_calibrations",
          d: {
            id: "88888888-8888-4888-8888-888888888888",
            workspace_id: sourceWorkspaceId,
            cycle_id: cycleId,
            reason: REASON,
            author_member_id: sourceMemberId,
            at: "2026-01-15T00:00:00.000Z",
            created_at: "2026-01-15T00:00:00.000Z",
            updated_at: "2026-01-15T00:00:00.000Z",
            deleted_at: null,
          },
        } as ArchiveRecord,
      ],
    };

    const diff = await importIntoTarget(legacy);

    expect(diff.created.cycle_calibrations).toBeUndefined();
    expect(diff.skipped.cycle_calibrations).toBeUndefined();
    expect(diff.created.cycles).toBeGreaterThan(0);
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ n: string }>(
      "select count(*)::text as n from cycle_calibrations where workspace_id = $1",
      [targetWorkspaceId],
    );
    expect(rows[0]?.n).toBe("0");
  });

  it("CAL-5: the author's personal export still holds the calibration note", async () => {
    const personal = await withWorkspace(
      drizzle(pool),
      sourceWorkspaceId,
      (tx) =>
        buildPersonalExport(tx, {
          workspaceId: sourceWorkspaceId,
          memberId: sourceMemberId,
        }),
    );
    const notes = personal.tables.find(
      (table) => table.table === "cycle_calibrations",
    );
    expect(notes?.rows.map((row) => row.reason)).toEqual([REASON]);
  });
});
