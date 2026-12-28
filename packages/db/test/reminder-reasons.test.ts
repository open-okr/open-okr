import { randomUUID } from "node:crypto";
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, expect, it } from "vitest";
import { reminderReasons } from "../src/data-changes/0041_reminder_reasons.ts";

/**
 * Data change 0041 (docs/design/agents.md §17.5, plan 0.12.0 H4), run as the
 * application role so the tenant floor is in force.
 */

async function seedWorkspace(slug: string) {
  const wb = await workerDb();
  const workspaceId = randomUUID();
  const memberId = randomUUID();
  await wb.admin.query(
    "insert into workspaces (id, name, slug) values ($1, $2, $2)",
    [workspaceId, slug],
  );
  await wb.admin.query(
    `insert into workspace_members (id, workspace_id, name, kind, status)
     values ($1, $2, 'Ana', 'human', 'active')`,
    [memberId, workspaceId],
  );
  return { workspaceId, memberId };
}

/** One inbox item, with the nudge that made it unless `ruleKey` is null. */
async function item(
  at: { workspaceId: string; memberId: string },
  ruleKey: string | null,
  options: { reason?: string; read?: boolean } = {},
): Promise<string> {
  const wb = await workerDb();
  const nudgeId = ruleKey ? randomUUID() : null;
  const id = randomUUID();
  if (nudgeId) {
    await wb.admin.query(
      `insert into nudges
         (id, workspace_id, rule_key, kind, subject_type, subject_id,
          recipient_member_id, channel, scheduled_for)
       values ($1, $2, $3, 'rhythm', 'goal', gen_random_uuid(), $4, 'in_app',
               now())`,
      [nudgeId, at.workspaceId, ruleKey, at.memberId],
    );
  }
  await wb.admin.query(
    `insert into notifications
       (id, workspace_id, recipient_member_id, nudge_id, reason, channel,
        read_at)
     values ($1, $2, $3, $4, $5, 'in_app', case when $6 then now() end)`,
    [
      id,
      at.workspaceId,
      at.memberId,
      nudgeId,
      options.reason ?? "check_in",
      options.read ?? false,
    ],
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
      const result = await reminderReasons.runBatch(client, cursor);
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

async function stored(id: string) {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ reason: string; read: boolean }>(
    "select reason, read_at is not null as read from notifications where id = $1",
    [id],
  );
  return rows[0];
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

it("files each old reminder under its own kind, read or not", async () => {
  const at = await seedWorkspace("reasons-kinds");
  const session = await item(at, "session.missed");
  const ack = await item(at, "ack.overdue");
  const kpi = await item(at, "kpi.watch", { read: true });
  const checkIn = await item(at, "checkin.overdue");

  expect(await run()).toBe(3);
  expect(await stored(session)).toEqual({ reason: "session", read: false });
  expect(await stored(ack)).toEqual({ reason: "review", read: false });
  expect(await stored(kpi)).toEqual({ reason: "reminder", read: true });
  expect(await stored(checkIn)).toEqual({ reason: "check_in", read: false });
});

it("leaves an item no nudge made, and one with another reason", async () => {
  const at = await seedWorkspace("reasons-others");
  const fanOut = await item(at, null);
  const mention = await item(at, "kpi.watch", { reason: "mentioned" });

  expect(await run()).toBe(0);
  expect((await stored(fanOut))?.reason).toBe("check_in");
  expect((await stored(mention))?.reason).toBe("mentioned");
});

it("reaches every workspace, and changes 0 rows on a second run", async () => {
  await item(await seedWorkspace("reasons-one"), "kpi.watch");
  await item(await seedWorkspace("reasons-two"), "blocker.overdue");

  expect(await run()).toBe(2);
  expect(await run()).toBe(0);
});
