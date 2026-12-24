import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The first check-in waits for the cycle (METHOD.md §7.1, cadence design §3b).
 *
 * The product reads today's date, so each case places the cycle relative to it
 * and works out the Monday it expects. The rhythm is the default: weekly,
 * Monday, with a two-week publication window.
 */

const OWNER = "waits-owner";
const DAY_MS = 86_400_000;

let workspaceId: string;
let memberId: string;
let cycleId: string;

const context = async () => ({
  pool: (await workerDb()).appPool,
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

/** A date a number of days from today, as `YYYY-MM-DD`. */
const day = (offset: number) =>
  new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);

/** The first Monday strictly after a date. */
const mondayAfter = (date: string) => {
  const at = new Date(`${date}T12:00:00Z`);
  do {
    at.setUTCDate(at.getUTCDate() + 1);
  } while (at.getUTCDay() !== 1);
  return at.toISOString().slice(0, 10);
};

/** Puts the cycle's first day this many days from today. */
const startCycle = async (offset: number) => {
  const wb = await workerDb();
  await wb.admin.query(
    "update cycles set starts_on = $1, ends_on = $2 where id = $3",
    [day(offset), day(offset + 90), cycleId],
  );
};

const write = async (level: "company" | "team" = "company", inCycle = true) => {
  const goal = await callAction(await context(), "goals.create", {
    title: "Become the preferred platform for mid-market teams",
    ...(inCycle
      ? { cycleId }
      : { timeframe: { startsOn: day(30), endsOn: day(120) } }),
    level,
    ownerKind: "workspace",
    championId: memberId,
    reviewerId: memberId,
    weight: 1,
  });
  return (goal as { id: string }).id;
};

const dueOn = async (goalId: string) => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ due: string | null }>(
    "select (next_check_in_at at time zone 'UTC')::date::text as due from goals where id = $1",
    [goalId],
  );
  return rows[0]?.due;
};

const setDue = async (goalId: string, date: string) => {
  const wb = await workerDb();
  await wb.admin.query("update goals set next_check_in_at = $1 where id = $2", [
    `${date}T23:00:00Z`,
    goalId,
  ]);
};

/** Publishes past the red gates an objective without key results leaves. */
const publishSet = async (step?: "company") =>
  callAction(await context(), "workflow.publish", {
    cycleId,
    ...(step ? { step } : {}),
    override: { reason: "The cadence is what is under test." },
  });

const checkIn = async (goalId: string) => {
  const draft = await callAction(await context(), "goals.startCheckIn", {
    goalId,
  });
  await callAction(await context(), "goals.publishCheckIn", {
    id: draft.id,
    status: "on_track",
    confidence: 0.7,
    narrative: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "It moved." }] },
      ],
    } as never,
    values: [],
  });
  return draft.id;
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3)",
    [OWNER, "Owner", "waits-owner@example.com"],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Owner",
  });
  workspaceId = provisioned.workspaceId;
  const current = await callAction(await context(), "cycles.current", {
    mode: "quarterly",
  });
  cycleId = current?.id as string;
  const { rows } = await wb.admin.query<{ id: string }>(
    "select id from workspace_members where workspace_id = $1 and user_id = $2",
    [workspaceId, OWNER],
  );
  memberId = rows[0]?.id as string;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("writing an objective", () => {
  it("asks nothing before the window of a coming cycle closes", async () => {
    await startCycle(21);
    expect(await dueOn(await write())).toBe(mondayAfter(day(34)));
  });

  it("waits for the window of an unpublished cycle", async () => {
    await startCycle(-1);
    expect(await dueOn(await write())).toBe(mondayAfter(day(12)));
  });

  it("is the next Monday in a cycle nobody published by its sixth week", async () => {
    await startCycle(-36);
    expect(await dueOn(await write())).toBe(mondayAfter(day(0)));
  });

  it("is counted from the day it is written outside a cycle", async () => {
    expect(await dueOn(await write("company", false))).toBe(
      mondayAfter(day(0)),
    );
  });
});

describe("publishing the set", () => {
  it("counts again from the publication day", async () => {
    await startCycle(-4);
    const goalId = await write();
    await publishSet();
    expect(await dueOn(goalId)).toBe(mondayAfter(day(0)));
  });

  it("waits for the first day when published a week early", async () => {
    await startCycle(7);
    const goalId = await write();
    await publishSet();
    expect(await dueOn(goalId)).toBe(mondayAfter(day(7)));
  });

  it("counts the company set alone on the company step", async () => {
    await startCycle(-1);
    const company = await write("company");
    const team = await write("team");
    await publishSet("company");
    expect(await dueOn(company)).toBe(mondayAfter(day(0)));
    expect(await dueOn(team)).toBe(mondayAfter(day(12)));
  });

  it("leaves an overdue objective overdue once the window has closed", async () => {
    await startCycle(-36);
    const goalId = await write();
    await setDue(goalId, day(-10));
    await publishSet();
    expect(await dueOn(goalId)).toBe(day(-10));
  });

  it("changes nothing for an objective that has checked in", async () => {
    await startCycle(-1);
    const goalId = await write();
    await checkIn(goalId);
    const before = await dueOn(goalId);
    await publishSet();
    expect(await dueOn(goalId)).toBe(before);
  });
});

describe("after the first check-in", () => {
  it("counts a frequency change from today", async () => {
    await startCycle(21);
    const goalId = await write();
    await checkIn(goalId);
    await callAction(await context(), "goals.update", {
      id: goalId,
      checkInFrequency: "weekly",
    });
    expect(await dueOn(goalId)).toBe(mondayAfter(day(0)));
  });

  it("waits for the cycle again when the only check-in is deleted", async () => {
    await startCycle(21);
    const goalId = await write();
    const checkInId = await checkIn(goalId);
    await callAction(await context(), "goals.deleteCheckIn", {
      id: checkInId,
    });
    expect(await dueOn(goalId)).toBe(mondayAfter(day(34)));
  });
});
