import { randomBytes } from "node:crypto";
import { copyFileSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  connectionOptions,
  testDbEnv,
  workerDb,
} from "@openokr/test-support/db";
import pg from "pg";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  DATA_CHANGE_LOCK_KEY,
  type DataChangeBatchResult,
  type DataChangeClient,
  DataChangeError,
  type DataChangeScript,
  dataChangeStatus,
  runDataChanges,
} from "../src/data-change.ts";
import {
  dataChangeCommand,
  parseDataChangeArgs,
} from "../src/data-change-command.ts";
import { backfillMemberTimezone } from "../src/data-changes/0001_backfill_member_timezone.ts";
import { seedChampionAgent } from "../src/data-changes/0006_seed_champion_agent.ts";
import { backfillBlockerGoal } from "../src/data-changes/0008_backfill_blocker_goal.ts";
import { bindAgentsToSpacelessItems } from "../src/data-changes/0009_bind_agents_to_spaceless_items.ts";
import { scrubErasedMemberNames } from "../src/data-changes/0010_scrub_erased_member_names.ts";
import { sealAccountTokens } from "../src/data-changes/0011_seal_account_tokens.ts";
import { carryStrategicIssueMinimum } from "../src/data-changes/0014_carry_strategic_issue_minimum.ts";
import { carryObjectiveLengthLimit } from "../src/data-changes/0015_carry_objective_length_limit.ts";
import { carryCoachStrictness } from "../src/data-changes/0016_carry_coach_strictness.ts";
import { keyResultKindFromDirection } from "../src/data-changes/0017_key_result_kind_from_direction.ts";
import { keyResultScoreComputed } from "../src/data-changes/0018_key_result_score_computed.ts";
import { dropAlignmentPenalties } from "../src/data-changes/0019_drop_alignment_penalties.ts";
import { kpiTargetTypeFromDirection } from "../src/data-changes/0020_kpi_target_type_from_direction.ts";
import { kpiRecoveringToBand } from "../src/data-changes/0021_kpi_recovering_to_band.ts";
import { kpiNamedOwner } from "../src/data-changes/0022_kpi_named_owner.ts";
import { blockerClockToCheckIn } from "../src/data-changes/0023_blocker_clock_to_check_in.ts";
import { retireRhythmScoreThreshold } from "../src/data-changes/0024_retire_rhythm_score_threshold.ts";
import { verifyFirstAccount } from "../src/data-changes/0025_verify_first_account.ts";
import { kpiCorridorFollowsWorkspace } from "../src/data-changes/0026_kpi_corridor_follows_workspace.ts";
import { sessionShiftsDocument } from "../src/data-changes/0027_session_shifts_document.ts";
import { decisionTextDocument } from "../src/data-changes/0028_decision_text_document.ts";
import { managementAnswerDocument } from "../src/data-changes/0029_management_answer_document.ts";
import { stageNoteDocuments } from "../src/data-changes/0030_stage_note_documents.ts";
import { digestNoteDocument } from "../src/data-changes/0031_digest_note_document.ts";
import { revalidationNoteDocuments } from "../src/data-changes/0032_revalidation_note_documents.ts";
import { attachmentRowsFromText } from "../src/data-changes/0033_attachment_rows_from_text.ts";
import { shortIds } from "../src/data-changes/0034_short_ids.ts";
import { indexContentNeverQueued } from "../src/data-changes/0035_index_content_never_queued.ts";
import { kpiAccessContexts } from "../src/data-changes/0037_kpi_access_contexts.ts";
import { kpiContextsSweep } from "../src/data-changes/0038_kpi_contexts_sweep.ts";
import { plainTextDocument } from "../src/data-changes/plain-text-document.ts";
import { registeredDataChanges } from "../src/data-changes/registry.ts";
import { runMigrations } from "../src/migrate.ts";

/** Every migration file, in order. */
const MIGRATIONS = join(import.meta.dirname, "../migrations");

/**
 * A directory holding every migration that sorts before `prefix`, for a test
 * of a data change whose columns a later migration dropped: the backfills
 * for the plain prose columns ran on 0.3, before 0144 removed them.
 */
function migrationsBefore(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), "openokr-migrations-"));
  for (const name of readdirSync(MIGRATIONS)) {
    if (name.endsWith(".sql") && name < prefix) {
      copyFileSync(join(MIGRATIONS, name), join(dir, name));
    }
  }
  return dir;
}

/**
 * Every migration before 0165, which made `short_id` not null on the seven
 * addressable tables (plan 0.8.0 C1). A test that writes those rows by hand,
 * the way a release before 0.7.0 wrote them, runs on the schema its script
 * ran against.
 */
const beforeShortIdsNotNull = (): string => migrationsBefore("0165");

/**
 * The data-change runner (P2-T12 test plan). Batched, resumable, idempotent
 * by ledger, and frozen against a schema that has moved on since a script
 * was written.
 */

let scratchDb: string;
let client: pg.Client;

const connectScratch = async (): Promise<pg.Client> => {
  const wb = await workerDb();
  const admin = wb.admin.options;
  const scratch = new pg.Client({
    host: admin.host,
    port: admin.port,
    user: admin.user,
    password: admin.password as string,
    database: scratchDb,
  });
  await scratch.connect();
  return scratch;
};

