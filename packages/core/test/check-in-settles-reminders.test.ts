import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Publishing the check-in a period owed settles its reminders (release 0.11.1
 * Q10). The reminders are written straight to the tables, so that each case
 * states exactly which ones are open.
 */

const CHAMPION = "settle-champion";
const REVIEWER = "settle-reviewer";

let workspaceId: string;
let championId: string;
let reviewerId: string;
let cycleId: string;
let goalId: string;
let otherGoalId: string;

const DAY_MS = 86_400_000;

const context = async () => ({
  pool: (await workerDb()).appPool,
  workspaceId,
  actor: { kind: "human" as const, userId: CHAMPION },
});

const narrative = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "It moved." }] },
  ],
} as never;

const createGoal = async (title: string) => {
  const goal = await callAction(await context(), "goals.create", {
    title,
    cycleId,
    level: "company",
    ownerKind: "workspace",
    championId,
    reviewerId,
    weight: 1,
  });
  return (goal as { id: string }).id;
};

/** Puts a goal's due date a number of days from now. */
const setDue = async (id: string, days: number) => {
  const wb = await workerDb();
  await wb.admin.query("update goals set next_check_in_at = $1 where id = $2", [
    new Date(Date.now() + days * DAY_MS),
    id,
  ]);
};

/** One unread reminder: the nudge and the inbox item it left. */
const remind = async (
  recipient: string,
  subjectType: "goal" | "member",
  subjectId: string,
  ruleKey: string,
) => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ id: string }>(
    `insert into nudges
       (id, workspace_id, kind, subject_type, subject_id, recipient_member_id,
        rule_key, channel, scheduled_for, sent_at, escalation_step)
     values (gen_random_uuid(), $1, 'rhythm', $2, $3, $4, $5, 'in_app',
             now(), now(), 1)
     returning id`,
    [workspaceId, subjectType, subjectId, recipient, ruleKey],
  );
  const id = rows[0]?.id as string;
  await wb.admin.query(
    `insert into notifications
       (id, workspace_id, recipient_member_id, nudge_id, subject_type,
        subject_id, reason, channel, sent_at)
     values (gen_random_uuid(), $1, $2, $3, $4, $5, 'check_in', 'in_app', now())`,
    [workspaceId, recipient, id, subjectType, subjectId],
  );
  return id;
};

const state = async (nudgeId: string) => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ acted: boolean; read: boolean }>(
    `select n.acted_at is not null as acted, i.read_at is not null as read
       from nudges n join notifications i on i.nudge_id = n.id
      where n.id = $1`,
    [nudgeId],
  );
  return rows[0];
};

const SETTLED = { acted: true, read: true };
const OPEN = { acted: false, read: false };

const publish = async (id: string) => {
  const draft = await callAction(await context(), "goals.startCheckIn", {
    goalId: id,
  });
  await callAction(await context(), "goals.publishCheckIn", {
    id: draft.id,
    status: "on_track",
    confidence: 0.7,
    narrative,
    values: [],
  });
  return draft.id;
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3), ($4, $5, $6)",
    [
      CHAMPION,
      "Champion",
      "settle-champion@example.com",
      REVIEWER,
      "Reviewer",
      "settle-reviewer@example.com",
    ],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: CHAMPION,
    name: "Champion",
  });
  workspaceId = provisioned.workspaceId;
  const current = await callAction(await context(), "cycles.current", {
    mode: "quarterly",
  });
  cycleId = current?.id as string;

  const { rows: members } = await wb.admin.query<{ id: string }>(
    "select id from workspace_members where workspace_id = $1 and user_id = $2",
    [workspaceId, CHAMPION],
  );
  championId = members[0]?.id as string;
  const { rows: added } = await wb.admin.query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, user_id, name, status)
     values (gen_random_uuid(), $1, $2, 'Reviewer', 'active') returning id`,
    [workspaceId, REVIEWER],
  );
  reviewerId = added[0]?.id as string;

  goalId = await createGoal("Win the enterprise segment");
  otherGoalId = await createGoal("Keep the customers we have");
  await setDue(goalId, 0);
  await setDue(otherGoalId, 7);
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("publishing the check-in a period owed", () => {
  it("settles every recipient's reminder about that objective and no other", async () => {
    const mine = await remind(championId, "goal", goalId, "checkin.due");
    const theirs = await remind(reviewerId, "goal", goalId, "checkin.overdue");
    const other = await remind(championId, "goal", otherGoalId, "checkin.due");

    await publish(goalId);

    expect(await state(mine)).toEqual(SETTLED);
    expect(await state(theirs)).toEqual(SETTLED);
    expect(await state(other)).toEqual(OPEN);
  });

  it("settles through the drafted publish action too", async () => {
    const mine = await remind(championId, "goal", goalId, "checkin.due");

    await callAction(await context(), "goals.publishDraftedCheckIn", {
      goalId,
      status: "on_track",
      confidence: 0.7,
      narrative,
      values: [],
    });

    expect(await state(mine)).toEqual(SETTLED);
  });

  it("does not send a reminder that was still waiting", async () => {
    const wb = await workerDb();
    const id = await remind(championId, "goal", goalId, "checkin.due");
    // Queued by quiet hours: decided, not sent, and with no inbox item yet.
    await wb.admin.query("delete from notifications where nudge_id = $1", [id]);
    await wb.admin.query("update nudges set sent_at = null where id = $1", [
      id,
    ]);
    await setDue(goalId, 0);

    await publish(goalId);
    await callAction(await context(), "agents.runChampion", {});

    const { rows } = await wb.admin.query<{ sent: boolean; items: number }>(
      `select sent_at is not null as sent,
              (select count(*)::int from notifications where nudge_id = $1) as items
         from nudges where id = $1`,
      [id],
    );
    expect(rows[0]).toEqual({ sent: false, items: 0 });
  });

  it("settles nothing for an extra update before the tolerance", async () => {
    await setDue(goalId, 5);
    const mine = await remind(championId, "goal", goalId, "checkin.due_soon");

    await publish(goalId);

    expect(await state(mine)).toEqual(OPEN);
  });

  it("keeps the week's message until no objective is due", async () => {
    await setDue(otherGoalId, 0);
    const week = await remind(championId, "member", championId, "checkin.week");

    await publish(goalId);
    expect(await state(week)).toEqual(OPEN);

    await publish(otherGoalId);
    expect(await state(week)).toEqual(SETTLED);
  });

  it("settles nothing when a published check-in is edited", async () => {
    const checkInId = await publish(goalId);
    const mine = await remind(championId, "goal", goalId, "checkin.due");

    await callAction(await context(), "goals.editCheckIn", {
      id: checkInId,
      confidence: 0.5,
      values: [],
    });

    expect(await state(mine)).toEqual(OPEN);
  });
});
