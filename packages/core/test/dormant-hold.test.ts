import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Mail and chat are held for a member who has stopped
 * (docs/design/agents.md §15.5). One case here for each criterion there.
 *
 * The member under test is the second one. The first runs the engine, so the
 * product has seen them and they are never dormant.
 */

const OWNER = "dormant-owner";
const SECOND = "dormant-second";

let workspaceId: string;
let cycleId: string;
let ownerMemberId: string;
let secondMemberId: string;
let goalId: string;
let dueOn: string;

const ring = parseKeyRing({
  current: Buffer.alloc(32, 7).toString("base64"),
});

const context = () => ({
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
  ring,
});

/** Days past the goal's due date, at an hour of the morning. */
const at = (daysPastDue = 0, hour = 9) => {
  const moment = new Date(`${dueOn}T00:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + daysPastDue);
  moment.setUTCHours(hour);
  return moment;
};

const before = (moment: Date, days: number) =>
  new Date(moment.getTime() - days * 86_400_000).toISOString();

const query = async <T extends Record<string, unknown>>(
  sql: string,
  values: readonly unknown[],
) => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<T>(sql, [...values]);
  return rows;
};

/** The second member joined this long before `moment` and did nothing since. */
const idleFor = (days: number, moment: Date) =>
  query("update workspace_members set created_at = $2 where id = $1", [
    secondMemberId,
    before(moment, days),
  ]);

/** Something the second member did, as any write of theirs records it. */
const didSomething = (moment: Date) =>
  query(
    `insert into activities
       (id, workspace_id, kind, payload, actor_member_id, actor_kind,
        subject_type, subject_id, at)
     values (gen_random_uuid(), $1, 'notification.read', '{}'::jsonb, $2,
             'human', 'goal', $3, $4)`,
    [workspaceId, secondMemberId, goalId, moment.toISOString()],
  );

/** The second member owns the objective, and the first reviews it. */
const secondOwnsTheGoal = (frequency: string | null = null) =>
  query(
    `update goals set champion_id = $2, reviewer_id = $3,
            check_in_frequency = $4 where id = $1`,
    [goalId, secondMemberId, ownerMemberId, frequency],
  );

const run = async (moment: Date) => {
  const wb = await workerDb();
  return callAction({ pool: wb.appPool, ...context() }, "nudges.run", {
    now: moment.toISOString(),
  });
};

const morningSweep = async (moment: Date) => {
  const wb = await workerDb();
  return callAction({ pool: wb.appPool, ...context() }, "agents.runChampion", {
    now: moment.toISOString(),
    cadence: "daily",
  });
};

const nudgesTo = (memberId: string, ruleLike = "%") =>
  query<{
    rule_key: string;
    channel: string;
    sent_at: Date | null;
    suppressed_reason: string | null;
    fallback_reason: string | null;
  }>(
    `select rule_key, channel, sent_at, suppressed_reason, fallback_reason
       from nudges
      where workspace_id = $1 and recipient_member_id = $2
        and rule_key like $3
      order by rule_key`,
    [workspaceId, memberId, ruleLike],
  );

const messagesTo = (memberId: string) =>
  query(
    "select id from channel_messages where workspace_id = $1 and member_id = $2",
    [workspaceId, memberId],
  );

const inboxOf = (memberId: string) =>
  query(
    `select id from notifications
      where workspace_id = $1 and recipient_member_id = $2`,
    [workspaceId, memberId],
  );

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3), ($4, $5, $6)",
    [
      OWNER,
      "Owner",
      "dormant-owner@example.com",
      SECOND,
      "Second",
      "dormant-second@example.com",
    ],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Owner",
  });
  workspaceId = provisioned.workspaceId;

  const [owner] = await query<{ id: string }>(
    "select id from workspace_members where workspace_id = $1 and user_id = $2",
    [workspaceId, OWNER],
  );
  ownerMemberId = owner?.id as string;
  const [second] = await query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, user_id, name, status)
     values (gen_random_uuid(), $1, $2, 'Second', 'active') returning id`,
    [workspaceId, SECOND],
  );
  secondMemberId = second?.id as string;
  await query(
    `update workspace_members set timezone = 'UTC', quiet_hours = null
      where workspace_id = $1`,
    [workspaceId],
  );

  const cycle = await callAction(
    { pool: wb.appPool, ...context() },
    "cycles.current",
    { mode: "quarterly" },
  );
  cycleId = cycle?.id as string;
  // Published, so the first check-in is counted from today. An unpublished
  // cycle counts from the close of its planning window (METHOD.md §7.1), which
  // in a quarter's first weeks is further off than the dormant hold's fourteen
  // days, and every member here would read as dormant on the due day.
  await query("update cycles set published_at = now() where id = $1", [
    cycleId,
  ]);
  const goal = (await callAction(
    { pool: wb.appPool, ...context() },
    "goals.create",
    {
      cycleId,
      level: "company",
      title: "Become the preferred platform for mid-market teams",
      ownerKind: "workspace",
      championId: ownerMemberId,
      reviewerId: secondMemberId,
      weight: 1,
    },
  )) as { id: string };
  goalId = goal.id;
  const [due] = await query<{ next: string }>(
    "select (next_check_in_at at time zone 'UTC')::date::text as next from goals where id = $1",
    [goalId],
  );
  dueOn = due?.next as string;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

const sweepAt = () => at(0, 8);

describe("the morning summary", () => {
  it("is recorded as dormant and sends nothing after 15 idle days", async () => {
    await idleFor(15, sweepAt());
    await morningSweep(sweepAt());

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBe("dormant");
    expect(await messagesTo(secondMemberId)).toEqual([]);
  });

  it("holds nothing for somebody who joined ten days ago", async () => {
    await idleFor(10, sweepAt());
    await morningSweep(sweepAt());

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBeNull();
  });

  it("counts something done yesterday as activity", async () => {
    await idleFor(30, sweepAt());
    await didSomething(new Date(before(sweepAt(), 1)));
    await morningSweep(sweepAt());

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBeNull();
  });

  it("is sent again once they act, and resends nothing held", async () => {
    await idleFor(30, sweepAt());
    await morningSweep(sweepAt());
    await didSomething(new Date(before(at(1, 8), 0.5)));
    await morningSweep(at(1, 8));

    const digests = await nudgesTo(secondMemberId, "digest.daily");
    expect(digests.map((row) => row.suppressed_reason).sort()).toEqual([
      "dormant",
      null,
    ]);
    expect((await messagesTo(secondMemberId)).length).toBe(1);
  });

  it("records leave, not dormancy, for somebody on leave", async () => {
    await idleFor(30, sweepAt());
    await query(
      `insert into member_leave
         (workspace_id, member_id, starts_on, ends_on, delegate_member_id)
       values ($1, $2, $3::date - 1, $3::date + 1, $4)`,
      [workspaceId, secondMemberId, dueOn, ownerMemberId],
    );
    await morningSweep(sweepAt());

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBe("leave");
  });

  it("is never held where the days are set to zero", async () => {
    const wb = await workerDb();
    await callAction({ pool: wb.appPool, ...context() }, "rhythm.update", {
      overrides: { "cadence.dormantAfter": { days: 0, periods: 2 } },
    });
    await idleFor(90, sweepAt());
    await morningSweep(sweepAt());

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBeNull();
  });
});

describe("a check-in reminder", () => {
  it("reaches the inbox only, with the reason on the row", async () => {
    await secondOwnsTheGoal();
    await idleFor(15, at());
    await run(at());

    const [reminder] = await nudgesTo(secondMemberId, "checkin.%");
    expect(reminder?.sent_at).not.toBeNull();
    expect(reminder?.channel).toBe("in_app");
    expect(reminder?.fallback_reason).toBe(
      "Held from mail and chat: no activity for 15 days",
    );
    expect(await inboxOf(secondMemberId)).toHaveLength(1);
    expect(await messagesTo(secondMemberId)).toEqual([]);
  });

  it.each([
    ["monthly", 30],
    ["biweekly", 14],
  ])("goes as usual on a %s rhythm after %i days", async (frequency, days) => {
    await secondOwnsTheGoal(frequency);
    await idleFor(days, at());
    await run(at());

    const [reminder] = await nudgesTo(secondMemberId, "checkin.%");
    expect(reminder?.channel).toBe("email");
    expect((await messagesTo(secondMemberId)).length).toBe(1);
  });

  it("lets the monthly objective decide over the weekly one", async () => {
    const wb = await workerDb();
    await secondOwnsTheGoal("weekly");
    const monthly = (await callAction(
      { pool: wb.appPool, ...context() },
      "goals.create",
      {
        cycleId,
        level: "company",
        title: "Halve the time to the first reply",
        ownerKind: "workspace",
        championId: secondMemberId,
        reviewerId: ownerMemberId,
        weight: 1,
      },
    )) as { id: string };
    await query(
      "update goals set check_in_frequency = 'monthly' where id = $1",
      [monthly.id],
    );
    await idleFor(30, at());
    await run(at());

    expect((await messagesTo(secondMemberId)).length).toBeGreaterThan(0);
  });

  it("raises no reconnect notice for somebody held", async () => {
    await secondOwnsTheGoal();
    await query(
      "update workspace_members set primary_channel = 'slack' where id = $1",
      [secondMemberId],
    );
    await idleFor(30, at());
    await run(at());

    expect(await nudgesTo(secondMemberId, "channel.reconnect_needed")).toEqual(
      [],
    );
  });

  it("still holds somebody whose items were marked read for them", async () => {
    await secondOwnsTheGoal();
    await idleFor(30, at());
    await run(at());
    // As a publication by somebody else or a data change does.
    await query(
      "update notifications set read_at = $2 where recipient_member_id = $1",
      [secondMemberId, at().toISOString()],
    );
    await morningSweep(at(1, 8));

    const [digest] = await nudgesTo(secondMemberId, "digest.daily");
    expect(digest?.suppressed_reason).toBe("dormant");
  });

  it("reaches an active reviewer by their own channel", async () => {
    await secondOwnsTheGoal();
    await idleFor(30, at(4));
    await run(at(4));

    const [escalated] = await nudgesTo(ownerMemberId, "checkin.%");
    expect(escalated?.channel).toBe("email");
    expect((await messagesTo(ownerMemberId)).length).toBeGreaterThan(0);
  });
});

describe("the weekly digest", () => {
  it("still reaches a dormant member", async () => {
    await idleFor(30, at());
    await query(
      `insert into nudges
         (id, workspace_id, kind, subject_type, subject_id,
          recipient_member_id, rule_key, channel, scheduled_for)
       values (gen_random_uuid(), $1, 'rhythm', 'session', gen_random_uuid(),
               $2, 'digest.weekly', 'in_app', $3)`,
      [workspaceId, secondMemberId, at().toISOString()],
    );
    await run(at());

    const [digest] = await nudgesTo(secondMemberId, "digest.weekly");
    expect(digest?.channel).toBe("email");
    expect((await messagesTo(secondMemberId)).length).toBe(1);
  });
});