beforeEach(async () => {
  const wb = await workerDb();
  scratchDb = `${wb.databaseName}_data_change`;
  await wb.admin.query(`drop database if exists ${scratchDb} with (force)`);
  // Explicit UTF8, the same as the test template. A bare `create database`
  // inherits the cluster's encoding, which on a Windows install is WIN1252,
  // and a migration carrying any character WIN1252 cannot represent then
  // fails here and nowhere else. CI's Postgres initialises as UTF8, so the
  // difference shows up only on a developer's machine, where it reads as a
  // bug in whatever migration happens to be newest.
  await wb.admin.query(
    `create database ${scratchDb} ` +
      `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
  );
  client = await connectScratch();
});

afterEach(async () => {
  await client.end();
  const wb = await workerDb();
  await wb.admin.query(`drop database if exists ${scratchDb} with (force)`);
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

/** Two rows at a time, flagging them, returning the batch's own cursor and
 * count. Shared by `countingScript` and the deliberately-flaky variant
 * below, so both run the exact same batch logic. */
async function runCountingBatch(
  tx: DataChangeClient,
  cursor: string | null,
): Promise<DataChangeBatchResult> {
  const { rows } = await tx.query<{ id: number }>(
    `update _counting_fixture
        set flagged = true
      where flagged = false
        and id in (
          select id from _counting_fixture
           where flagged = false
             and ($1::int is null or id > $1::int)
           order by id
           limit 2
        )
      returning id`,
    [cursor],
  );
  const lastId =
    rows.length > 0 ? String(Math.max(...rows.map((row) => row.id))) : cursor;
  return {
    done: rows.length < 2,
    cursor: lastId ?? undefined,
    rowsChanged: rows.length,
  };
}

/** A script over a tiny table of its own, batching two rows at a time,
 * counting how many times `runBatch` is actually called so a test can
 * prove resumption picks up mid-script rather than restarting. */
function countingScript(calls: { n: number }): DataChangeScript {
  return {
    name: "0001_counting",
    summary: "Sets flagged = true on every row of _counting_fixture.",
    expects: [
      { table: "_counting_fixture", column: "id", dataType: "integer" },
      { table: "_counting_fixture", column: "flagged", dataType: "boolean" },
    ],
    async runBatch(tx, cursor) {
      calls.n += 1;
      return runCountingBatch(tx, cursor);
    },
  };
}

describe("runDataChanges", () => {
  it("batches through every row and records the ledger as complete", async () => {
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await client.query(
      "insert into _counting_fixture (id) select generate_series(1, 5)",
    );

    const calls = { n: 0 };
    const outcomes = await runDataChanges(client, {
      scripts: [countingScript(calls)],
    });

    expect(outcomes).toEqual([
      { name: "0001_counting", batches: 3, rowsChanged: 5 },
    ]);
    expect(calls.n).toBe(3); // 2 + 2 + 1

    const flagged = await client.query(
      "select count(*)::int as n from _counting_fixture where flagged",
    );
    expect(flagged.rows[0]?.n).toBe(5);

    const ledger = await client.query(
      "select completed_at, batches, rows_changed from _data_changes where name = '0001_counting'",
    );
    expect(ledger.rows[0]?.completed_at).not.toBeNull();
    expect(ledger.rows[0]?.batches).toBe(3);
    expect(Number(ledger.rows[0]?.rows_changed)).toBe(5);
  });

  it("is idempotent: a completed script runs no batches on a second call", async () => {
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await client.query("insert into _counting_fixture (id) values (1)");

    const first = { n: 0 };
    await runDataChanges(client, { scripts: [countingScript(first)] });
    expect(first.n).toBe(1);

    const second = { n: 0 };
    const outcomes = await runDataChanges(client, {
      scripts: [countingScript(second)],
    });
    expect(outcomes).toEqual([]);
    expect(second.n).toBe(0);
  });

  it("resumes from the last committed cursor rather than restarting", async () => {
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await client.query(
      "insert into _counting_fixture (id) select generate_series(1, 4)",
    );

    // A script whose second batch always throws, simulating a crash after
    // the first batch already committed.
    let attempt = 0;
    const flaky: DataChangeScript = {
      name: "0001_counting",
      summary: "Sets flagged = true on every row of _counting_fixture.",
      expects: [
        { table: "_counting_fixture", column: "id", dataType: "integer" },
        { table: "_counting_fixture", column: "flagged", dataType: "boolean" },
      ],
      async runBatch(tx, cursor) {
        attempt += 1;
        if (attempt === 2) {
          throw new Error("simulated crash");
        }
        return runCountingBatch(tx, cursor);
      },
    };

    await expect(
      runDataChanges(client, { scripts: [flaky] }),
    ).rejects.toBeInstanceOf(DataChangeError);

    const afterCrash = await client.query(
      "select count(*)::int as n from _counting_fixture where flagged",
    );
    expect(afterCrash.rows[0]?.n).toBe(2); // only the first batch landed

    // A fresh run resumes: it must not re-run the first batch's rows, and
    // must finish the remaining two.
    const resumed = { n: 0 };
    const outcomes = await runDataChanges(client, {
      scripts: [countingScript(resumed)],
    });
    expect(outcomes[0]?.rowsChanged).toBe(2); // only the remaining rows
    // Two calls, not the three a from-scratch run needs (2 + 2 + 0): the
    // first finds exactly the two remaining rows and cannot yet tell that
    // is all of them (its own `done` only turns true on a batch smaller
    // than the limit), so a second, empty batch is what actually confirms
    // completion. Resuming still skips the batch a from-scratch run would
    // have spent on the two rows this test's own crash already committed.
    expect(resumed.n).toBe(2);

    const afterResume = await client.query(
      "select count(*)::int as n from _counting_fixture where flagged",
    );
    expect(afterResume.rows[0]?.n).toBe(4);
  });

  it("refuses a script whose expected column no longer exists", async () => {
    const script: DataChangeScript = {
      name: "0001_stale",
      summary: "Expects a column that was never created.",
      expects: [
        {
          table: "_counting_fixture",
          column: "does_not_exist",
          dataType: "text",
        },
      ],
      async runBatch() {
        return { done: true, rowsChanged: 0 };
      },
    };
    await client.query("create table _counting_fixture (id int primary key)");

    await expect(runDataChanges(client, { scripts: [script] })).rejects.toThrow(
      /does_not_exist/,
    );
  });

  it("counts a script as done once the migration that retires it dropped its columns", async () => {
    // Guided-inputs change 13 (docs/design/guided-inputs.md §4.7). A fresh
    // instance never ran a backfill whose columns a later migration dropped,
    // after that migration's own guard proved nothing was left to convert.
    // Refusing it there would stop every script after it, for good.
    let ran = false;
    const retired: DataChangeScript = {
      name: "0001_retired",
      summary: "Read a column a later migration dropped.",
      expects: [
        { table: "_counting_fixture", column: "dropped", dataType: "text" },
      ],
      retiredBy: "0999_drop_it.sql",
      async runBatch() {
        ran = true;
        return { done: true, rowsChanged: 0 };
      },
    };
    const calls = { n: 0 };
    const later = { ...countingScript(calls), name: "0002_counting" };
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await client.query(
      "insert into _counting_fixture (id) values (1), (2), (3)",
    );
    await client.query(
      "create table _migrations (name text primary key, checksum text not null)",
    );
    await client.query(
      "insert into _migrations (name, checksum) values ('0999_drop_it.sql', 'x')",
    );

    const outcomes = await runDataChanges(client, {
      scripts: [retired, later],
    });
    expect(ran).toBe(false);
    expect(
      outcomes.map((outcome) => [outcome.name, outcome.rowsChanged]),
    ).toEqual([
      ["0001_retired", 0],
      ["0002_counting", 3],
    ]);
    const { rows } = await client.query<{ completed_at: Date | null }>(
      "select completed_at from _data_changes where name = '0001_retired'",
    );
    expect(rows[0]?.completed_at).not.toBeNull();
  });

  it("still refuses a retired script whose migration has not run", async () => {
    // The columns missing and the migration not recorded is a schema that
    // moved some other way, which is exactly what the check is for.
    const retired: DataChangeScript = {
      name: "0001_retired",
      summary: "Read a column a later migration dropped.",
      expects: [
        { table: "_counting_fixture", column: "dropped", dataType: "text" },
      ],
      retiredBy: "0999_drop_it.sql",
      async runBatch() {
        return { done: true, rowsChanged: 0 };
      },
    };
    await client.query("create table _counting_fixture (id int primary key)");

    await expect(
      runDataChanges(client, { scripts: [retired] }),
    ).rejects.toThrow(/dropped/);
  });

  it("refuses a script whose expected column changed type", async () => {
    const script: DataChangeScript = {
      name: "0001_retyped",
      summary: "Expects an integer id, finds text.",
      expects: [
        { table: "_counting_fixture", column: "id", dataType: "integer" },
      ],
      async runBatch() {
        return { done: true, rowsChanged: 0 };
      },
    };
    await client.query("create table _counting_fixture (id text primary key)");

    await expect(runDataChanges(client, { scripts: [script] })).rejects.toThrow(
      /expects _counting_fixture\.id to be integer/,
    );
  });

  it("refuses two scripts with the same name", async () => {
    const a = countingScript({ n: 0 });
    const b = countingScript({ n: 0 });
    await expect(
      runDataChanges(client, { scripts: [a, b] }),
    ).rejects.toBeInstanceOf(DataChangeError);
  });
});

// PLAN §5.1: data changes run on the administrator's schedule, and `status`
// reports what is pending. Nothing reported it until 0.7.0 (plan P9).
describe("dataChangeStatus", () => {
  const second: DataChangeScript = {
    ...countingScript({ n: 0 }),
    name: "0002_counting_again",
  };

  it("reports every script as not yet run on a database that never ran one, and writes nothing", async () => {
    const status = await dataChangeStatus(client, [
      countingScript({ n: 0 }),
      second,
    ]);
    expect(status.map((one) => [one.name, one.state])).toEqual([
      ["0001_counting", "not yet run"],
      ["0002_counting_again", "not yet run"],
    ]);
    // Read-only: the ledger is not created by asking about it.
    const ledger = await client.query(
      "select to_regclass('_data_changes') as found",
    );
    expect(ledger.rows[0]?.found).toBeNull();
  });

  // `./openokr data-change` on a fresh install runs every registered script
  // against today's schema. One that expects a column a later migration
  // dropped, and does not name that migration as `retiredBy`, would stop
  // every install there, so the whole registry is run here.
  it("runs every registered script to completion on a fresh database", async () => {
    await runMigrations(client, { dirs: [MIGRATIONS] });
    const scripts = registeredDataChanges(undefined);
    await runDataChanges(client, { scripts });
    const status = await dataChangeStatus(client, scripts);
    expect(status.filter((one) => one.state !== "complete")).toEqual([]);
  }, 120_000);

  it("tells a completed script from one that started and stopped", async () => {
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await runDataChanges(client, { scripts: [countingScript({ n: 0 })] });
    await client.query(
      "insert into _data_changes (name, checksum, cursor, batches) values ($1, 'x', '2', 1)",
      [second.name],
    );

    const status = await dataChangeStatus(client, [
      second,
      countingScript({ n: 0 }),
    ]);
    expect(status.map((one) => [one.name, one.state])).toEqual([
      ["0001_counting", "complete"],
      ["0002_counting_again", "in progress"],
    ]);
  });
});

/**
 * A run inside a time budget, for the Helm chart's hook (plan 0.8.0 H10c,
 * docs/design/worker-deployment.md D18). Helm waits for a hook up to its own
 * timeout and then fails the release, cutting the batch in flight; a budget
 * the runner keeps ends the run cleanly between two batches instead.
 */
describe("the command with --max-seconds", () => {
  const output = () => {
    const out: string[] = [];
    const err: string[] = [];
    return {
      out,
      err,
      io: {
        out: (text: string) => {
          out.push(text);
        },
        err: (text: string) => {
          err.push(text);
        },
      },
    };
  };

  const fixture = async (rows: number) => {
    await client.query(
      "create table _counting_fixture (id int primary key, flagged boolean not null default false)",
    );
    await client.query(
      `insert into _counting_fixture (id) select generate_series(1, ${rows})`,
    );
  };

  const flaggedRows = async () =>
    (
      await client.query(
        "select count(*)::int as n from _counting_fixture where flagged",
      )
    ).rows[0]?.n;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stops after the batch that crosses the budget, says what is left, and exits 0; the next run resumes", async () => {
    await fixture(5);
    // Each batch takes 600 ms by this clock, so the second batch crosses a
    // budget of one second and the third never starts.
    let clock = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    const calls = { n: 0 };
    const script: DataChangeScript = {
      ...countingScript(calls),
      async runBatch(tx, cursor) {
        calls.n += 1;
        clock += 600;
        return runCountingBatch(tx, cursor);
      },
    };
    const later = { ...countingScript({ n: 0 }), name: "0002_not_started" };
    const run = output();

    const code = await dataChangeCommand(
      client,
      [script, later],
      { status: false, maxSeconds: 1 },
      run.io,
    );

    expect(code).toBe(0);
    expect(calls.n).toBe(2);
    expect(await flaggedRows()).toBe(4);
    const printed = run.out.join("");
    expect(printed).toMatch(/0001_counting: 2 batch\(es\), 4 row\(s\) changed/);
    expect(printed).toMatch(/Stopped at the 1-second budget/);
    expect(printed).toMatch(/0001_counting: in progress\./);
    expect(printed).toMatch(/0002_not_started: not yet run\./);
    expect(run.err).toEqual([]);

    // The cursor was kept, so the next run takes the last row and stops.
    vi.restoreAllMocks();
    const resumed = { n: 0 };
    const again = output();
    expect(
      await dataChangeCommand(
        client,
        [countingScript(resumed), later],
        { status: false, maxSeconds: 240 },
        again.io,
      ),
    ).toBe(0);
    expect(resumed.n).toBe(1);
    expect(await flaggedRows()).toBe(5);
    expect(again.out.join("")).toMatch(/Data changes: all 2 complete\./);
  });

  it("says another run is going and exits 0 at once when the lock is held", async () => {
    await fixture(3);
    const holder = await connectScratch();
    try {
      await holder.query("select pg_advisory_lock($1)", [DATA_CHANGE_LOCK_KEY]);
      const calls = { n: 0 };
      const run = output();
      const began = Date.now();

      const code = await dataChangeCommand(
        client,
        [countingScript(calls)],
        { status: false, maxSeconds: 240 },
        run.io,
      );

      expect(code).toBe(0);
      expect(Date.now() - began).toBeLessThan(5_000);
      expect(calls.n).toBe(0);
      expect(run.out.join("")).toMatch(
        /Another data-change run holds the lock/,
      );
      expect(await flaggedRows()).toBe(0);
    } finally {
      await holder.end();
    }
  });

  it("exits 1 naming a script that throws, and the ledger keeps its last committed batch", async () => {
    await fixture(4);
    let attempt = 0;
    const flaky: DataChangeScript = {
      ...countingScript({ n: 0 }),
      async runBatch(tx, cursor) {
        attempt += 1;
        if (attempt === 2) {
          throw new Error("simulated failure");
        }
        return runCountingBatch(tx, cursor);
      },
    };
    const run = output();

    const code = await dataChangeCommand(
      client,
      [flaky],
      { status: false, maxSeconds: 240 },
      run.io,
    );

    expect(code).toBe(1);
    expect(run.err.join("")).toMatch(/0001_counting failed on batch 2/);
    expect(run.err.join("")).toMatch(/simulated failure/);
    const ledger = await client.query(
      "select cursor, batches, completed_at from _data_changes where name = '0001_counting'",
    );
    expect(ledger.rows[0]).toMatchObject({
      cursor: "2",
      batches: 1,
      completed_at: null,
    });
    expect(await flaggedRows()).toBe(2);
  });

  it("without a budget, runs to the end as before", async () => {
    await fixture(5);
    const calls = { n: 0 };
    const run = output();

    expect(
      await dataChangeCommand(
        client,
        [countingScript(calls)],
        { status: false },
        run.io,
      ),
    ).toBe(0);
    expect(calls.n).toBe(3);
    expect(run.out.join("")).toMatch(
      /Ran 1 script\(s\):\n {2}0001_counting: 3 batch\(es\), 5 row\(s\) changed\n/,
    );
  });
});

describe("parseDataChangeArgs", () => {
  it("reads a run, a status and a budget", () => {
    expect(parseDataChangeArgs([])).toEqual({ status: false });
    expect(parseDataChangeArgs(["--status"])).toEqual({ status: true });
    expect(parseDataChangeArgs(["--max-seconds", "240"])).toEqual({
      status: false,
      maxSeconds: 240,
    });
    expect(parseDataChangeArgs(["--max-seconds=60"])).toEqual({
      status: false,
      maxSeconds: 60,
    });
  });

  it("reads `run` as the name of the default (plan 0.8.1 U1)", () => {
    // Early versions needed it, and an operator's upgrade script may still
    // pass it: the demo server's did, and its 0.8.0 upgrade stopped on it.
    expect(parseDataChangeArgs(["run"])).toEqual({ status: false });
    expect(parseDataChangeArgs(["run", "--max-seconds", "240"])).toEqual({
      status: false,
      maxSeconds: 240,
    });
  });

  it.each([
    [["--max-seconds"]],
    [["--max-seconds", "0"]],
    [["--max-seconds", "soon"]],
    [["--max-seconds", "2.5"]],
    [["--status", "--max-seconds", "60"]],
    [["--fast"]],
    // `run` and `--status` ask for opposite things.
    [["run", "--status"]],
    [["run", "run"]],
    [["--status", "run"]],
  ])("refuses %j as a usage error", (argv) => {
    expect(parseDataChangeArgs(argv)).toHaveProperty("usage");
  });
});

describe("the sample script: backfilling member timezone", () => {
  it("sets a member's timezone from their workspace's, only where it was null", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });

    // Both tables' own id columns are deliberately without a database
    // default (§3: "application-generated... a row arriving without an id
    // is a bug, not something to paper over"), so a raw insert has to
    // supply one itself the way the application layer always does.
    const workspace = await client.query<{ id: string }>(
      `insert into workspaces (id, name, slug, settings)
       values (gen_random_uuid(), 'Acme', 'acme', '{"timezone": "Asia/Kuala_Lumpur"}'::jsonb)
       returning id`,
    );
    const workspaceId = workspace.rows[0]?.id;

    await client.query(
      `insert into workspace_members (id, workspace_id, name, kind, status, timezone)
       values (gen_random_uuid(), $1, 'No Timezone', 'human', 'active', null),
              (gen_random_uuid(), $1, 'Has Timezone', 'human', 'active', 'UTC')`,
      [workspaceId],
    );

    const outcomes = await runDataChanges(client, {
      scripts: [backfillMemberTimezone],
    });
    expect(outcomes[0]?.rowsChanged).toBe(1);

    const members = await client.query<{ name: string; timezone: string }>(
      "select name, timezone from workspace_members order by name",
    );
    expect(members.rows).toEqual([
      { name: "Has Timezone", timezone: "UTC" },
      { name: "No Timezone", timezone: "Asia/Kuala_Lumpur" },
    ]);
  });
});

describe("0006: seeding the Champion into workspaces that predate it", () => {
  it("creates the agent, its member and a view binding on every existing space", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });

    const workspace = await client.query<{ id: string }>(
      `insert into workspaces (id, name, slug, settings)
       values (gen_random_uuid(), 'Old', 'old', '{}'::jsonb)
       returning id`,
    );
    const workspaceId = workspace.rows[0]?.id as string;

    const space = await client.query<{ id: string }>(
      `insert into spaces (id, workspace_id, name)
       values (gen_random_uuid(), $1, 'Product') returning id`,
      [workspaceId],
    );
    const spaceId = space.rows[0]?.id as string;
    await client.query(
      `insert into access_contexts (id, workspace_id, resource_type, resource_id)
       values (gen_random_uuid(), $1, 'space', $2)`,
      [workspaceId, spaceId],
    );

    const first = await runDataChanges(client, {
      scripts: [seedChampionAgent],
    });
    expect(first[0]?.rowsChanged).toBe(1);

    const agent = await client.query<{
      kind: string;
      schedule: string;
      autonomy: string;
      member_kind: string;
    }>(
      `select a.kind, a.schedule, a.autonomy, m.kind as member_kind
         from agents a join workspace_members m on m.id = a.member_id
        where a.workspace_id = $1`,
      [workspaceId],
    );
    expect(agent.rows).toEqual([
      {
        kind: "champion",
        schedule: "hourly",
        autonomy: "propose",
        member_kind: "agent",
      },
    ]);

    // Bound to the space, and to nothing else. The workspace context is the
    // one grant a rhythm agent must never hold.
    const bindings = await client.query<{
      resource_type: string;
      level: number;
    }>(
      `select c.resource_type, b.level
         from agents a
         join access_groups g on g.member_id = a.member_id and g.kind = 'member'
         join access_bindings b on b.group_id = g.id
         join access_contexts c on c.id = b.context_id
        where a.workspace_id = $1`,
      [workspaceId],
    );
    expect(bindings.rows).toEqual([{ resource_type: "space", level: 10 }]);
  });

  it("leaves a workspace that already has a Champion alone", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });

    const workspace = await client.query<{ id: string }>(
      `insert into workspaces (id, name, slug, settings)
       values (gen_random_uuid(), 'New', 'new', '{}'::jsonb)
       returning id`,
    );
    const workspaceId = workspace.rows[0]?.id as string;

    await runDataChanges(client, { scripts: [seedChampionAgent] });
    // A second run over the same rows: the ledger would skip a finished
    // script, so the script is called directly to prove the predicate itself
    // is what makes it safe.
    const again = await seedChampionAgent.runBatch(client, null);
    expect(again.rowsChanged).toBe(0);

    const count = await client.query<{ n: string }>(
      "select count(*)::text as n from agents where workspace_id = $1",
      [workspaceId],
    );
    expect(count.rows[0]?.n).toBe("1");
  });
});

describe("0008: recording the goal on blockers that have none", () => {
  it("takes each blocker's goal from its key result, and leaves one with no key result alone", async () => {
    await runMigrations(client, {
      dirs: [beforeShortIdsNotNull()],
    });

    // The shape `sessions.createBlocker` left behind before completeness
    // review H-10: a key result, and no goal. Raw inserts, because this is a
    // repair of rows the application wrote wrongly, and the application no
    // longer writes them that way.
    const { rows } = await client.query<{
      workspace_id: string;
      goal_id: string;
      key_result_id: string;
      member_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Owner', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), m.workspace_id, 'Keep customers', 'company',
                'workspace', m.id, m.id,
                '{"start": "2026-07-01", "end": "2026-09-30"}'::jsonb
           from m
         returning id, workspace_id
       ), k as (
         insert into key_results (id, workspace_id, goal_id, title, direction,
                                  indicator_type, baseline_value,
                                  target_value, current_value)
         select gen_random_uuid(), g.workspace_id, g.id, 'Retention',
                'increase', 'lagging', 0, 10, 0
           from g
         returning id, goal_id, workspace_id
       )
       select k.workspace_id, k.goal_id, k.id as key_result_id, m.id as member_id
         from k, m`,
    );
    const seeded = rows[0];
    if (!seeded) {
      throw new Error("seeding failed");
    }

    await client.query(
      `insert into blockers (id, workspace_id, key_result_id, type, owner_id,
                             next_action, opened_at, due_at, source)
       values (gen_random_uuid(), $1, $2, 'resource', $3, 'Ask', now(), now(), 'session'),
              (gen_random_uuid(), $1, null, 'resource', $3, 'Ask', now(), now(), 'manual')`,
      [seeded.workspace_id, seeded.key_result_id, seeded.member_id],
    );

    const outcomes = await runDataChanges(client, {
      scripts: [backfillBlockerGoal],
    });
    expect(outcomes[0]?.rowsChanged).toBe(1);

    const after = await client.query<{ goal_id: string | null }>(
      "select goal_id from blockers order by key_result_id nulls last",
    );
    expect(after.rows.map((row) => row.goal_id)).toEqual([
      seeded.goal_id,
      null,
    ]);
  });
});

