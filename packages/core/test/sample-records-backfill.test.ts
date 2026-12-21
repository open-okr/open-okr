import { workerDb } from "@openokr/test-support/db";
import { beforeEach, describe, expect, it } from "vitest";
import { backfillSampleRecords } from "../../db/src/data-changes/0039_backfill_sample_records.ts";
import { callAction } from "../src/actions/registry.ts";
import { buildDemoWorkspace } from "../src/demo/builder.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Data change 0039 (docs/design/sample-data-removal.md §3 option b, §9 B3):
 * a sample loaded before the ledger existed is recorded from the audit trail,
 * and only what the trail proves.
 */

const OWNER = "backfill-owner";
let workspaceId: string;

const runBackfill = async () => {
  const wb = await workerDb();
  const client = await wb.admin.connect();
  try {
    await client.query("begin");
    const result = await backfillSampleRecords.runBatch(client, null);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
};

const ledger = async () => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    load_id: string;
    subject_type: string;
  }>(
    "select load_id, subject_type from sample_records where workspace_id = $1",
    [workspaceId],
  );
  return rows;
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3)",
    [OWNER, "Backfill Owner", "backfill-owner@example.com"],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Backfill Owner",
  });
  workspaceId = provisioned.workspaceId;
});

describe("0039: recording a sample loaded before 0.12.0", () => {
  it("records every root the audit trail proves, under one load, once", async () => {
    const wb = await workerDb();
    // A load as 0.11 made it: no ledger.
    await buildDemoWorkspace({
      pool: wb.appPool,
      workspaceId,
      adminUserId: OWNER,
    });
    expect(await ledger()).toHaveLength(0);

    const first = await runBackfill();
    expect(first.done).toBe(true);
    expect(first.rowsSkipped).toBe(0);
    const rows = await ledger();
    expect(first.rowsChanged).toBe(rows.length);
    expect(new Set(rows.map((row) => row.load_id)).size).toBe(1);
    expect(new Set(rows.map((row) => row.subject_type))).toEqual(
      new Set([
        "member",
        "space",
        "cycle",
        "goal",
        "kpi_category",
        "kpi_tree",
        "kpi",
        "session",
        "workflow_issue",
        "workflow_priority",
      ]),
    );
    expect(rows.filter((row) => row.subject_type === "member")).toHaveLength(7);

    // A second run changes nothing.
    expect(await runBackfill()).toMatchObject({ rowsChanged: 0 });
    expect(await ledger()).toHaveLength(rows.length);

    // The preview is the dry run a person reads, and it sees the load.
    const plan = await callAction(
      {
        pool: wb.appPool,
        workspaceId,
        actor: { kind: "human", userId: OWNER },
      },
      "workspace.sampleRemovalPreview",
      {},
    );
    expect(plan.removed.members).toBe(7);
    expect(plan.realRowsRemoved.comments).toBe(0);
  });

  it("records nothing in a workspace that never loaded the sample", async () => {
    expect(await runBackfill()).toMatchObject({
      rowsChanged: 0,
      rowsSkipped: 0,
    });
    expect(await ledger()).toHaveLength(0);
  });

  it("leaves a load the wizard recorded alone", async () => {
    const wb = await workerDb();
    await buildDemoWorkspace({
      pool: wb.appPool,
      workspaceId,
      adminUserId: OWNER,
      recordSample: true,
    });
    const before = await ledger();
    expect(await runBackfill()).toMatchObject({ rowsChanged: 0 });
    expect(await ledger()).toHaveLength(before.length);
  });
});
