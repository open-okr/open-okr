import { randomUUID } from "node:crypto";
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { duplicateRemindersRead } from "../src/data-changes/0040_duplicate_reminders_read.ts";

/**
 * Data change 0040 (docs/design/agents.md §16.3, plan 0.12.0 Q12), run as the
 * application role so the tenant floor is in force.
 */

interface Seeded {
  readonly workspaceId: string;
  readonly ana: string;
  readonly ben: string;
  readonly goalId: string;
}

async function seedWorkspace(slug: string): Promise<Seeded> {
  const wb = await workerDb();
  const workspaceId = randomUUID();
  const ana = randomUUID();
  const ben = randomUUID();
  await wb.admin.query(
    "insert into workspaces (id, name, slug) values ($1, $2, $2)",
    [workspaceId, slug],
  );
  await wb.admin.query(
    `insert into workspace_members (id, workspace_id, name, kind, status)
     values ($1, $3, 'Ana', 'human', 'active'),
            ($2, $3, 'Ben', 'human', 'active')`,
    [ana, ben, workspaceId],
  );
  return { workspaceId, ana, ben, goalId: randomUUID() };
}

/** One inbox item made by a nudge, `ago` hours old. Returns its id. */
async function reminder(
  seeded: Seeded,
  memberId: string,
  ago: number,
  options: { ruleKey?: string; snoozed?: boolean } = {},
): Promise<string> {
  const wb = await workerDb();
  const nudgeId = randomUUID();
  const id = randomUUID();
  await wb.admin.query(
    `insert into nudges
       (id, workspace_id, rule_key, kind, subject_type, subject_id,
        recipient_member_id, channel, scheduled_for)
     values ($1, $2, $3, 'rhythm', 'goal', $4, $5, 'email', now())`,
    [
      nudgeId,
      seeded.workspaceId,
      options.ruleKey ?? "checkin.overdue",
      seeded.goalId,
      memberId,
    ],
  );
  await wb.admin.query(
    `insert into notifications
       (id, workspace_id, recipient_member_id, nudge_id, reason, channel,
        created_at, snoozed_until)
     values ($1, $2, $3, $4, 'role', 'email',
             now() - ($5 || ' hours')::interval,
             case when $6 then now() + interval '1 day' end)`,
    [
      id,
      seeded.workspaceId,
      memberId,
      nudgeId,
      String(ago),
      options.snoozed ?? false,
    ],
  );
  return id;
}

/** A mention or a comment: an item with no nudge behind it. */
async function plainItem(seeded: Seeded, reason: string): Promise<string> {
  const wb = await workerDb();
  const id = randomUUID();
  await wb.admin.query(
    `insert into notifications
       (id, workspace_id, recipient_member_id, subject_type, subject_id,
        reason, channel)
     values ($1, $2, $3, 'goal', $4, $5, 'email')`,
    [id, seeded.workspaceId, seeded.ana, seeded.goalId, reason],
  );
  return id;
}

async function run(): Promise<number> {
  const wb = await workerDb();
  const client = await wb.appPool.connect();
  try {
    let cursor: string | null = null;
    let changed = 0;
    for (;;) {
      await client.query("begin");
      const result = await duplicateRemindersRead.runBatch(client, cursor);
      await client.query("commit");
      changed += result.rowsChanged;
      if (result.done) {
        return changed;
      }
      cursor = result.cursor ?? null;
    }
  } finally {
    client.release();
  }
}

async function unread(): Promise<string[]> {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ id: string }>(
    "select id from notifications where read_at is null",
  );
  return rows.map((row) => row.id).sort();
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("0040: the duplicate reminders already written", () => {
  it("keeps the newest of five unread and reads four", async () => {
    const seeded = await seedWorkspace("dup-five");
    const newest = await reminder(seeded, seeded.ana, 1);
    for (const ago of [2, 3, 4, 5]) {
      await reminder(seeded, seeded.ana, ago);
    }

    expect(await run()).toBe(4);
    expect(await unread()).toEqual([newest]);
  });

  it("keeps each person's own newest", async () => {
    const seeded = await seedWorkspace("dup-two-people");
    const anas = await reminder(seeded, seeded.ana, 2);
    await reminder(seeded, seeded.ana, 3);
    const bens = await reminder(seeded, seeded.ben, 4);
    await reminder(seeded, seeded.ben, 5);

    expect(await run()).toBe(2);
    expect(await unread()).toEqual([anas, bens].sort());
  });

  it("leaves a mention and a comment unread", async () => {
    const seeded = await seedWorkspace("dup-plain");
    const mention = await plainItem(seeded, "mentioned");
    const comment = await plainItem(seeded, "role");

    expect(await run()).toBe(0);
    expect(await unread()).toEqual([mention, comment].sort());
  });

  it("keeps one of each rule family (Q12-Q1 a)", async () => {
    const seeded = await seedWorkspace("dup-families");
    const question = await reminder(seeded, seeded.ana, 3, {
      ruleKey: "quality.question",
    });
    const late = await reminder(seeded, seeded.ana, 1);

    expect(await run()).toBe(0);
    expect(await unread()).toEqual([question, late].sort());
  });

  it("changes neither a snoozed reminder nor an older unread one", async () => {
    const seeded = await seedWorkspace("dup-snoozed");
    const snoozed = await reminder(seeded, seeded.ana, 1, { snoozed: true });
    const older = await reminder(seeded, seeded.ana, 2);

    expect(await run()).toBe(0);
    expect(await unread()).toEqual([snoozed, older].sort());
  });

  it("keeps two workspaces apart", async () => {
    const one = await seedWorkspace("dup-one");
    const two = await seedWorkspace("dup-two");
    const first = await reminder(one, one.ana, 1);
    await reminder(one, one.ana, 2);
    const second = await reminder(two, two.ana, 3);

    expect(await run()).toBe(1);
    expect(await unread()).toEqual([first, second].sort());
  });

  it("changes 0 rows on a second run", async () => {
    const seeded = await seedWorkspace("dup-again");
    await reminder(seeded, seeded.ana, 1);
    await reminder(seeded, seeded.ana, 2);

    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
  });
});