describe("0009: binding the built-in agents to what belongs to no space", () => {
  it("binds both agents to a company goal and a workspace KPI, gives the KPI a context, and leaves space items alone", async () => {
    await runMigrations(client, {
      dirs: [beforeShortIdsNotNull()],
    });

    // A workspace as it stood before completeness review H-04: two agents
    // bound to their space, a company goal with its own context and no agent
    // binding, a workspace KPI with no context at all, and a space KPI.
    const { rows } = await client.query<{
      workspace_id: string;
      goal_context: string;
      kpi_id: string;
      space_kpi_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), s as (
         insert into spaces (id, workspace_id, name)
         select gen_random_uuid(), w.id, 'Product' from w returning id, workspace_id
       ), owner as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Owner', 'human', 'active' from w
         returning id, workspace_id
       ), champion as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'OKR Champion', 'agent', 'active' from w
         returning id, workspace_id
       ), coach as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'OKR Coach', 'agent', 'active' from w
         returning id, workspace_id
       ), agents_in as (
         insert into agents (id, workspace_id, member_id, name, kind)
         select gen_random_uuid(), champion.workspace_id, champion.id, 'OKR Champion', 'champion' from champion
         union all
         select gen_random_uuid(), coach.workspace_id, coach.id, 'OKR Coach', 'coach' from coach
         returning id
       ), groups_in as (
         insert into access_groups (id, workspace_id, kind, member_id)
         select gen_random_uuid(), champion.workspace_id, 'member', champion.id from champion
         union all
         select gen_random_uuid(), coach.workspace_id, 'member', coach.id from coach
         returning id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), owner.workspace_id, 'Keep customers',
                'company', 'workspace', owner.id, owner.id,
                '{"start": "2026-07-01", "end": "2026-09-30"}'::jsonb
           from owner
         returning id, workspace_id
       ), gc as (
         insert into access_contexts (id, workspace_id, resource_type, resource_id)
         select gen_random_uuid(), g.workspace_id, 'goal', g.id from g
         returning id
       ), k as (
         insert into kpis (id, workspace_id, short_id, title, frequency)
         select gen_random_uuid(), w.id, 'K-1', 'Net revenue retention', 'monthly' from w
         returning id
       ), sk as (
         insert into kpis (id, workspace_id, short_id, title, frequency, owner_kind, space_id)
         select gen_random_uuid(), s.workspace_id, 'K-2', 'Activation', 'weekly', 'space', s.id from s
         returning id
       )
       select w.id as workspace_id, gc.id as goal_context,
              k.id as kpi_id, sk.id as space_kpi_id
         from w, gc, k, sk, (select count(*) from agents_in) a, (select count(*) from groups_in) gr`,
    );
    const seeded = rows[0];
    if (!seeded) {
      throw new Error("seeding failed");
    }

    const outcomes = await runDataChanges(client, {
      scripts: [bindAgentsToSpacelessItems],
    });
    // Two agents times a goal and a KPI.
    expect(outcomes[0]?.rowsChanged).toBe(4);

    const contexts = await client.query<{ resource_id: string }>(
      "select resource_id from access_contexts where resource_type = 'kpi'",
    );
    expect(contexts.rows.map((row) => row.resource_id)).toEqual([
      seeded.kpi_id,
    ]);

    const bindings = await client.query<{
      member_name: string;
      resource_type: string;
    }>(
      `select m.name as member_name, c.resource_type
         from access_bindings b
         join access_groups g on g.id = b.group_id
         join workspace_members m on m.id = g.member_id
         join access_contexts c on c.id = b.context_id
        order by m.name, c.resource_type`,
    );
    expect(bindings.rows).toEqual([
      { member_name: "OKR Champion", resource_type: "goal" },
      { member_name: "OKR Champion", resource_type: "kpi" },
      { member_name: "OKR Coach", resource_type: "goal" },
      { member_name: "OKR Coach", resource_type: "kpi" },
    ]);

    // A second run of the ledger does nothing; a fresh run of the script,
    // as after a restore, binds nothing new either.
    await client.query("delete from _data_changes");
    const again = await runDataChanges(client, {
      scripts: [bindAgentsToSpacelessItems],
    });
    expect(again[0]?.rowsChanged).toBe(0);
  });
});

describe("0010: taking erased members' names out of the feed", () => {
  it("strips the name from member.erased, replaces it on entries about the erased member, and leaves everyone else's", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const { rows } = await client.query<{
      erased_id: string;
      kept_id: string;
      workspace_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), erased as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Erased member', 'human', 'suspended' from w
         returning id, workspace_id
       ), kept as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Still Here', 'human', 'active' from w
         returning id
       )
       select erased.id as erased_id, kept.id as kept_id,
              erased.workspace_id
         from erased, kept`,
    );
    const seeded = rows[0] as {
      erased_id: string;
      kept_id: string;
      workspace_id: string;
    };
    const insert = (kind: string, subject: string, name: string) =>
      client.query(
        `insert into activities (id, workspace_id, kind, payload, actor_kind, subject_type, subject_id)
         values (gen_random_uuid(), $1, $2, jsonb_build_object('name', $3::text), 'human', 'workspace_member', $4)`,
        [seeded.workspace_id, kind, name, subject],
      );
    await insert("member.erased", seeded.erased_id, "Real Name");
    await insert("member.updated", seeded.erased_id, "Real Name");
    await insert("member.updated", seeded.kept_id, "Still Here");

    const [result] = await runDataChanges(client, {
      scripts: [scrubErasedMemberNames],
    });
    expect(result?.rowsChanged).toBe(2);

    const after = await client.query<{ kind: string; payload: object }>(
      "select kind, payload from activities order by kind, payload::text",
    );
    expect(after.rows).toEqual([
      { kind: "member.erased", payload: {} },
      { kind: "member.updated", payload: { name: "Erased member" } },
      { kind: "member.updated", payload: { name: "Still Here" } },
    ]);

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [scrubErasedMemberNames],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0011: sealing the identity-provider tokens stored in plain text", () => {
  const ROOT = randomBytes(32).toString("base64");
  const SEALED =
    /^openokr-sealed:v1:[0-9a-f]{16}:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/;

  const seedAccount = async (
    id: string,
    tokens: [string | null, string | null, string | null],
  ) => {
    await client.query(
      "insert into users (id, name, email) values ($1, $1, $2)",
      [id, `${id}@example.com`],
    );
    await client.query(
      `insert into accounts (id, user_id, account_id, provider_id,
                             access_token, refresh_token, id_token)
       values ($1, $1, $1, 'sso-okta', $2, $3, $4)`,
      [id, ...tokens],
    );
  };

  const tokensOf = async (id: string) =>
    (
      await client.query<{
        access_token: string | null;
        refresh_token: string | null;
        id_token: string | null;
      }>(
        "select access_token, refresh_token, id_token from accounts where id = $1",
        [id],
      )
    ).rows[0];

  beforeEach(async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
  });

  it("seals a plain token and leaves sealed, empty and missing ones alone", async () => {
    const already = `openokr-sealed:v1:${"a".repeat(16)}:AAAA:BBBB`;
    await seedAccount("plain", ["access-1", "refresh-1", "eyJ.id.token"]);
    await seedAccount("mixed", [already, "", null]);
    await seedAccount("password", [null, null, null]);

    const [result] = await runDataChanges(client, {
      scripts: [sealAccountTokens(ROOT)],
    });
    expect(result?.rowsChanged).toBe(1);

    const plain = await tokensOf("plain");
    for (const value of Object.values(plain ?? {})) {
      expect(value).toMatch(SEALED);
    }
    // The plain tokens in full, not a fragment of one: base64 ciphertext
    // spells "eyJ" by chance about once in a few hundred runs, which is how
    // this assertion failed on 6 October 2026 with every token sealed.
    expect(JSON.stringify(plain)).not.toMatch(
      /access-1|refresh-1|eyJ\.id\.token/,
    );
    // A fresh data key per token, so equal tokens never look equal at rest.
    expect(new Set(Object.values(plain ?? {})).size).toBe(3);

    expect(await tokensOf("mixed")).toEqual({
      access_token: already,
      refresh_token: "",
      id_token: null,
    });
    expect(await tokensOf("password")).toEqual({
      access_token: null,
      refresh_token: null,
      id_token: null,
    });
  });

  it("changes nothing on a second run, as after a restore", async () => {
    await seedAccount("twice", ["access-2", null, null]);
    await runDataChanges(client, { scripts: [sealAccountTokens(ROOT)] });
    const first = await tokensOf("twice");

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [sealAccountTokens(ROOT)],
    });
    expect(again?.rowsChanged).toBe(0);
    expect(await tokensOf("twice")).toEqual(first);
  });

  it("works through more rows than one batch holds", async () => {
    await client.query(
      `insert into users (id, name, email)
       select 'u' || n, 'u' || n, 'u' || n || '@example.com'
         from generate_series(1, 450) n`,
    );
    await client.query(
      `insert into accounts (id, user_id, account_id, provider_id, access_token)
       select 'u' || n, 'u' || n, 'u' || n, 'sso-okta', 'token-' || n
         from generate_series(1, 450) n`,
    );

    const [result] = await runDataChanges(client, {
      scripts: [sealAccountTokens(ROOT)],
    });
    expect(result?.rowsChanged).toBe(450);
    expect(result?.batches).toBeGreaterThan(1);

    const { rows } = await client.query<{ n: number }>(
      `select count(*)::int as n from accounts
        where access_token not like 'openokr-sealed:v1:%'`,
    );
    expect(rows[0]?.n).toBe(0);
  });

  it("needs no key on an instance with nothing to seal", async () => {
    await seedAccount("nothing", [null, null, null]);
    const [result] = await runDataChanges(client, {
      scripts: [sealAccountTokens(undefined)],
    });
    expect(result?.rowsChanged).toBe(0);
  });

  it("refuses to finish without a key when a token is in plain text", async () => {
    // A completed ledger row would claim the tokens are sealed when they are
    // not, so this fails loudly and leaves the script to run again.
    await seedAccount("stranded", ["access-3", null, null]);
    const error = await runDataChanges(client, {
      scripts: [sealAccountTokens(undefined)],
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DataChangeError);
    // The runner names the batch; the script's own reason is the cause.
    expect(String((error as Error).cause)).toContain("OPENOKR_ENCRYPTION_KEY");

    expect((await tokensOf("stranded"))?.access_token).toBe("access-3");
    const { rows } = await client.query<{ completed_at: string | null }>(
      "select completed_at from _data_changes where name = '0011_seal_account_tokens'",
    );
    expect(rows[0]?.completed_at).toBeNull();
  });

  it("refuses a key that is not 32 bytes of base64, without repeating it", async () => {
    await seedAccount("bad-key", ["access-4", null, null]);
    const error = await runDataChanges(client, {
      scripts: [sealAccountTokens("not-a-key")],
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DataChangeError);
    const cause = (error as Error).cause as Error;
    expect(cause.message).toContain("32-byte key");
    expect(`${(error as Error).message} ${cause.message}`).not.toContain(
      "not-a-key",
    );
  });
});

describe("0013: carrying the strategic issue floor onto its new threshold", () => {
  it("moves a raised floor, drops the canon one and anything unreadable, and keeps a value already set", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const seed = async (slug: string, overrides: object) => {
      const { rows } = await client.query<{ id: string }>(
        `with w as (
           insert into workspaces (id, name, slug)
           values (gen_random_uuid(), $1, $1) returning id
         )
         insert into rhythm_settings (workspace_id, overrides)
         select w.id, $2::jsonb from w
         returning workspace_id as id`,
        [slug, JSON.stringify(overrides)],
      );
      return rows[0]?.id as string;
    };
    const raised = await seed("raised", {
      "quality.strategicIssueBounds": { low: 5, high: 10 },
      "cadence.graceDays": 4,
    });
    const canon = await seed("canon", {
      "quality.strategicIssueBounds": { low: 3, high: 8 },
    });
    const garbled = await seed("garbled", {
      "quality.strategicIssueBounds": { low: "five" },
    });
    const both = await seed("both", {
      "quality.strategicIssueBounds": { low: 6, high: 10 },
      "quality.strategicIssueMinimum": 4,
    });
    const untouched = await seed("untouched", { "cadence.graceDays": 2 });

    const [result] = await runDataChanges(client, {
      scripts: [carryStrategicIssueMinimum],
    });
    expect(result?.rowsChanged).toBe(4);

    const overridesOf = async (id: string) =>
      (
        await client.query<{ overrides: object }>(
          "select overrides from rhythm_settings where workspace_id = $1",
          [id],
        )
      ).rows[0]?.overrides;
    expect(await overridesOf(raised)).toEqual({
      "quality.strategicIssueMinimum": 5,
      "cadence.graceDays": 4,
    });
    expect(await overridesOf(canon)).toEqual({});
    expect(await overridesOf(garbled)).toEqual({});
    expect(await overridesOf(both)).toEqual({
      "quality.strategicIssueMinimum": 4,
    });
    expect(await overridesOf(untouched)).toEqual({ "cadence.graceDays": 2 });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [carryStrategicIssueMinimum],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0014: carrying the objective length limit onto its new threshold", () => {
  it("moves a changed upper bound, drops the canon one, and keeps a value already set", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const seed = async (slug: string, overrides: object) => {
      const { rows } = await client.query<{ id: string }>(
        `with w as (
           insert into workspaces (id, name, slug)
           values (gen_random_uuid(), $1, $1) returning id
         )
         insert into rhythm_settings (workspace_id, overrides)
         select w.id, $2::jsonb from w
         returning workspace_id as id`,
        [slug, JSON.stringify(overrides)],
      );
      return rows[0]?.id as string;
    };
    const longer = await seed("longer", {
      "quality.objectiveLengthWords": { low: 3, high: 24 },
    });
    const canon = await seed("canon", {
      "quality.objectiveLengthWords": { low: 2, high: 18 },
    });
    const both = await seed("both", {
      "quality.objectiveLengthWords": { low: 4, high: 30 },
      "quality.objectiveLengthLimit": 20,
    });

    const [result] = await runDataChanges(client, {
      scripts: [carryObjectiveLengthLimit],
    });
    expect(result?.rowsChanged).toBe(3);

    const overridesOf = async (id: string) =>
      (
        await client.query<{ overrides: object }>(
          "select overrides from rhythm_settings where workspace_id = $1",
          [id],
        )
      ).rows[0]?.overrides;
    expect(await overridesOf(longer)).toEqual({
      "quality.objectiveLengthLimit": 24,
    });
    expect(await overridesOf(canon)).toEqual({});
    expect(await overridesOf(both)).toEqual({
      "quality.objectiveLengthLimit": 20,
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [carryObjectiveLengthLimit],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0015: carrying a strict Coach onto strict mode", () => {
  it("turns strict mode on where the Coach was strict, clears the column, and leaves the rest", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const seed = async (slug: string, strictness: string, practice: object) => {
      const { rows } = await client.query<{ id: string }>(
        `with w as (
           insert into workspaces (id, name, slug)
           values (gen_random_uuid(), $1, $1) returning id
         )
         insert into rhythm_settings (workspace_id, coach_strictness, practice)
         select w.id, $2, $3::jsonb from w
         returning workspace_id as id`,
        [slug, strictness, JSON.stringify(practice)],
      );
      return rows[0]?.id as string;
    };
    const strict = await seed("strict", "strict", { reviewer: "required" });
    const advisory = await seed("advisory", "advisory", {});
    const warn = await seed("warn", "warn", {});

    const [result] = await runDataChanges(client, {
      scripts: [carryCoachStrictness],
    });
    expect(result?.rowsChanged).toBe(1);

    const rowOf = async (id: string) =>
      (
        await client.query<{ coach_strictness: string; practice: object }>(
          "select coach_strictness, practice from rhythm_settings where workspace_id = $1",
          [id],
        )
      ).rows[0];
    expect(await rowOf(strict)).toEqual({
      coach_strictness: "warn",
      practice: { reviewer: "required", strictMode: "on" },
    });
    expect(await rowOf(advisory)).toEqual({
      coach_strictness: "advisory",
      practice: {},
    });
    expect(await rowOf(warn)).toEqual({
      coach_strictness: "warn",
      practice: {},
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [carryCoachStrictness],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0017: maintain key results from their direction", () => {
  it("makes a key result written with a maintain direction a maintain key result, and leaves the rest", async () => {
    await runMigrations(client, {
      dirs: [beforeShortIdsNotNull()],
    });
    const { rows } = await client.query<{ direction: string; id: string }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Owner', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), m.workspace_id, 'Keep the service up',
                'company', 'workspace', m.id, m.id,
                '{"start": "2026-07-01", "end": "2026-09-30"}'::jsonb
           from m
         returning id, workspace_id
       )
       insert into key_results (id, workspace_id, goal_id, title, direction,
                                indicator_type, baseline_value, target_value,
                                current_value)
       select gen_random_uuid(), g.workspace_id, g.id, d.title, d.direction,
              'lagging', 0, 10, 0
         from g,
              (values ('Uptime', 'maintain'), ('Activation', 'increase'))
                as d(title, direction)
       returning direction, id`,
    );
    // Both arrive as metric, the column's default, before the script runs.
    const kinds = async () =>
      Object.fromEntries(
        (
          await client.query<{ direction: string; kind: string }>(
            "select direction, kind from key_results",
          )
        ).rows.map((row) => [row.direction, row.kind]),
      );
    expect(rows).toHaveLength(2);
    expect(await kinds()).toEqual({ maintain: "metric", increase: "metric" });

    const [result] = await runDataChanges(client, {
      scripts: [keyResultKindFromDirection],
    });
    expect(result?.rowsChanged).toBe(1);
    expect(await kinds()).toEqual({
      maintain: "maintain",
      increase: "metric",
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [keyResultKindFromDirection],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0018: the computed score of key results scored before adjusting existed", () => {
  it("copies a scored key result's score into its computed score, and leaves the unscored", async () => {
    await runMigrations(client, {
      dirs: [beforeShortIdsNotNull()],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Owner', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), m.workspace_id, 'Win mid-market',
                'company', 'workspace', m.id, m.id,
                '{"start": "2026-01-01", "end": "2026-03-31"}'::jsonb
           from m
         returning id, workspace_id
       )
       insert into key_results (id, workspace_id, goal_id, title, direction,
                                indicator_type, baseline_value, target_value,
                                current_value, score)
       select gen_random_uuid(), g.workspace_id, g.id, d.title, 'increase',
              'lagging', 0, 10, 0, d.score
         from g,
              (values ('Scored', 0.7::numeric), ('Unscored', null::numeric))
                as d(title, score)`,
    );
    const computed = async () =>
      Object.fromEntries(
        (
          await client.query<{ title: string; score_computed: string | null }>(
            "select title, score_computed from key_results",
          )
        ).rows.map((row) => [row.title, row.score_computed]),
      );
    expect(await computed()).toEqual({ Scored: null, Unscored: null });

    const [result] = await runDataChanges(client, {
      scripts: [keyResultScoreComputed],
    });
    expect(result?.rowsChanged).toBe(1);
    expect(await computed()).toEqual({ Scored: "0.70", Unscored: null });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [keyResultScoreComputed],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0019: the retired alignment penalties", () => {
  it("removes the penalties and keeps every other override, the healthy threshold included", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const seed = async (slug: string, overrides: object) => {
      const { rows } = await client.query<{ id: string }>(
        `with w as (
           insert into workspaces (id, name, slug)
           values (gen_random_uuid(), $1, $1) returning id
         )
         insert into rhythm_settings (workspace_id, overrides)
         select w.id, $2::jsonb from w
         returning workspace_id as id`,
        [slug, JSON.stringify(overrides)],
      );
      return rows[0]?.id as string;
    };
    const tuned = await seed("tuned", {
      "alignment.penalties": { noAnchor: 20, orphan: 5 },
      "alignment.healthyThreshold": 70,
      "cadence.graceDays": 2,
    });
    const untouched = await seed("untouched", { "cadence.graceDays": 3 });

    const [result] = await runDataChanges(client, {
      scripts: [dropAlignmentPenalties],
    });
    expect(result?.rowsChanged).toBe(1);

    const overridesOf = async (id: string) =>
      (
        await client.query<{ overrides: object }>(
          "select overrides from rhythm_settings where workspace_id = $1",
          [id],
        )
      ).rows[0]?.overrides;
    expect(await overridesOf(tuned)).toEqual({
      "alignment.healthyThreshold": 70,
      "cadence.graceDays": 2,
    });
    expect(await overridesOf(untouched)).toEqual({ "cadence.graceDays": 3 });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [dropAlignmentPenalties],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0020: the target type each KPI's direction implies", () => {
  it("writes at least or at most, and leaves a type already set", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       )
       insert into kpis (id, workspace_id, short_id, title, frequency,
                         direction, target_type)
       select gen_random_uuid(), w.id, d.short_id, d.title, 'monthly',
              d.direction, d.target_type
         from w,
              (values ('K-1', 'Revenue', 'higher_better', null),
                      ('K-2', 'Churn', 'lower_better', null),
                      ('K-3', 'Uptime', 'higher_better', 'range'))
                as d(short_id, title, direction, target_type)`,
    );
    const types = async () =>
      Object.fromEntries(
        (
          await client.query<{ title: string; target_type: string | null }>(
            "select title, target_type from kpis",
          )
        ).rows.map((row) => [row.title, row.target_type]),
      );

    const [result] = await runDataChanges(client, {
      scripts: [kpiTargetTypeFromDirection],
    });
    expect(result?.rowsChanged).toBe(2);
    expect(await types()).toEqual({
      Revenue: "at_least",
      Churn: "at_most",
      Uptime: "range",
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [kpiTargetTypeFromDirection],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0021: a recovering KPI reads its real band", () => {
  it("rewrites recovering to the corridor band, and leaves the rest", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       )
       -- The corridor written out: rows of 0021's era always carried one,
       -- and the column has had no default since migration 0139.
       insert into kpis (id, workspace_id, short_id, title, frequency, state,
                         achievement_pct, green_low, red_low,
                         healthy_pct, watch_pct)
       select gen_random_uuid(), w.id, d.short_id, d.title, 'monthly',
              d.state, d.pct, d.green, d.red, 90, 70
         from w,
              (values ('K-1', 'Collapsed', 'recovering', 20::numeric, null::numeric, null::numeric),
                      ('K-2', 'Back in watch', 'recovering', 75, null, null),
                      ('K-3', 'Unmeasured', 'recovering', null, null, null),
                      ('K-4', 'Thresholds', 'recovering', 50, 99.9, 99.5),
                      ('K-5', 'Untouched', 'healthy', 95, null, null))
                as d(short_id, title, state, pct, green, red)`,
    );
    const states = async () =>
      Object.fromEntries(
        (
          await client.query<{ title: string; state: string }>(
            "select title, state from kpis",
          )
        ).rows.map((row) => [row.title, row.state]),
      );

    const [result] = await runDataChanges(client, {
      scripts: [kpiRecoveringToBand],
    });
    expect(result?.rowsChanged).toBe(3);
    expect(await states()).toEqual({
      Collapsed: "unhealthy",
      "Back in watch": "watch",
      Unmeasured: "no_data",
      Thresholds: "recovering",
      Untouched: "healthy",
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [kpiRecoveringToBand],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0022: a member's KPI is owned by that member", () => {
  it("names the member, and invents nobody for the rest", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Hugo', 'human', 'active' from w
         returning id, workspace_id
       )
       insert into kpis (id, workspace_id, short_id, title, frequency,
                         owner_kind, member_id)
       select gen_random_uuid(), m.workspace_id, d.short_id, d.title,
              'monthly', d.owner_kind,
              case when d.owner_kind = 'member' then m.id end
         from m,
              (values ('K-1', 'Mine', 'member'),
                      ('K-2', 'Everybody''s', 'workspace'))
                as d(short_id, title, owner_kind)`,
    );
    const owners = async () =>
      Object.fromEntries(
        (
          await client.query<{
            title: string;
            owner_member_id: string | null;
            member_id: string | null;
          }>("select title, owner_member_id, member_id from kpis")
        ).rows.map((row) => [
          row.title,
          row.owner_member_id === row.member_id && row.owner_member_id !== null,
        ]),
      );

    const [result] = await runDataChanges(client, {
      scripts: [kpiNamedOwner],
    });
    expect(result?.rowsChanged).toBe(1);
    expect(await owners()).toEqual({ Mine: true, "Everybody's": false });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [kpiNamedOwner],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0023: blockers on the check-in's clock", () => {
  it("retires the hour clock and moves open blockers to their goal's next check-in, never earlier", async () => {
    await runMigrations(client, {
      dirs: [beforeShortIdsNotNull()],
    });
    const { rows } = await client.query<{
      workspace_id: string;
      member_id: string;
      later_goal: string;
      same_day_goal: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), r as (
         insert into rhythm_settings (workspace_id, overrides)
         select w.id, '{"cadence.blockerClockHours": 36,
                        "cadence.blockerLadderHours":
                          {"owner": 30, "coordinator": 36, "sponsor": 72},
                        "cadence.stalenessGraceDays": 2}'::jsonb
           from w
         returning workspace_id
       ), n as (
         insert into nudge_rules (id, workspace_id, rule_key, escalation_ladder)
         select gen_random_uuid(), w.id, 'blocker.escalated',
                '{"owner": 30, "coordinator": 36, "sponsor": 72}'::jsonb
           from w
         returning workspace_id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Owner', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, timeframe, next_check_in_at)
         select gen_random_uuid(), m.workspace_id, d.title, 'team',
                'workspace', m.id,
                '{"start": "2026-07-01", "end": "2026-09-30"}'::jsonb,
                now() + d.ahead
           from m,
                (values ('Next week', interval '6 days'),
                        ('Today', interval '2 hours'))
                  as d(title, ahead)
         returning id, title, workspace_id
       )
       select m.workspace_id, m.id as member_id,
              (select id from g where title = 'Next week') as later_goal,
              (select id from g where title = 'Today') as same_day_goal
         from m`,
    );
    const seeded = rows[0] as {
      workspace_id: string;
      member_id: string;
      later_goal: string;
      same_day_goal: string;
    };
    // Three blockers on the old clock: an open one whose goal checks in next
    // week, a resolved one on the same goal, and an open one whose goal is
    // due before the old deadline anyway.
    await client.query(
      `insert into blockers (id, workspace_id, goal_id, type, owner_id,
                             next_action, opened_at, due_at, resolved_at,
                             source)
       values (gen_random_uuid(), $1, $2, 'resource', $4, 'Moves',
               now() - interval '1 hour', now() + interval '35 hours', null,
               'session'),
              (gen_random_uuid(), $1, $2, 'resource', $4, 'Resolved',
               now() - interval '1 hour', now() + interval '35 hours', now(),
               'session'),
              (gen_random_uuid(), $1, $3, 'resource', $4, 'Stays',
               now() - interval '1 hour', now() + interval '35 hours', null,
               'session')`,
      [
        seeded.workspace_id,
        seeded.later_goal,
        seeded.same_day_goal,
        seeded.member_id,
      ],
    );

    const [result] = await runDataChanges(client, {
      scripts: [blockerClockToCheckIn],
    });
    // One settings row, one ladder, one blocker.
    expect(result?.rowsChanged).toBe(3);

    const overrides = (
      await client.query<{ overrides: object }>(
        "select overrides from rhythm_settings where workspace_id = $1",
        [seeded.workspace_id],
      )
    ).rows[0]?.overrides;
    expect(overrides).toEqual({ "cadence.stalenessGraceDays": 2 });
    const ladder = (
      await client.query<{ escalation_ladder: object | null }>(
        "select escalation_ladder from nudge_rules where workspace_id = $1",
        [seeded.workspace_id],
      )
    ).rows[0]?.escalation_ladder;
    expect(ladder).toBeNull();

    const dues = Object.fromEntries(
      (
        await client.query<{ next_action: string; on_check_in: boolean }>(
          `select b.next_action,
                  b.due_at = g.next_check_in_at as on_check_in
             from blockers b join goals g on g.id = b.goal_id`,
        )
      ).rows.map((row) => [row.next_action, row.on_check_in]),
    );
    expect(dues).toEqual({ Moves: true, Resolved: false, Stays: false });
  });
});

describe("0024: the survey rhythm threshold retired", () => {
  it("removes the five-point threshold and keeps every other override", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    const { rows } = await client.query<{ workspace_id: string }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       )
       insert into rhythm_settings (workspace_id, overrides)
       select w.id, '{"sessions.diagnosticRhythmScore": 3,
                      "sessions.diagnosticCycleScore": 0.65}'::jsonb
         from w
       returning workspace_id`,
    );
    const [result] = await runDataChanges(client, {
      scripts: [retireRhythmScoreThreshold],
    });
    expect(result?.rowsChanged).toBe(1);
    const overrides = (
      await client.query<{ overrides: object }>(
        "select overrides from rhythm_settings where workspace_id = $1",
        [rows[0]?.workspace_id],
      )
    ).rows[0]?.overrides;
    expect(overrides).toEqual({ "sessions.diagnosticCycleScore": 0.65 });
  });
});

describe("0025: the account that claimed the instance verified", () => {
  it("verifies the earliest account and leaves later ones to their link", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    await client.query(
      `insert into users (id, name, email, created_at) values
         ('first', 'Operator', 'ops@example.com', now() - interval '2 days'),
         ('later', 'Member', 'member@example.com', now())`,
    );
    const [result] = await runDataChanges(client, {
      scripts: [verifyFirstAccount],
    });
    expect(result?.rowsChanged).toBe(1);
    const { rows } = await client.query<{ id: string; v: boolean }>(
      "select id, email_verified as v from users order by id",
    );
    expect(rows).toEqual([
      { id: "first", v: true },
      { id: "later", v: false },
    ]);
  });
});

describe("0026: a KPI's corridor follows the workspace", () => {
  it("clears the copies, keeps the KPI's own lines, and rereads the band", async () => {
    await runMigrations(client, {
      dirs: [join(import.meta.dirname, "../migrations")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), r as (
         insert into rhythm_settings (workspace_id, overrides)
         select w.id, '{"kpi.healthyThreshold": 85}'::jsonb from w
       )
       insert into kpis (id, workspace_id, short_id, title, frequency,
                         healthy_pct, watch_pct, achievement_pct, state)
       select gen_random_uuid(), w.id, d.short_id, d.title, 'monthly',
              d.healthy, d.watch, d.pct, d.state
         from w,
              (values ('K-1', 'Copied', 85, 70, 87::numeric, 'healthy'),
                      ('K-2', 'Own healthy', 95, 70, 87, 'watch'),
                      ('K-3', 'Own both', 95, 60, 87, 'watch'),
                      ('K-4', 'Canon copy', 90, 70, 87, 'watch'))
                as d(short_id, title, healthy, watch, pct, state)`,
    );
    const [result] = await runDataChanges(client, {
      scripts: [kpiCorridorFollowsWorkspace],
    });
    expect(result?.rowsChanged).toBe(3);
    const { rows } = await client.query<{
      short_id: string;
      healthy_pct: string | null;
      watch_pct: string | null;
      state: string;
    }>(
      "select short_id, healthy_pct, watch_pct, state from kpis order by short_id",
    );
    expect(rows).toEqual([
      { short_id: "K-1", healthy_pct: null, watch_pct: null, state: "healthy" },
      {
        short_id: "K-2",
        healthy_pct: "95.00",
        watch_pct: null,
        state: "watch",
      },
      {
        short_id: "K-3",
        healthy_pct: "95.00",
        watch_pct: "60.00",
        state: "watch",
      },
      // Copied the canon's 90 before the workspace moved to 85: it follows
      // 85 now, so 87% is healthy.
      { short_id: "K-4", healthy_pct: null, watch_pct: null, state: "healthy" },
    ]);
  });
});

describe("0027 and 0028: the monthly review's prose as documents", () => {
  it("splits plain text the way richTextFromPlainText does", () => {
    // packages/core's rule, held here by example because packages/db cannot
    // import it: blank lines split, each block trimmed, empties dropped, and
    // nothing interpreted.
    expect(
      plainTextDocument("  One *line*\r\n\r\n\n Two \nlines\n\n\n"),
    ).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "One *line*" }] },
        { type: "paragraph", content: [{ type: "text", text: "Two \nlines" }] },
      ],
    });
    expect(plainTextDocument("   \n\n  ").content).toEqual([]);
  });

  it("writes each shifts note and decision as a document, keeps one already written, and runs again as nothing", async () => {
    await runMigrations(client, {
      dirs: [migrationsBefore("0144")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Hugo', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), m.workspace_id, 'Keep customers', 'company',
                'workspace', m.id, m.id,
                '{"start": "2026-07-01", "end": "2026-09-30"}'::jsonb
           from m
         returning id, workspace_id
       ), s as (
         insert into okr_sessions (id, workspace_id, kind, title,
                                   scheduled_for, facilitator_id, shifts,
                                   shifts_document, shifts_document_version)
         select gen_random_uuid(), m.workspace_id, 'monthly', d.title, now(),
                m.id, d.shifts, d.document, d.version
           from m,
                (values ('Noted', 'Two people to support.\n\nThe rest stays.',
                         null::jsonb, null::int),
                        ('Silent', null, null, null),
                        ('Blank', '   ', null, null),
                        ('Edited', 'old words',
                         '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Written in the editor"}]}]}'::jsonb,
                         1))
                  as d(title, shifts, document, version)
         returning id
       )
       insert into decisions (id, workspace_id, goal_id, at, text,
                              author_member_id)
       select gen_random_uuid(), g.workspace_id, g.id, '2026-08-01',
              'Pause the self-serve tier', m.id
         from g, m`,
    );

    const [shifts, decisionsRun] = await runDataChanges(client, {
      scripts: [sessionShiftsDocument, decisionTextDocument],
    });
    expect(shifts?.rowsChanged).toBe(1);
    expect(decisionsRun?.rowsChanged).toBe(1);

    const { rows: sessionRows } = await client.query<{
      title: string;
      shifts_document: unknown;
      shifts_document_version: number | null;
    }>(
      "select title, shifts_document, shifts_document_version from okr_sessions order by title",
    );
    const byTitle = Object.fromEntries(
      sessionRows.map((row) => [row.title, row]),
    );
    expect(byTitle.Noted?.shifts_document).toEqual(
      plainTextDocument("Two people to support.\n\nThe rest stays."),
    );
    expect(byTitle.Noted?.shifts_document_version).toBe(1);
    expect(byTitle.Silent?.shifts_document).toBeNull();
    expect(byTitle.Blank?.shifts_document).toBeNull();
    // Already written in the editor: left alone, not rewritten from the
    // plain column.
    expect(JSON.stringify(byTitle.Edited?.shifts_document)).toContain(
      "Written in the editor",
    );

    const { rows: decisionRows } = await client.query<{
      text_document: unknown;
      text_document_version: number | null;
    }>("select text_document, text_document_version from decisions");
    expect(decisionRows[0]?.text_document).toEqual(
      plainTextDocument("Pause the self-serve tier"),
    );
    expect(decisionRows[0]?.text_document_version).toBe(1);

    await client.query("delete from _data_changes");
    const again = await runDataChanges(client, {
      scripts: [sessionShiftsDocument, decisionTextDocument],
    });
    expect(again.map((outcome) => outcome.rowsChanged)).toEqual([0, 0]);
  });
});

describe("0029 and 0030: the quarterly review's prose as documents", () => {
  it("writes each answer as a document, turns each text stage note into one, and runs again as nothing", async () => {
    await runMigrations(client, {
      dirs: [migrationsBefore("0144")],
    });
    const written = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Already rich" }],
        },
      ],
    };
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Hugo', 'human', 'active' from w
         returning id, workspace_id
       ), s as (
         insert into okr_sessions (id, workspace_id, kind, title,
                                   scheduled_for, facilitator_id, notes)
         select gen_random_uuid(), m.workspace_id, 'quarterly', 'Q3 review',
                now(), m.id,
                jsonb_build_object(
                  'open', 'Pulse was low.\n\nName it first.',
                  'score', '   ',
                  'retro', $1::jsonb)
           from m
         returning id, workspace_id
       )
       insert into management_answers (id, workspace_id, session_id,
                                       question_key, body, answered_by_id)
       select gen_random_uuid(), s.workspace_id, s.id, 1,
              'Mostly. Two were leftovers.', m.id
         from s, m`,
      [JSON.stringify(written)],
    );

    const [answers, notes] = await runDataChanges(client, {
      scripts: [managementAnswerDocument, stageNoteDocuments],
    });
    expect(answers?.rowsChanged).toBe(1);
    expect(notes?.rowsChanged).toBe(1);

    const { rows: answerRows } = await client.query<{
      body_document: unknown;
      body_document_version: number | null;
    }>("select body_document, body_document_version from management_answers");
    expect(answerRows[0]?.body_document).toEqual(
      plainTextDocument("Mostly. Two were leftovers."),
    );
    expect(answerRows[0]?.body_document_version).toBe(1);

    const { rows: sessionRows } = await client.query<{
      notes: Record<string, unknown>;
    }>("select notes from okr_sessions");
    expect(sessionRows[0]?.notes).toEqual({
      open: plainTextDocument("Pulse was low.\n\nName it first."),
      // Whitespace alone was a note nobody wrote, and its key goes.
      retro: written,
    });

    await client.query("delete from _data_changes");
    const again = await runDataChanges(client, {
      scripts: [managementAnswerDocument, stageNoteDocuments],
    });
    expect(again.map((outcome) => outcome.rowsChanged)).toEqual([0, 0]);
  });
});

describe("0031: the weekly coordinator note as a document", () => {
  it("writes each note as a document, leaves a digest with none, and runs again as nothing", async () => {
    await runMigrations(client, {
      dirs: [migrationsBefore("0144")],
    });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       )
       insert into digests (id, workspace_id, scope, period, period_start, note)
       select gen_random_uuid(), w.id, 'space', 'weekly', d.week, d.note
         from w,
              (values ('2026-08-24'::date, 'Hiring is the constraint.\n\nNot the roadmap.'),
                      ('2026-08-31'::date, null)) as d(week, note)`,
    );

    const [outcome] = await runDataChanges(client, {
      scripts: [digestNoteDocument],
    });
    expect(outcome?.rowsChanged).toBe(1);

    const { rows } = await client.query<{
      note_document: unknown;
      note_document_version: number | null;
    }>(
      "select note_document, note_document_version from digests order by period_start",
    );
    expect(rows[0]?.note_document).toEqual(
      plainTextDocument("Hiring is the constraint.\n\nNot the roadmap."),
    );
    expect(rows[0]?.note_document_version).toBe(1);
    expect(rows[1]).toEqual({
      note_document: null,
      note_document_version: null,
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [digestNoteDocument],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0032: the revalidation notes as documents", () => {
  it("fills each note still missing a document, never one already written, and runs again as nothing", async () => {
    await runMigrations(client, {
      dirs: [migrationsBefore("0144")],
    });
    const written = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Already rich" }],
        },
      ],
    };
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), c as (
         insert into cycles (id, workspace_id, name, mode, starts_on, ends_on)
         select gen_random_uuid(), w.id, n.name, 'quarterly', n.starts, n.ends
           from w,
                (values ('Q1', '2026-01-01'::date, '2026-03-31'::date),
                        ('Q2', '2026-04-01'::date, '2026-06-30'::date)) as n(name, starts, ends)
         returning id, workspace_id, name
       )
       insert into cycle_revalidations
         (cycle_id, workspace_id, holds, changed, change_note, focus_note,
          focus_note_document, focus_note_document_version)
       select c.id, c.workspace_id, c.name = 'Q2', c.name = 'Q1',
              case when c.name = 'Q1' then 'Dropped the ASEAN thrust.\n\nMobile first.' end,
              case when c.name = 'Q1' then 'Mobile activation' else 'Old text' end,
              case when c.name = 'Q2' then $1::jsonb end,
              case when c.name = 'Q2' then 1 end
         from c`,
      [JSON.stringify(written)],
    );

    const [outcome] = await runDataChanges(client, {
      scripts: [revalidationNoteDocuments],
    });
    // Q1 gains both. Q2 has its focus document already and no change note.
    expect(outcome?.rowsChanged).toBe(1);

    const { rows } = await client.query<{
      name: string;
      change_note_document: unknown;
      change_note_document_version: number | null;
      focus_note_document: unknown;
      focus_note_document_version: number | null;
    }>(
      `select c.name, r.change_note_document, r.change_note_document_version,
              r.focus_note_document, r.focus_note_document_version
         from cycle_revalidations r join cycles c on c.id = r.cycle_id
        order by c.name`,
    );
    expect(rows[0]).toEqual({
      name: "Q1",
      change_note_document: plainTextDocument(
        "Dropped the ASEAN thrust.\n\nMobile first.",
      ),
      change_note_document_version: 1,
      focus_note_document: plainTextDocument("Mobile activation"),
      focus_note_document_version: 1,
    });
    expect(rows[1]).toEqual({
      name: "Q2",
      change_note_document: null,
      change_note_document_version: null,
      focus_note_document: written,
      focus_note_document_version: 1,
    });

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [revalidationNoteDocuments],
    });
    expect(again?.rowsChanged).toBe(0);
  });
});

describe("0144: the plain prose columns go, but only once every row has its document", () => {
  it("refuses while prose waits for its document, naming each column, and drops nothing", async () => {
    // Guided-inputs change 13b. An instance that jumped from 0.2 straight to
    // this release never ran 0.3's data changes.
    await runMigrations(client, { dirs: [migrationsBefore("0144")] });
    await client.query(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme', 'acme') returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Hugo', 'human', 'active' from w
         returning id, workspace_id
       )
       insert into okr_sessions (id, workspace_id, kind, title, scheduled_for,
                                 facilitator_id, shifts, notes)
       select gen_random_uuid(), m.workspace_id, 'quarterly', 'Q3 review', now(),
              m.id, 'Two people move onto activation.',
              jsonb_build_object('open', 'Pulse was low.')
         from m`,
    );

    await expect(runMigrations(client, { dirs: [MIGRATIONS] })).rejects.toThrow(
      /okr_sessions\.shifts \(1\) okr_sessions\.notes \(1\)[\s\S]*pnpm db:change/,
    );
    const kept = await client.query(
      `select 1 from information_schema.columns
        where table_name = 'okr_sessions' and column_name = 'shifts'`,
    );
    expect(kept.rows).toHaveLength(1);

    // Once the data changes have run, the drop goes through.
    await runDataChanges(client, {
      scripts: [sessionShiftsDocument, stageNoteDocuments],
    });
    await runMigrations(client, { dirs: [MIGRATIONS] });
    const gone = await client.query(
      `select column_name from information_schema.columns
        where (table_name, column_name) in
              (('okr_sessions', 'shifts'), ('decisions', 'text'),
               ('management_answers', 'body'), ('digests', 'note'),
               ('cycle_revalidations', 'change_note'),
               ('cycle_revalidations', 'focus_note'))`,
    );
    expect(gone.rows).toEqual([]);
    const { rows } = await client.query<{ shifts_document: unknown }>(
      "select shifts_document from okr_sessions",
    );
    expect(rows[0]?.shifts_document).toEqual(
      plainTextDocument("Two people move onto activation."),
    );
  });

  it("sees every workspace's rows when it runs as the table owner, under the tenant floor", async () => {
    // FORCE ROW LEVEL SECURITY binds the owner too, and a deployment's admin
    // role may be the owner rather than a superuser. A guard counting under
    // the floor would see nothing and drop the prose; it lifts FORCE for its
    // own transaction instead. The other tests here connect as a superuser,
    // which sees every row anyway, so this one is what proves the lift.
    const wb = await workerDb();
    const ownerDb = `${scratchDb}_owner`;
    await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    await wb.admin.query(
      `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
        `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
    );
    const owner = new pg.Client(
      connectionOptions(ownerDb, testDbEnv.ownerRole),
    );
    await owner.connect();
    try {
      await runMigrations(owner, { dirs: [migrationsBefore("0144")] });
      // Written as the application writes, inside its workspace.
      const workspaceId = "6f1d3c2a-9b4e-4c1d-8a7f-2e5b6c7d8e9f";
      await owner.query("select set_config('app.workspace_id', $1, false)", [
        workspaceId,
      ]);
      await owner.query(
        `with w as (
           insert into workspaces (id, name, slug)
           values ($1, 'Acme', 'acme') returning id
         ), m as (
           insert into workspace_members (id, workspace_id, name, kind, status)
           select gen_random_uuid(), w.id, 'Hugo', 'human', 'active' from w
           returning id, workspace_id
         )
         insert into okr_sessions (id, workspace_id, kind, title, scheduled_for,
                                   facilitator_id, shifts)
         select gen_random_uuid(), m.workspace_id, 'monthly', 'August', now(),
                m.id, 'Two people move onto activation.'
           from m`,
        [workspaceId],
      );
      // As a migration connects: no workspace of its own.
      await owner.query("select set_config('app.workspace_id', '', false)");

      await expect(
        runMigrations(owner, { dirs: [MIGRATIONS] }),
      ).rejects.toThrow(/okr_sessions\.shifts \(1\)/);
      // And the floor is back as it was.
      const { rows } = await owner.query<{ forced: boolean }>(
        "select relforcerowsecurity as forced from pg_class where relname = 'okr_sessions'",
      );
      expect(rows[0]?.forced).toBe(true);
    } finally {
      await owner.end();
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    }
  });

  it("on a fresh instance, counts the retired backfills done and runs the rest", async () => {
    await runMigrations(client, { dirs: [MIGRATIONS] });

    const outcomes = await runDataChanges(client, {
      scripts: [
        sessionShiftsDocument,
        decisionTextDocument,
        managementAnswerDocument,
        stageNoteDocuments,
        digestNoteDocument,
        revalidationNoteDocuments,
      ],
    });
    expect(outcomes.map((outcome) => outcome.rowsChanged)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
    // The six, 0034, which migration 0165 ran on its way (plan 0.8.0 C1),
    // and 0038, which migration 0175 ran on its way (plan 0.11.0 K9).
    const { rows } = await client.query<{ name: string }>(
      "select name from _data_changes where completed_at is not null order by name",
    );
    expect(rows.map((row) => row.name)).toEqual([
      "0027_session_shifts_document",
      "0028_decision_text_document",
      "0029_management_answer_document",
      "0030_stage_note_documents",
      "0031_digest_note_document",
      "0032_revalidation_note_documents",
      "0034_short_ids",
      "0038_kpi_contexts_sweep",
    ]);
  });
});

describe("0033: attachment rows for the files already in comment and document text", () => {
  /** A document holding each blob as a ready attachment, in order. */
  const withFiles = (...blobIds: string[]) =>
    JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See" },
            ...blobIds.map((blobId) => ({
              type: "attachment",
              attrs: {
                filename: "picture.png",
                contentType: "image/png",
                status: "ready",
                blobId,
              },
            })),
            // Never a row: nothing to point at.
            {
              type: "attachment",
              attrs: {
                filename: "half.png",
                contentType: "image/png",
                status: "uploading",
              },
            },
          ],
        },
      ],
    });

  const ids = {
    acme: "6f1d3c2a-9b4e-4c1d-8a7f-2e5b6c7d8e01",
    other: "6f1d3c2a-9b4e-4c1d-8a7f-2e5b6c7d8e02",
    ana: "6f1d3c2a-9b4e-4c1d-8a7f-000000000001",
    carl: "6f1d3c2a-9b4e-4c1d-8a7f-000000000002",
    runner: "6f1d3c2a-9b4e-4c1d-8a7f-000000000003",
    placeholder: "6f1d3c2a-9b4e-4c1d-8a7f-000000000004",
    zed: "6f1d3c2a-9b4e-4c1d-8a7f-000000000005",
    anaPic: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b1",
    anaScan: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b2",
    carlPic: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b3",
    runnerPic: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b4",
    anaPending: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b5",
    anaGone: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b6",
    zedPic: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b7",
    anaPanel: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b8",
    anaOld: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000b9",
    ownComment: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000c1",
    carlsInAnas: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000c2",
    imported: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000c3",
    unusable: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000c4",
    document: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000d1",
    goal: "6f1d3c2a-9b4e-4c1d-8a7f-0000000000e1",
  };

  /** Two workspaces, each written inside its own tenant setting. */
  async function seed(db: DataChangeClient): Promise<void> {
    const inside = (workspaceId: string) =>
      db.query("select set_config('app.workspace_id', $1, false)", [
        workspaceId,
      ]);

    for (const [workspace, slug] of [
      [ids.acme, "acme"],
      [ids.other, "other"],
    ] as const) {
      await inside(workspace);
      await db.query(
        "insert into workspaces (id, name, slug) values ($1, $2, $2)",
        [workspace, slug],
      );
    }

    await inside(ids.other);
    await db.query(
      `insert into workspace_members (id, workspace_id, name, kind, status)
       values ($1, $2, 'Zed', 'human', 'active')`,
      [ids.zed, ids.other],
    );
    await db.query(
      `insert into blobs (id, workspace_id, filename, content_type, storage_key,
                          author_member_id, status)
       values ($1, $2, 'zed.png', 'image/png', 'k/zed', $3, 'ok')`,
      [ids.zedPic, ids.other, ids.zed],
    );

    await inside(ids.acme);
    await db.query(
      `insert into workspace_members (id, workspace_id, name, kind, status)
       values ($2, $1, 'Ana', 'human', 'active'),
              ($3, $1, 'Carl', 'human', 'active'),
              ($4, $1, 'Runner', 'human', 'active'),
              ($5, $1, 'Imported author', 'placeholder', 'active')`,
      [ids.acme, ids.ana, ids.carl, ids.runner, ids.placeholder],
    );
    await db.query(
      `insert into blobs (id, workspace_id, filename, content_type, storage_key,
                          author_member_id, status, deleted_at)
       values ($2, $1, 'ana.png', 'image/png', 'k/1', $10, 'ok', null),
              ($3, $1, 'scan.png', 'image/png', 'k/2', $10, 'scanning', null),
              ($4, $1, 'carl.png', 'image/png', 'k/3', $11, 'ok', null),
              ($5, $1, 'inline.png', 'image/png', 'k/4', $12, 'ok', null),
              ($6, $1, 'half.png', 'image/png', 'k/5', $10, 'pending', null),
              ($7, $1, 'gone.png', 'image/png', 'k/6', $10, 'ok', now()),
              ($8, $1, 'panel.png', 'image/png', 'k/7', $10, 'ok', null),
              ($9, $1, 'old.png', 'image/png', 'k/8', $10, 'ok', null)`,
      [
        ids.acme,
        ids.anaPic,
        ids.anaScan,
        ids.carlPic,
        ids.runnerPic,
        ids.anaPending,
        ids.anaGone,
        ids.anaPanel,
        ids.anaOld,
        ids.ana,
        ids.carl,
        ids.runner,
      ],
    );
    await db.query(
      `insert into comments (id, workspace_id, subject_type, subject_id,
                             author_member_id, body, legacy_type, legacy_id)
       values ($2, $1, 'goal', $7, $8, $3, null, null),
              ($4, $1, 'goal', $7, $8, $5, null, null),
              ($6, $1, 'goal', $7, $9, $10, 'flowyteam', 'task_comments:4'),
              ($11, $1, 'goal', $7, $8, $12, null, null)`,
      [
        ids.acme,
        ids.ownComment,
        withFiles(ids.anaPic, ids.anaScan),
        ids.carlsInAnas,
        withFiles(ids.carlPic),
        ids.imported,
        ids.goal,
        ids.ana,
        ids.placeholder,
        withFiles(ids.runnerPic),
        ids.unusable,
        withFiles(ids.anaPending, ids.anaGone, ids.zedPic),
      ],
    );
    await db.query(
      `insert into documents (id, workspace_id, subject_type, subject_id, title,
                              body, body_version, state, published_at,
                              author_member_id)
       values ($1, $2, 'goal', $3, 'Plan', $4, 1, 'published', now(), $5)`,
      [
        ids.document,
        ids.acme,
        ids.goal,
        withFiles(ids.anaPanel, ids.anaPic),
        ids.ana,
      ],
    );
    await db.query(
      `insert into document_versions (id, workspace_id, document_id, version,
                                      title, body, body_version, author_member_id)
       values (gen_random_uuid(), $1, $2, 1, 'Plan', $3, 1, $4)`,
      [ids.acme, ids.document, withFiles(ids.anaOld), ids.ana],
    );
    // A file already attached through the panel, and named in the text too.
    await db.query(
      `insert into attachments (id, workspace_id, subject_type, subject_id,
                                blob_id, position)
       values (gen_random_uuid(), $1, 'document', $2, $3, 1)`,
      [ids.acme, ids.document, ids.anaPanel],
    );
    // As a migration connects: no workspace of its own.
    await db.query("select set_config('app.workspace_id', '', false)");
  }

  const rowsIn = async (db: DataChangeClient, workspaceId: string) => {
    await db.query("select set_config('app.workspace_id', $1, false)", [
      workspaceId,
    ]);
    const { rows } = await db.query<{
      subject_type: string;
      subject_id: string;
      blob_id: string;
      position: number;
      origin: string;
    }>(
      // By workspace as well as under its setting: a superuser connection
      // sees past the floor.
      `select subject_type, subject_id, blob_id, position, origin
         from attachments
        where workspace_id = $1 and deleted_at is null
        order by subject_type, subject_id, position`,
      [workspaceId],
    );
    await db.query("select set_config('app.workspace_id', '', false)");
    return rows;
  };

  const row = (
    subjectType: string,
    subjectId: string,
    blobId: string,
    position: number,
    origin = "text",
  ) => ({
    subject_type: subjectType,
    subject_id: subjectId,
    blob_id: blobId,
    position,
    origin,
  });

  it("writes a text row for each file its writer or an import put there, skips and counts the rest, and runs again as nothing", async () => {
    await runMigrations(client, { dirs: [beforeShortIdsNotNull()] });
    await seed(client);

    const [outcome] = await runDataChanges(client, {
      scripts: [attachmentRowsFromText],
    });
    // Ana's two in her comment, the imported image, the document's file in
    // its body, and the one only its published version still shows.
    expect(outcome?.rowsChanged).toBe(5);
    // Carl's file in Ana's comment, and a pending, a deleted and another
    // workspace's file. The panel row needed nothing, which is not a skip.
    expect(outcome?.rowsSkipped).toBe(4);

    expect(await rowsIn(client, ids.acme)).toEqual([
      row("comment", ids.ownComment, ids.anaPic, 1),
      row("comment", ids.ownComment, ids.anaScan, 2),
      row("comment", ids.imported, ids.runnerPic, 1),
      row("document", ids.document, ids.anaPanel, 1, "panel"),
      row("document", ids.document, ids.anaPic, 2),
      row("document", ids.document, ids.anaOld, 3),
    ]);
    expect(await rowsIn(client, ids.other)).toEqual([]);

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [attachmentRowsFromText],
    });
    expect(again?.rowsChanged).toBe(0);
    expect(await rowsIn(client, ids.acme)).toHaveLength(6);
  });

  it("sees every workspace when it runs as the table owner, under the tenant floor", async () => {
    // FORCE ROW LEVEL SECURITY binds the owner too, and a deployment's admin
    // role may be the owner rather than a superuser. The script opens each
    // workspace through its own tenant setting rather than lifting the floor.
    const wb = await workerDb();
    const ownerDb = `${scratchDb}_owner`;
    await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    await wb.admin.query(
      `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
        `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
    );
    const owner = new pg.Client(
      connectionOptions(ownerDb, testDbEnv.ownerRole),
    );
    await owner.connect();
    try {
      await runMigrations(owner, { dirs: [beforeShortIdsNotNull()] });
      await seed(owner);

      const [outcome] = await runDataChanges(owner, {
        scripts: [attachmentRowsFromText],
      });
      expect(outcome?.rowsChanged).toBe(5);
      expect(outcome?.rowsSkipped).toBe(4);
      expect(await rowsIn(owner, ids.acme)).toHaveLength(6);
    } finally {
      await owner.end();
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    }
  });
});

describe("0034: a short identifier on every addressable row that has none", () => {
  const SHORT_ID = /^[1-9a-km-zA-HJ-NP-Z]{10}$/;
  const TABLES = [
    "cycles",
    "goals",
    "key_results",
    "initiatives",
    "tasks",
    "documents",
    "okr_sessions",
  ] as const;

  /**
   * One of each in a workspace, written as a 0.6 replica writes them: with
   * no short id, because that release does not know the column. `extraTasks`
   * more tasks, for a workspace bigger than one batch.
   */
  async function seedWorkspace(
    db: DataChangeClient,
    slug: string,
    extraTasks = 0,
  ): Promise<string> {
    const { rows } = await db.query<{ id: string }>(
      "select gen_random_uuid() as id",
    );
    const workspaceId = rows[0]?.id as string;
    await db.query("select set_config('app.workspace_id', $1, false)", [
      workspaceId,
    ]);
    await db.query(
      `with w as (
         insert into workspaces (id, name, slug) values ($1, $2, $2)
         returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Ana', 'human', 'active' from w
         returning id, workspace_id
       ), s as (
         insert into spaces (id, workspace_id, name)
         select gen_random_uuid(), m.workspace_id, 'Product' from m
         returning id, workspace_id
       ), c as (
         insert into cycles (id, workspace_id, name, mode, starts_on, ends_on)
         select gen_random_uuid(), w.id, 'Q1', 'quarterly', '2026-01-01',
                '2026-03-31'
           from w
         returning id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe)
         select gen_random_uuid(), m.workspace_id, 'Keep customers',
                'company', 'workspace', m.id, m.id,
                '{"start": "2026-01-01", "end": "2026-03-31"}'::jsonb
           from m
         returning id, workspace_id
       ), k as (
         insert into key_results (id, workspace_id, goal_id, title, direction,
                                  indicator_type, baseline_value,
                                  target_value, current_value)
         select gen_random_uuid(), g.workspace_id, g.id, 'Retention',
                'increase', 'lagging', 0, 10, 0
           from g
         returning id
       ), i as (
         insert into initiatives (id, workspace_id, space_id, title, owner_id)
         select gen_random_uuid(), s.workspace_id, s.id, 'Onboarding', m.id
           from s, m
         returning id
       ), t as (
         insert into tasks (id, workspace_id, space_id, title)
         select gen_random_uuid(), s.workspace_id, s.id, 'Task ' || n
           from s, generate_series(0, $3::int) as n
         returning id
       ), d as (
         insert into documents (id, workspace_id, subject_type, subject_id,
                                title, author_member_id)
         select gen_random_uuid(), g.workspace_id, 'goal', g.id, 'Plan', m.id
           from g, m
         returning id
       )
       insert into okr_sessions (id, workspace_id, kind, title, scheduled_for,
                                 facilitator_id)
       select gen_random_uuid(), m.workspace_id, 'weekly', 'Monday', now(), m.id
         from m`,
      [workspaceId, slug, extraTasks],
    );
    // As a migration connects: no workspace of its own.
    await db.query("select set_config('app.workspace_id', '', false)");
    return workspaceId;
  }

  /** Every short id in a workspace, by table. */
  async function shortIdsIn(
    db: DataChangeClient,
    workspaceId: string,
  ): Promise<Record<string, (string | null)[]>> {
    await db.query("select set_config('app.workspace_id', $1, false)", [
      workspaceId,
    ]);
    const found: Record<string, (string | null)[]> = {};
    for (const table of TABLES) {
      const { rows } = await db.query<{ short_id: string | null }>(
        // By workspace as well as under its setting: a superuser connection
        // sees past the floor.
        `select short_id from ${table} where workspace_id = $1 order by id`,
        [workspaceId],
      );
      found[table] = rows.map((row) => row.short_id);
    }
    await db.query("select set_config('app.workspace_id', '', false)");
    return found;
  }

  it("fills every row of the seven tables in every workspace, keeps one already there, and runs again as nothing", async () => {
    await runMigrations(client, { dirs: [beforeShortIdsNotNull()] });
    const acme = await seedWorkspace(client, "acme");
    const other = await seedWorkspace(client, "other");
    // A row a 0.7 write already gave one keeps it.
    await client.query(
      "update goals set short_id = 'KeepMe2345' where workspace_id = $1",
      [acme],
    );

    const [outcome] = await runDataChanges(client, { scripts: [shortIds] });
    // Seven rows in each workspace, one task each, less the goal kept.
    expect(outcome?.rowsChanged).toBe(13);

    for (const workspaceId of [acme, other]) {
      const all = Object.values(await shortIdsIn(client, workspaceId)).flat();
      expect(all).toHaveLength(7);
      for (const shortId of all) {
        expect(shortId).toMatch(SHORT_ID);
      }
      expect(new Set(all).size).toBe(7);
    }
    expect((await shortIdsIn(client, acme)).goals).toEqual(["KeepMe2345"]);

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, { scripts: [shortIds] });
    expect(again?.rowsChanged).toBe(0);
  });

  it("works through a workspace bigger than one batch, and fills on its next run a row a 0.6 replica writes meanwhile", async () => {
    await runMigrations(client, { dirs: [beforeShortIdsNotNull()] });
    // A thousand and one tasks beside the six other rows: two batches here.
    const big = await seedWorkspace(client, "big", 1_000);

    const [outcome] = await runDataChanges(client, { scripts: [shortIds] });
    expect(outcome?.rowsChanged).toBe(1_007);
    expect(outcome?.batches).toBeGreaterThan(1);
    const tasks = (await shortIdsIn(client, big)).tasks ?? [];
    expect(tasks.every((shortId) => shortId !== null)).toBe(true);
    expect(new Set(tasks).size).toBe(tasks.length);

    // The rolling upgrade: a replica still on 0.6 inserts a goal with no
    // short id after the migration, and the insert succeeds.
    await client.query("select set_config('app.workspace_id', $1, false)", [
      big,
    ]);
    await client.query(
      `insert into goals (id, workspace_id, title, level, owner_kind,
                          champion_id, timeframe)
       select gen_random_uuid(), $1, 'Written by 0.6', 'team', 'workspace',
              m.id, '{"start": "2026-01-01", "end": "2026-03-31"}'::jsonb
         from workspace_members m where m.workspace_id = $1`,
      [big],
    );
    await client.query("select set_config('app.workspace_id', '', false)");
    expect((await shortIdsIn(client, big)).goals).toContain(null);

    await client.query("delete from _data_changes");
    const [next] = await runDataChanges(client, { scripts: [shortIds] });
    expect(next?.rowsChanged).toBe(1);
    expect((await shortIdsIn(client, big)).goals).not.toContain(null);
  });

  it("sees every workspace when it runs as the table owner, under the tenant floor", async () => {
    // FORCE ROW LEVEL SECURITY binds the owner too, and a deployment's admin
    // role may be the owner rather than a superuser. The script opens each
    // workspace through its own tenant setting rather than lifting the floor.
    const wb = await workerDb();
    const ownerDb = `${scratchDb}_owner`;
    await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    await wb.admin.query(
      `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
        `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
    );
    const owner = new pg.Client(
      connectionOptions(ownerDb, testDbEnv.ownerRole),
    );
    await owner.connect();
    try {
      await runMigrations(owner, { dirs: [beforeShortIdsNotNull()] });
      const acme = await seedWorkspace(owner, "acme");
      const other = await seedWorkspace(owner, "other");

      const [outcome] = await runDataChanges(owner, { scripts: [shortIds] });
      expect(outcome?.rowsChanged).toBe(14);
      for (const workspaceId of [acme, other]) {
        const all = Object.values(await shortIdsIn(owner, workspaceId)).flat();
        expect(all.every((shortId) => shortId !== null)).toBe(true);
      }
    } finally {
      await owner.end();
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    }
  });

  /**
   * 0.8.0's half (plan 0.8.0 C1, docs/design/short-ids.md, "The 0.8.0 step",
   * option A). Migration 0165 declares that it needs 0034, so an instance
   * that never ran the data changes is not stranded: the migrator runs 0034
   * first, in its own batches, then applies the not-null.
   */
  describe("0165: not null, after the migrator has run 0034", () => {
    /** The tables whose `short_id` still takes a null. */
    async function nullable(db: DataChangeClient): Promise<string[]> {
      const { rows } = await db.query<{ table_name: string }>(
        `select table_name from information_schema.columns
          where column_name = 'short_id' and is_nullable = 'YES'
            and table_name = any($1)
          order by table_name`,
        [[...TABLES]],
      );
      return rows.map((row) => row.table_name);
    }

    /** A scratch database the owner role owns, as a deployment's migrator. */
    async function asOwner(
      run: (owner: pg.Client) => Promise<void>,
    ): Promise<void> {
      const wb = await workerDb();
      const ownerDb = `${scratchDb}_owner`;
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
      await wb.admin.query(
        `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
          `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
      );
      const owner = new pg.Client(
        connectionOptions(ownerDb, testDbEnv.ownerRole),
      );
      await owner.connect();
      try {
        await run(owner);
      } finally {
        await owner.end();
        await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
      }
    }

    it("runs 0034 on an instance that skipped it, then makes all seven not null", async () => {
      await runMigrations(client, { dirs: [beforeShortIdsNotNull()] });
      const acme = await seedWorkspace(client, "acme");
      const other = await seedWorkspace(client, "other");
      expect(await nullable(client)).toHaveLength(7);

      const lines: string[] = [];
      const applied = await runMigrations(client, {
        dirs: [MIGRATIONS],
        log: (line) => lines.push(line),
      });

      expect(applied).toContain("0165_short_ids_not_null.sql");
      expect(await nullable(client)).toEqual([]);
      for (const workspaceId of [acme, other]) {
        const all = Object.values(await shortIdsIn(client, workspaceId)).flat();
        expect(all).toHaveLength(7);
        for (const shortId of all) {
          expect(shortId).toMatch(SHORT_ID);
        }
      }
      const { rows } = await client.query(
        "select completed_at from _data_changes where name = '0034_short_ids'",
      );
      expect(rows[0]?.completed_at).not.toBeNull();
      expect(lines.join("\n")).toMatch(
        /0165_short_ids_not_null\.sql needs data change 0034_short_ids/,
      );
    }, 60_000);

    it("does the same as the table owner, under the tenant floor", async () => {
      await asOwner(async (owner) => {
        await runMigrations(owner, { dirs: [beforeShortIdsNotNull()] });
        const acme = await seedWorkspace(owner, "acme");
        const other = await seedWorkspace(owner, "other");

        await runMigrations(owner, { dirs: [MIGRATIONS] });

        expect(await nullable(owner)).toEqual([]);
        for (const workspaceId of [acme, other]) {
          const all = Object.values(
            await shortIdsIn(owner, workspaceId),
          ).flat();
          expect(all.every((shortId) => shortId !== null)).toBe(true);
        }
      });
    }, 60_000);

    it("refuses, naming each table and its count, when 0034 is recorded complete and rows are still empty", async () => {
      // The backstop, which should never fire: 0034 finished while the
      // instance was empty, and rows with none arrived afterwards. Run as the
      // owner, because a count under the tenant floor would see nothing.
      await asOwner(async (owner) => {
        await runMigrations(owner, { dirs: [beforeShortIdsNotNull()] });
        await runDataChanges(owner, { scripts: [shortIds] });
        await seedWorkspace(owner, "acme");
        await seedWorkspace(owner, "other");

        const refused = await runMigrations(owner, { dirs: [MIGRATIONS] }).then(
          () => null,
          (error: unknown) => error as Error,
        );
        expect(refused?.message).toMatch(/0165_short_ids_not_null\.sql failed/);
        for (const table of TABLES) {
          expect(refused?.message).toContain(`${table} (2)`);
        }
        expect(refused?.message).toContain(
          "delete from _data_changes where name = '0034_short_ids'",
        );
        expect(await nullable(owner)).toHaveLength(7);

        // What the message says to do, and the start that follows.
        await owner.query(
          "delete from _data_changes where name = '0034_short_ids'",
        );
        const applied = await runMigrations(owner, { dirs: [MIGRATIONS] });
        expect(applied).toContain("0165_short_ids_not_null.sql");
        expect(await nullable(owner)).toEqual([]);
      });
    }, 60_000);
  });
});

describe("0035: queues the check-ins, key results, blockers and objectives neither index holds", () => {
  /**
   * One workspace with an objective both indexes already hold, and beside it
   * what no write ever queued until 0.8.1: a key result, a published check-in
   * and a blocker. A draft check-in, a deleted key result and a resolved
   * blocker's text are there too, to prove what is left alone.
   */
  /** A fresh short id, in the alphabet the column accepts: no 0, l, I or O. */
  const SHORT_ID = "translate(left(md5(random()::text), 10), '0', '1')";

  async function seedWorkspace(db: DataChangeClient, slug: string) {
    const { rows } = await db.query<{ id: string }>(
      "select gen_random_uuid() as id",
    );
    const workspaceId = rows[0]?.id as string;
    await db.query("select set_config('app.workspace_id', $1, false)", [
      workspaceId,
    ]);
    const ids = await db.query<{
      goal_id: string;
      key_result_id: string;
      deleted_key_result_id: string;
      published_id: string;
      draft_id: string;
      blocker_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug) values ($1, $2, $2)
         returning id
       ), m as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Ana', 'human', 'active' from w
         returning id, workspace_id
       ), g as (
         insert into goals (id, workspace_id, title, level, owner_kind,
                            champion_id, reviewer_id, timeframe, short_id)
         select gen_random_uuid(), m.workspace_id, 'Keep customers',
                'company', 'workspace', m.id, m.id,
                '{"start": "2026-01-01", "end": "2026-03-31"}'::jsonb,
                ${SHORT_ID}
           from m
         returning id, workspace_id
       ), k as (
         insert into key_results (id, workspace_id, goal_id, title, direction,
                                  indicator_type, baseline_value,
                                  target_value, current_value, short_id)
         select gen_random_uuid(), g.workspace_id, g.id, 'Raise retention',
                'increase', 'lagging', 0, 10, 0, ${SHORT_ID}
           from g
         returning id
       ), kd as (
         insert into key_results (id, workspace_id, goal_id, title, direction,
                                  indicator_type, baseline_value,
                                  target_value, current_value, deleted_at,
                                  short_id)
         select gen_random_uuid(), g.workspace_id, g.id, 'Gone', 'increase',
                'lagging', 0, 10, 0, now(), ${SHORT_ID}
           from g
         returning id
       ), cp as (
         insert into check_ins (id, workspace_id, subject_id, author_member_id,
                                state, published_at, status, confidence,
                                narrative)
         select gen_random_uuid(), g.workspace_id, g.id, m.id, 'published',
                now(), 'on_track', 0.7,
                '{"type": "doc", "content": []}'::jsonb
           from g, m
         returning id
       ), cd as (
         insert into check_ins (id, workspace_id, subject_id, author_member_id,
                                state)
         select gen_random_uuid(), g.workspace_id, g.id, m.id, 'draft'
           from g, m
         returning id
       ), b as (
         insert into blockers (id, workspace_id, goal_id, type, owner_id,
                               next_action, opened_at, due_at)
         select gen_random_uuid(), g.workspace_id, g.id, 'dependency', m.id,
                'Ask billing for a date', now(), now()
           from g, m
         returning id
       )
       select g.id as goal_id, k.id as key_result_id,
              kd.id as deleted_key_result_id, cp.id as published_id,
              cd.id as draft_id, b.id as blocker_id
         from g, k, kd, cp, cd, b`,
      [workspaceId, slug],
    );
    const seeded = ids.rows[0] as NonNullable<(typeof ids.rows)[0]>;
    // The objective is in both indexes already, as goals.create left it.
    await db.query(
      `insert into embeddings (id, workspace_id, entity_type, entity_id,
                               content, content_hash)
       values (gen_random_uuid(), $1, 'goal', $2, 'Keep customers', 'h')`,
      [workspaceId, seeded.goal_id],
    );
    await db.query(
      `insert into search_documents (workspace_id, entity_type, entity_id,
                                     title)
       values ($1, 'goal', $2, 'Keep customers')`,
      [workspaceId, seeded.goal_id],
    );
    await db.query("select set_config('app.workspace_id', '', false)");
    return { workspaceId, ...seeded };
  }

  /** Every queued job, as topic, type and id, with the workspace it carries. */
  async function queuedJobs(db: DataChangeClient) {
    const { rows } = await db.query<{
      topic: string;
      entity_type: string;
      entity_id: string;
      workspace_id: string | null;
      payload_workspace: string;
    }>(
      `select topic, payload->>'entityType' as entity_type,
              payload->>'entityId' as entity_id, workspace_id,
              payload->>'workspaceId' as payload_workspace
         from outbox order by topic, payload->>'entityType'`,
    );
    return rows;
  }

  it("queues each missing one for the index that lacks it, leaves the rest, and runs again as nothing", async () => {
    await runMigrations(client, { dirs: [MIGRATIONS] });
    const acme = await seedWorkspace(client, "acme");
    const other = await seedWorkspace(client, "other");

    const [outcome] = await runDataChanges(client, {
      scripts: [indexContentNeverQueued],
    });
    // Per workspace: the key result and the published check-in for both
    // indexes, and the blocker for the copilot's, which search does not hold.
    expect(outcome?.rowsChanged).toBe(10);

    const jobs = await queuedJobs(client);
    for (const seeded of [acme, other]) {
      const mine = jobs
        .filter((job) => job.payload_workspace === seeded.workspaceId)
        .map((job) => `${job.topic} ${job.entity_type} ${job.entity_id}`)
        .sort();
      expect(mine).toEqual(
        [
          `content.embed blocker ${seeded.blocker_id}`,
          `content.embed check_in ${seeded.published_id}`,
          `content.embed key_result ${seeded.key_result_id}`,
          `content.index check_in ${seeded.published_id}`,
          `content.index key_result ${seeded.key_result_id}`,
        ].sort(),
      );
      // Queued under the workspace's own setting, so the relay's fair
      // ordering sees whose row it is.
      expect(
        jobs
          .filter((job) => job.payload_workspace === seeded.workspaceId)
          .every((job) => job.workspace_id === seeded.workspaceId),
      ).toBe(true);
    }
    const everyId = jobs.map((job) => job.entity_id);
    for (const seeded of [acme, other]) {
      // In both indexes already, a draft nobody else may read, and a key
      // result somebody deleted.
      expect(everyId).not.toContain(seeded.goal_id);
      expect(everyId).not.toContain(seeded.draft_id);
      expect(everyId).not.toContain(seeded.deleted_key_result_id);
    }

    await client.query("delete from _data_changes");
    const [again] = await runDataChanges(client, {
      scripts: [indexContentNeverQueued],
    });
    expect(again?.rowsChanged).toBe(0);
    expect(await queuedJobs(client)).toHaveLength(10);
  });

  /** A job the product's own write queued: not this script's key. */
  async function insertProductJob(
    db: DataChangeClient,
    topic: string,
    entityType: string,
    entityId: string,
    workspaceId: string,
    delivered: boolean,
  ) {
    await db.query(
      `insert into outbox (topic, payload, idempotency_key, delivered_at)
       values ($1, jsonb_build_object('workspaceId', $4::text,
                                      'entityType', $2::text,
                                      'entityId', $3::text),
               $1 || ':' || $2 || ':' || $3 || ':1:' || gen_random_uuid(),
               case when $5 then now() else null end)`,
      [topic, entityType, entityId, workspaceId, delivered],
    );
  }

  it("queues nothing for a row the product already queued, pending or delivered", async () => {
    await runMigrations(client, { dirs: [MIGRATIONS] });
    const acme = await seedWorkspace(client, "acme");
    // The key result has a pending product index job, as a seed's own writes
    // leave one. The published check-in's was delivered. Both count as
    // queued already, whatever became of the job.
    await insertProductJob(
      client,
      "content.index",
      "key_result",
      acme.key_result_id,
      acme.workspaceId,
      false,
    );
    await insertProductJob(
      client,
      "content.index",
      "check_in",
      acme.published_id,
      acme.workspaceId,
      true,
    );

    await runDataChanges(client, { scripts: [indexContentNeverQueued] });

    const fromScript = await client.query<{ topic: string; id: string }>(
      `select topic, payload->>'entityId' as id from outbox
        where idempotency_key like '%:0035'`,
    );
    const queued = fromScript.rows.map((row) => `${row.topic} ${row.id}`);
    expect(queued).not.toContain(`content.index ${acme.key_result_id}`);
    expect(queued).not.toContain(`content.index ${acme.published_id}`);
    // The pending job's own embed counterpart is a different topic and is
    // still queued, so only the matching topic is skipped.
    expect(queued).toContain(`content.embed ${acme.key_result_id}`);
  });

  it("sees every workspace when it runs as the table owner, under the tenant floor", async () => {
    const wb = await workerDb();
    const ownerDb = `${scratchDb}_owner`;
    await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    await wb.admin.query(
      `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
        `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
    );
    const owner = new pg.Client(
      connectionOptions(ownerDb, testDbEnv.ownerRole),
    );
    await owner.connect();
    try {
      await runMigrations(owner, { dirs: [MIGRATIONS] });
      await seedWorkspace(owner, "acme");
      await seedWorkspace(owner, "other");
      const [outcome] = await runDataChanges(owner, {
        scripts: [indexContentNeverQueued],
      });
      expect(outcome?.rowsChanged).toBe(10);
    } finally {
      await owner.end();
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    }
  });
});

describe("0037: kpi access contexts and owner bindings (AC-26, AC-27)", () => {
  it("AC-27: gives space and spaceless KPIs contexts, standard and owner bindings, re-points search and activities, without new agent bindings", async () => {
    await runMigrations(client, { dirs: [MIGRATIONS] });

    // Workspace before 0037:
    // - Human member Ana (owner of both KPIs)
    // - Two agent members (Champion & Coach)
    // - workspace_standard group
    // - Space 'Product'
    // - Spaceless KPI with an existing context from 0009 and agent bindings on it
    // - Space KPI with NO context
    // - Search rows and activity rows for both KPIs pointing to workspace context or null
    const { rows } = await client.query<{
      workspace_id: string;
      ana_id: string;
      spaceless_kpi_id: string;
      spaceless_ctx_id: string;
      space_kpi_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug)
         values (gen_random_uuid(), 'Acme 37', 'acme-37') returning id
       ), ws_ctx as (
         insert into access_contexts (id, workspace_id, resource_type, resource_id)
         select gen_random_uuid(), w.id, 'workspace', w.id from w returning id, workspace_id
       ), ws_grp as (
         insert into access_groups (id, workspace_id, kind)
         select gen_random_uuid(), w.id, 'workspace_standard' from w returning id
       ), s as (
         insert into spaces (id, workspace_id, name)
         select gen_random_uuid(), w.id, 'Product' from w returning id, workspace_id
       ), ana as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Ana', 'human', 'active' from w
         returning id, workspace_id
       ), champion as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'OKR Champion', 'agent', 'active' from w
         returning id, workspace_id
       ), coach as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'OKR Coach', 'agent', 'active' from w
         returning id, workspace_id
       ), agents_in as (
         insert into agents (id, workspace_id, member_id, name, kind)
         select gen_random_uuid(), champion.workspace_id, champion.id, 'OKR Champion', 'champion' from champion
         union all
         select gen_random_uuid(), coach.workspace_id, coach.id, 'OKR Coach', 'coach' from coach
         returning id
       ), champion_grp as (
         insert into access_groups (id, workspace_id, kind, member_id)
         select gen_random_uuid(), champion.workspace_id, 'member', champion.id from champion
         returning id, workspace_id
       ), coach_grp as (
         insert into access_groups (id, workspace_id, kind, member_id)
         select gen_random_uuid(), coach.workspace_id, 'member', coach.id from coach
         returning id, workspace_id
       ), spaceless_k as (
         insert into kpis (id, workspace_id, short_id, title, frequency, direction, target_type, indicator_type, aggregate, owner_kind, owner_member_id)
         select gen_random_uuid(), w.id, 'K-37-1', 'Spaceless KPI', 'monthly', 'higher_better', 'at_least', 'lagging', 'sum', 'workspace', ana.id from w, ana
         returning id, workspace_id
       ), spaceless_ctx as (
         insert into access_contexts (id, workspace_id, resource_type, resource_id)
         select gen_random_uuid(), spaceless_k.workspace_id, 'kpi', spaceless_k.id from spaceless_k
         returning id, workspace_id
       ), spaceless_agent_b1 as (
         insert into access_bindings (id, workspace_id, group_id, context_id, level)
         select gen_random_uuid(), champion_grp.workspace_id, champion_grp.id, spaceless_ctx.id, 10 from champion_grp, spaceless_ctx
         returning id
       ), spaceless_agent_b2 as (
         insert into access_bindings (id, workspace_id, group_id, context_id, level)
         select gen_random_uuid(), coach_grp.workspace_id, coach_grp.id, spaceless_ctx.id, 10 from coach_grp, spaceless_ctx
         returning id
       ), space_k as (
         insert into kpis (id, workspace_id, short_id, title, frequency, direction, target_type, indicator_type, aggregate, owner_kind, space_id, owner_member_id)
         select gen_random_uuid(), s.workspace_id, 'K-37-2', 'Space KPI', 'monthly', 'higher_better', 'at_least', 'lagging', 'sum', 'space', s.id, ana.id from s, ana
         returning id, workspace_id
       ), search_in as (
         insert into search_documents (id, workspace_id, entity_type, entity_id, context_id, title, body)
         select gen_random_uuid(), spaceless_k.workspace_id, 'kpi', spaceless_k.id, ws_ctx.id, 'Spaceless KPI', 'Body' from spaceless_k, ws_ctx
         union all
         select gen_random_uuid(), space_k.workspace_id, 'kpi', space_k.id, ws_ctx.id, 'Space KPI', 'Body' from space_k, ws_ctx
         returning id
       ), act_in as (
         insert into activities (id, workspace_id, kind, actor_kind, subject_type, subject_id, context_id, payload)
         select gen_random_uuid(), spaceless_k.workspace_id, 'kpi.updated', 'human', 'kpi', spaceless_k.id, null::uuid, '{}'::jsonb from spaceless_k
         union all
         select gen_random_uuid(), space_k.workspace_id, 'kpi.updated', 'human', 'kpi', space_k.id, null::uuid, '{}'::jsonb from space_k
         returning id
       )
       select w.id as workspace_id, ana.id as ana_id,
              spaceless_k.id as spaceless_kpi_id, spaceless_ctx.id as spaceless_ctx_id,
              space_k.id as space_kpi_id
         from w, ana, spaceless_k, spaceless_ctx, space_k, ws_grp, ws_ctx,
              (select count(*) from search_in) si,
              (select count(*) from act_in) ai,
              (select count(*) from spaceless_agent_b1) b1,
              (select count(*) from spaceless_agent_b2) b2`,
    );

    const seeded = rows[0];
    if (!seeded) {
      throw new Error("Seeding failed for 0037 test");
    }

    // Run 0037
    const outcomes = await runDataChanges(client, {
      scripts: [kpiAccessContexts],
    });
    expect(outcomes[0]?.rowsChanged).toBeGreaterThan(0);

    // 1. Both KPIs have access contexts
    const spaceCtxRes = await client.query<{ id: string }>(
      "select id from access_contexts where workspace_id = $1 and resource_type = 'kpi' and resource_id = $2 and deleted_at is null",
      [seeded.workspace_id, seeded.space_kpi_id],
    );
    expect(spaceCtxRes.rows).toHaveLength(1);
    const spaceCtxId = spaceCtxRes.rows[0]?.id as string;

    const spacelessCtxRes = await client.query<{ id: string }>(
      "select id from access_contexts where workspace_id = $1 and resource_type = 'kpi' and resource_id = $2 and deleted_at is null",
      [seeded.workspace_id, seeded.spaceless_kpi_id],
    );
    expect(spacelessCtxRes.rows).toHaveLength(1);
    expect(spacelessCtxRes.rows[0]?.id).toBe(seeded.spaceless_ctx_id);

    // 2. Both have workspace_standard bindings at 10, tag null
    const stdBindings = await client.query<{ context_id: string }>(
      `select b.context_id from access_bindings b
         join access_groups g on g.id = b.group_id
        where b.workspace_id = $1
          and g.kind = 'workspace_standard'
          and b.level = 10
          and b.tag is null
          and b.deleted_at is null`,
      [seeded.workspace_id],
    );
    const stdContexts = new Set(stdBindings.rows.map((r) => r.context_id));
    expect(stdContexts.has(seeded.spaceless_ctx_id)).toBe(true);
    expect(stdContexts.has(spaceCtxId)).toBe(true);

    // 3. Both have owner bindings at 100, tag 'owner'
    const ownerBindings = await client.query<{
      context_id: string;
      member_id: string;
    }>(
      `select b.context_id, g.member_id from access_bindings b
         join access_groups g on g.id = b.group_id
        where b.workspace_id = $1
          and g.kind = 'member'
          and b.level = 100
          and b.tag = 'owner'
          and b.deleted_at is null`,
      [seeded.workspace_id],
    );
    expect(ownerBindings.rows).toEqual(
      expect.arrayContaining([
        { context_id: seeded.spaceless_ctx_id, member_id: seeded.ana_id },
        { context_id: spaceCtxId, member_id: seeded.ana_id },
      ]),
    );

    // 4. Agent bindings: spaceless KPI has 2 (from 0009), space KPI has 0
    const agentBindings = await client.query<{ context_id: string }>(
      `select b.context_id from access_bindings b
         join access_groups g on g.id = b.group_id
         join workspace_members m on m.id = g.member_id
        where b.workspace_id = $1
          and m.kind = 'agent'
          and b.deleted_at is null`,
      [seeded.workspace_id],
    );
    const spacelessAgentCount = agentBindings.rows.filter(
      (r) => r.context_id === seeded.spaceless_ctx_id,
    ).length;
    const spaceAgentCount = agentBindings.rows.filter(
      (r) => r.context_id === spaceCtxId,
    ).length;
    expect(spacelessAgentCount).toBe(2);
    expect(spaceAgentCount).toBe(0);

    // 5. Search documents carry their own context ids
    const searchDocs = await client.query<{
      entity_id: string;
      context_id: string;
    }>(
      "select entity_id, context_id from search_documents where workspace_id = $1 and entity_type = 'kpi'",
      [seeded.workspace_id],
    );
    expect(searchDocs.rows).toEqual(
      expect.arrayContaining([
        {
          entity_id: seeded.spaceless_kpi_id,
          context_id: seeded.spaceless_ctx_id,
        },
        { entity_id: seeded.space_kpi_id, context_id: spaceCtxId },
      ]),
    );

    // 6. Activities carry their own context ids
    const activities = await client.query<{
      subject_id: string;
      context_id: string;
    }>(
      "select subject_id, context_id from activities where workspace_id = $1 and subject_type = 'kpi'",
      [seeded.workspace_id],
    );
    expect(activities.rows).toEqual(
      expect.arrayContaining([
        {
          subject_id: seeded.spaceless_kpi_id,
          context_id: seeded.spaceless_ctx_id,
        },
        { subject_id: seeded.space_kpi_id, context_id: spaceCtxId },
      ]),
    );

    // AC-26: running it a second time changes 0 rows
    await client.query("delete from _data_changes");
    const secondOutcomes = await runDataChanges(client, {
      scripts: [kpiAccessContexts],
    });
    expect(secondOutcomes[0]?.rowsChanged).toBe(0);
  });
});

describe("0038 and 0175: every KPI has its own context in 0.11.0 (AC-45 to AC-48)", () => {
  /** Every migration before 0175, which needs 0038 and guards on it. */
  const beforeKpiContextsRequired = (): string => migrationsBefore("0175");

  interface Seeded {
    readonly workspaceId: string;
    readonly anaId: string;
    readonly kpiId: string;
    readonly workspaceContextId: string;
  }

  /**
   * A workspace as 0.10.x leaves it after a 0.9.x pod wrote a space KPI
   * during the rolling upgrade: the KPI has no context, one activity about
   * it sits on the workspace context (what the 0.10.x resolver stamped), and
   * the `kpi.created` activity names the workspace as its subject.
   */
  async function seedStraggler(
    db: DataChangeClient,
    slug: string,
  ): Promise<Seeded> {
    const { rows: fresh } = await db.query<{ id: string }>(
      "select gen_random_uuid() as id",
    );
    const workspaceId = fresh[0]?.id as string;
    await db.query("select set_config('app.workspace_id', $1, false)", [
      workspaceId,
    ]);
    const { rows } = await db.query<{
      ana_id: string;
      kpi_id: string;
      ws_ctx_id: string;
    }>(
      `with w as (
         insert into workspaces (id, name, slug) values ($1, $2, $2)
         returning id
       ), ws_ctx as (
         insert into access_contexts (id, workspace_id, resource_type, resource_id)
         select gen_random_uuid(), w.id, 'workspace', w.id from w
         returning id, workspace_id
       ), ws_grp as (
         insert into access_groups (id, workspace_id, kind)
         select gen_random_uuid(), w.id, 'workspace_standard' from w
         returning id
       ), ana as (
         insert into workspace_members (id, workspace_id, name, kind, status)
         select gen_random_uuid(), w.id, 'Ana', 'human', 'active' from w
         returning id, workspace_id
       ), s as (
         insert into spaces (id, workspace_id, name)
         select gen_random_uuid(), w.id, 'Product' from w
         returning id, workspace_id
       ), k as (
         insert into kpis (id, workspace_id, short_id, title, frequency, direction,
                           target_type, indicator_type, aggregate, owner_kind,
                           space_id, owner_member_id)
         select gen_random_uuid(), s.workspace_id, 'K-38-1', 'Space KPI',
                'monthly', 'higher_better', 'at_least', 'lagging', 'sum',
                'space', s.id, ana.id
           from s, ana
         returning id, workspace_id
       ), act as (
         insert into activities (id, workspace_id, kind, actor_kind,
                                 subject_type, subject_id, context_id, payload)
         select gen_random_uuid(), k.workspace_id, 'kpi.value_recorded', 'human',
                'kpi', k.id, ws_ctx.id, '{}'::jsonb
           from k, ws_ctx
         union all
         select gen_random_uuid(), w.id, 'kpi.created', 'human',
                'workspace', w.id, ws_ctx.id, '{}'::jsonb
           from w, ws_ctx
         returning id
       )
       select ana.id as ana_id, k.id as kpi_id, ws_ctx.id as ws_ctx_id
         from ana, k, ws_ctx, (select count(*) from ws_grp) g,
              (select count(*) from act) a`,
      [workspaceId, slug],
    );
    await db.query("select set_config('app.workspace_id', '', false)");
    const row = rows[0];
    if (!row) throw new Error("Seeding failed for 0038");
    return {
      workspaceId,
      anaId: row.ana_id,
      kpiId: row.kpi_id,
      workspaceContextId: row.ws_ctx_id,
    };
  }

  /** What the sweep is meant to leave, read inside the tenant setting. */
  async function stateOf(db: DataChangeClient, seeded: Seeded) {
    await db.query("select set_config('app.workspace_id', $1, false)", [
      seeded.workspaceId,
    ]);
    const contexts = await db.query<{ id: string }>(
      `select id from access_contexts
        where resource_type = 'kpi' and resource_id = $1
          and deleted_at is null`,
      [seeded.kpiId],
    );
    const contextId = contexts.rows[0]?.id ?? null;
    const bindings = await db.query<{ binding: string }>(
      `select concat_ws(':', g.kind, coalesce(g.member_id::text, '-'),
                        b.level, coalesce(b.tag, '-')) as binding
         from access_bindings b join access_groups g on g.id = b.group_id
        where b.context_id = $1 and b.deleted_at is null
        order by 1`,
      [contextId],
    );
    const activities = await db.query<{ kind: string; context_id: string }>(
      "select kind, context_id from activities order by kind",
    );
    await db.query("select set_config('app.workspace_id', '', false)");
    return {
      contexts: contexts.rows.length,
      contextId,
      bindings: bindings.rows.map((row) => row.binding),
      activities: activities.rows,
    };
  }

  function expectSwept(
    state: Awaited<ReturnType<typeof stateOf>>,
    seeded: Seeded,
  ) {
    expect(state.contexts).toBe(1);
    expect(state.bindings).toEqual([
      `member:${seeded.anaId}:100:owner`,
      "workspace_standard:-:10:-",
    ]);
    expect(state.activities).toEqual([
      // kpi.created names the workspace, and stays on its context.
      { kind: "kpi.created", context_id: seeded.workspaceContextId },
      { kind: "kpi.value_recorded", context_id: state.contextId },
    ]);
  }

  /** A scratch database the owner role owns, as a deployment's migrator. */
  async function asOwner(
    run: (owner: pg.Client) => Promise<void>,
  ): Promise<void> {
    const wb = await workerDb();
    const ownerDb = `${scratchDb}_owner`;
    await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    await wb.admin.query(
      `create database ${ownerDb} owner ${testDbEnv.ownerRole} ` +
        `encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`,
    );
    const owner = new pg.Client(
      connectionOptions(ownerDb, testDbEnv.ownerRole),
    );
    await owner.connect();
    try {
      await run(owner);
    } finally {
      await owner.end();
      await wb.admin.query(`drop database if exists ${ownerDb} with (force)`);
    }
  }

  it("AC-45 and AC-46: gives the KPI its context and bindings, moves its activity off the workspace context, and runs again as nothing", async () => {
    await runMigrations(client, { dirs: [beforeKpiContextsRequired()] });
    const seeded = await seedStraggler(client, "acme-38");

    const [first] = await runDataChanges(client, {
      scripts: [kpiContextsSweep],
    });
    expect(first?.rowsChanged).toBeGreaterThan(0);
    expectSwept(await stateOf(client, seeded), seeded);

    await client.query("delete from _data_changes");
    const [second] = await runDataChanges(client, {
      scripts: [kpiContextsSweep],
    });
    expect(second?.rowsChanged).toBe(0);
  });

  it("sees every workspace when it runs as the table owner, under the tenant floor", async () => {
    await asOwner(async (owner) => {
      await runMigrations(owner, { dirs: [beforeKpiContextsRequired()] });
      const acme = await seedStraggler(owner, "acme-38");
      const other = await seedStraggler(owner, "other-38");

      await runDataChanges(owner, { scripts: [kpiContextsSweep] });

      expectSwept(await stateOf(owner, acme), acme);
      expectSwept(await stateOf(owner, other), other);
    });
  }, 60_000);

  it("AC-47: the migrator runs 0038 on a 0.10.x instance that never ran it, then the guard passes", async () => {
    await asOwner(async (owner) => {
      await runMigrations(owner, { dirs: [beforeKpiContextsRequired()] });
      const seeded = await seedStraggler(owner, "acme-38");

      const lines: string[] = [];
      const applied = await runMigrations(owner, {
        dirs: [MIGRATIONS],
        log: (line) => lines.push(line),
      });

      expect(applied).toContain("0175_kpi_contexts_required.sql");
      expect(lines.join("\n")).toMatch(
        /0175_kpi_contexts_required\.sql needs data change 0038_kpi_contexts_sweep/,
      );
      const { rows } = await owner.query(
        "select completed_at from _data_changes where name = '0038_kpi_contexts_sweep'",
      );
      expect(rows[0]?.completed_at).not.toBeNull();
      expectSwept(await stateOf(owner, seeded), seeded);
    });
  }, 60_000);

  it("AC-48: refuses, naming the count and the fix, when a KPI with no context arrived after 0038 finished", async () => {
    await asOwner(async (owner) => {
      await runMigrations(owner, { dirs: [beforeKpiContextsRequired()] });
      await runDataChanges(owner, { scripts: [kpiContextsSweep] });
      const seeded = await seedStraggler(owner, "acme-38");

      const refused = await runMigrations(owner, { dirs: [MIGRATIONS] }).then(
        () => null,
        (error: unknown) => error as Error,
      );
      expect(refused?.message).toMatch(
        /0175_kpi_contexts_required\.sql failed/,
      );
      expect(refused?.message).toContain(
        "1 KPI(s) still have no access context",
      );
      expect(refused?.message).toContain(
        "delete from _data_changes where name = '0038_kpi_contexts_sweep'",
      );
      const { rows } = await owner.query<{ n: string }>(
        "select count(*)::text as n from _migrations where name = '0175_kpi_contexts_required.sql'",
      );
      expect(rows[0]?.n).toBe("0");
      expect((await stateOf(owner, seeded)).contexts).toBe(0);

      // What the message says to do, and the start that follows.
      await owner.query(
        "delete from _data_changes where name = '0038_kpi_contexts_sweep'",
      );
      const applied = await runMigrations(owner, { dirs: [MIGRATIONS] });
      expect(applied).toContain("0175_kpi_contexts_required.sql");
      expectSwept(await stateOf(owner, seeded), seeded);
    });
  }, 60_000);
});
