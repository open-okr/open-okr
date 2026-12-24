import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The Champion agent, seeded and running (P4-T05a).
 *
 * The task's test plan is three sentences: the agent holds no workspace-wide
 * grant, a run with AI off still fires every trigger and drafts nothing, and a
 * run halts on the cost cap. Each one is a test below, against a real database.
 *
 * The run is driven by `now` for the same reason the nudge engine is: a rhythm
 * agent that read the clock could not be tested against a missed check-in
 * without waiting for one.
 */

const OWNER = "champion-owner";
const SECOND = "champion-second";

let workspaceId: string;
let cycleId: string;
let ownerMemberId: string;
let secondMemberId: string;
let dueOn: string;

const context = () => ({
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

/** The seeded Champion's agent row, joined to the member it speaks as. */
const championRow = async () => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    id: string;
    member_id: string;
    kind: string;
    schedule: string;
    autonomy: string;
    enabled: boolean;
    persona: string;
    member_kind: string;
    member_status: string;
  }>(
    `select a.id, a.member_id, a.kind, a.schedule, a.autonomy, a.enabled,
            a.persona, m.kind as member_kind, m.status as member_status
       from agents a
       join workspace_members m on m.id = a.member_id
      where a.workspace_id = $1 and a.kind = 'champion'`,
    [workspaceId],
  );
  return rows[0];
};

/** Every binding the Champion's own group holds, with what it is bound to. */
const championBindings = async () => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    resource_type: string;
    resource_id: string;
    level: number;
  }>(
    `select c.resource_type, c.resource_id, b.level
       from agents a
       join access_groups g
         on g.member_id = a.member_id and g.kind = 'member'
       join access_bindings b on b.group_id = g.id
       join access_contexts c on c.id = b.context_id
      where a.workspace_id = $1 and a.kind = 'champion'
      order by c.resource_type`,
    [workspaceId],
  );
  return rows;
};

/** The run rows this agent has produced, newest last. */
const runs = async () => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    id: string;
    trigger: string;
    status: string;
    log: readonly { kind: string; message: string }[];
    cost: string;
    error: string | null;
  }>(
    `select r.id, r.trigger, r.status, r.log, r.cost, r.error
       from agent_runs r
       join agents a on a.id = r.agent_id
      where r.workspace_id = $1 and a.kind = 'champion'
      order by r.created_at`,
    [workspaceId],
  );
  return rows;
};

/** The nudge rows the run delivered. */
const sentNudges = async () => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ rule_key: string }>(
    `select rule_key from nudges
      where workspace_id = $1 and sent_at is not null
      order by rule_key`,
    [workspaceId],
  );
  return rows;
};

/** Runs the Champion as of a number of days past the seeded goal's due date. */
const runAt = async (daysPastDue: number) => {
  const wb = await workerDb();
  const at = new Date(`${dueOn}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + daysPastDue);
  return callAction({ pool: wb.appPool, ...context() }, "agents.runChampion", {
    now: at.toISOString(),
  });
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3), ($4, $5, $6)",
    [
      OWNER,
      "Champion Owner",
      "champion-owner@example.com",
      SECOND,
      "Champion Second",
      "champion-second@example.com",
    ],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Champion Owner",
  });
  workspaceId = provisioned.workspaceId;

  const current = await callAction(
    { pool: wb.appPool, ...context() },
    "cycles.current",
    { mode: "quarterly" },
  );
  cycleId = current?.id as string;

  const members = await wb.admin.query<{ id: string; user_id: string | null }>(
    "select id, user_id from workspace_members where workspace_id = $1",
    [workspaceId],
  );
  ownerMemberId = members.rows.find((row) => row.user_id === OWNER)
    ?.id as string;
  const second = await wb.admin.query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, user_id, name, status)
     values (gen_random_uuid(), $1, $2, 'Champion Second', 'active') returning id`,
    [workspaceId, SECOND],
  );
  secondMemberId = second.rows[0]?.id as string;

  const created = (await callAction(
    { pool: wb.appPool, ...context() },
    "goals.create",
    {
      title: "Become the preferred platform for mid-market teams",
      cycleId,
      level: "company",
      ownerKind: "workspace",
      championId: ownerMemberId,
      reviewerId: secondMemberId,
      weight: 1,
    },
  )) as { id: string };

  const { rows: due } = await wb.admin.query<{ next: string }>(
    "select (next_check_in_at at time zone 'UTC')::date::text as next from goals where id = $1",
    [created.id],
  );
  dueOn = due[0]?.next as string;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("the seeded Champion", () => {
  it("exists in every new workspace, as a member with an hourly schedule", async () => {
    const champion = await championRow();
    expect(champion).toBeDefined();
    expect(champion?.member_kind).toBe("agent");
    expect(champion?.member_status).toBe("active");
    expect(champion?.schedule).toBe("hourly");
    expect(champion?.enabled).toBe(true);
    // §12 A5: propose and approve. A seeded agent never starts with a
    // direct write.
    expect(champion?.autonomy).toBe("propose");
    expect(champion?.persona.length).toBeGreaterThan(0);
  });

  it("holds no workspace-wide binding", async () => {
    const bindings = await championBindings();
    expect(bindings.some((row) => row.resource_type === "workspace")).toBe(
      false,
    );
  });

  it("gains a binding on each space as the space is created", async () => {
    const before = await championBindings();
    const space = (await callAction(
      { pool: (await workerDb()).appPool, ...context() },
      "spaces.create",
      { name: "Product" },
    )) as { id: string };

    const after = await championBindings();
    const gained = after.filter(
      (row) => !before.some((was) => was.resource_id === row.resource_id),
    );
    expect(gained).toHaveLength(1);
    expect(gained[0]?.resource_type).toBe("space");
    expect(gained[0]?.resource_id).toBe(space.id);
    // Still nothing workspace-wide after growing.
    expect(after.some((row) => row.resource_type === "workspace")).toBe(false);
  });
});

describe("the hourly run, with AI off", () => {
  it("delivers every due nudge and records what fired", async () => {
    const result = await runAt(0);
    expect(result.recorded).toBeGreaterThan(0);

    const sent = await sentNudges();
    expect(sent.length).toBe(result.recorded);

    const [run] = await runs();
    expect(run?.trigger).toBe("schedule.hourly");
    expect(run?.status).toBe("completed");
    expect(run?.log.length).toBeGreaterThan(0);
    // The log names the rules, not just a count. A run log that says "3
    // nudges" cannot answer why any of them was sent.
    expect(run?.log.some((entry) => entry.message.includes("checkin."))).toBe(
      true,
    );
  });

  it("drafts nothing and spends nothing", async () => {
    await runAt(0);
    const [run] = await runs();
    expect(Number(run?.cost)).toBe(0);

    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ count: string }>(
      "select count(*)::text as count from proposed_changes where workspace_id = $1",
      [workspaceId],
    );
    expect(rows[0]?.count).toBe("0");
  });

  it("is a run per hour, not a nudge per hour: the second run inside a day adds nothing", async () => {
    const first = await runAt(0);
    const second = await runAt(0);
    expect(first.recorded).toBeGreaterThan(0);
    expect(second.recorded).toBe(0);
    expect(await runs()).toHaveLength(2);
  });

  /** A run as the scheduler makes it, or as a person pressing the button. */
  const runNow = async (who: "scheduler" | "person") => {
    const wb = await workerDb();
    return callAction(
      {
        pool: wb.appPool,
        ...context(),
        ...(who === "scheduler" ? { actor: { kind: "system" as const } } : {}),
      },
      "agents.runChampion",
      { now: `${dueOn}T12:00:00.000Z` },
    );
  };

  /** Everything one recorded run would add to. */
  const trail = async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query(
      `select (select count(*) from agent_runs)::int as runs,
              (select count(*) from activities)::int as activities,
              (select count(*) from audit_events)::int as audits,
              (select count(*) from outbox)::int as outbox`,
    );
    return rows[0];
  };

  it("leaves nothing for a scheduled run that only repeats a held nudge", async () => {
    // The first run sends, the second records why it holds the repeat, and
    // from the third on there is nothing left to say or to write.
    await runNow("scheduler");
    await runNow("scheduler");
    const before = await trail();

    const third = await runNow("scheduler");

    expect(third.runId).toBeNull();
    expect(third.recorded).toBe(0);
    expect(await trail()).toEqual(before);
  });

  it("keeps the row of an empty run a person started", async () => {
    await runNow("scheduler");
    await runNow("scheduler");
    const before = await runs();

    const manual = await runNow("person");

    expect(manual.runId).not.toBeNull();
    expect(await runs()).toHaveLength(before.length + 1);
  });
});

describe("an escalation step reaches somebody new", () => {
  const checkInRows = async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      rule_key: string;
      escalation_step: number;
      recipient_member_id: string;
    }>(
      `select rule_key, escalation_step, recipient_member_id from nudges
        where workspace_id = $1 and subject_type = 'goal'
          and rule_key like 'checkin.%'
        order by scheduled_for`,
      [workspaceId],
    );
    return rows;
  };

  /** Every role the goal has resolves to its champion. */
  const alone = async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update goals set reviewer_id = champion_id where workspace_id = $1",
      [workspaceId],
    );
  };

  it("holds a person on their own at step 2, one nudge a day", async () => {
    await alone();
    const own = {
      rule_key: "checkin.overdue",
      escalation_step: 2,
      recipient_member_id: ownerMemberId,
    };

    await runAt(8);
    expect(await checkInRows()).toEqual([own]);
    await runAt(9);
    expect(await checkInRows()).toEqual([own, own]);
  });

  it("is step 1 on the due day and step 2 the next", async () => {
    await alone();
    await runAt(0);
    await runAt(1);
    expect((await checkInRows()).map((row) => row.escalation_step)).toEqual([
      1, 2,
    ]);
  });

  it("reaches a second person who holds the reviewer role at step 3", async () => {
    await runAt(4);
    expect(await checkInRows()).toContainEqual({
      rule_key: "checkin.stale",
      escalation_step: 3,
      recipient_member_id: secondMemberId,
    });
  });

  it("adds no step on day seven when the reviewer is the coordinator too", async () => {
    const wb = await workerDb();
    const space = (await callAction(
      { pool: wb.appPool, ...context() },
      "spaces.create",
      { name: "Support" },
    )) as { id: string };
    await wb.admin.query("delete from space_members where space_id = $1", [
      space.id,
    ]);
    await wb.admin.query(
      `insert into space_members (id, workspace_id, space_id, member_id, role)
       values (gen_random_uuid(), $1, $2, $3, 'coordinator')`,
      [workspaceId, space.id, secondMemberId],
    );
    await wb.admin.query(
      "update goals set owner_kind = 'space', space_id = $2 where workspace_id = $1",
      [workspaceId, space.id],
    );

    await runAt(7);
    const found = await checkInRows();
    expect(found.map((row) => row.escalation_step)).toEqual([3, 3]);
  });
});

describe("a member past the weekly ceiling", () => {
  /** What is on record about the goal, for the member past the ceiling. */
  const held = async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{ rows: number; items: number }>(
      `select
         (select count(*)::int from nudges
           where workspace_id = $1 and recipient_member_id = $2
             and subject_type = 'goal' and rule_key = 'checkin.due'
             and suppressed_reason = 'ceiling') as rows,
         (select count(*)::int from notifications n
            join goals g on g.id = n.subject_id
           where n.workspace_id = $1 and n.recipient_member_id = $2) as items`,
      [workspaceId, ownerMemberId],
    );
    return rows[0];
  };

  const runAtHour = async (hour: number) => {
    const wb = await workerDb();
    const at = new Date(`${dueOn}T00:00:00Z`);
    at.setUTCHours(hour);
    await callAction({ pool: wb.appPool, ...context() }, "agents.runChampion", {
      now: at.toISOString(),
    });
  };

  it("has one held row and one inbox item after a day of hourly runs, and one more row when the step rises", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update workspace_members set quiet_hours = null where workspace_id = $1",
      [workspaceId],
    );
    // No summary to wait for, so what is held goes to the inbox at once.
    await wb.admin.query(
      `insert into notification_settings (id, workspace_id, member_id, daily_summary)
       values (gen_random_uuid(), $1, $2, false)`,
      [workspaceId, ownerMemberId],
    );
    // Well past the ceiling, about other subjects.
    await wb.admin.query(
      `insert into nudges
         (id, workspace_id, kind, subject_type, subject_id,
          recipient_member_id, rule_key, channel, scheduled_for, sent_at)
       select gen_random_uuid(), $1, 'rhythm', 'goal', gen_random_uuid(), $2,
              'checkin.due', 'in_app', $3::timestamptz, $3::timestamptz
         from generate_series(1, 10)`,
      [workspaceId, ownerMemberId, `${dueOn}T00:00:00Z`],
    );

    for (let hour = 0; hour < 24; hour += 1) {
      await runAtHour(hour);
    }
    expect(await held()).toEqual({ rows: 1, items: 1 });

    // Put the recorded step one lower, so the next run stands above it.
    await wb.admin.query(
      `update nudges set escalation_step = escalation_step - 1
        where workspace_id = $1 and suppressed_reason = 'ceiling'`,
      [workspaceId],
    );
    await runAtHour(23);
    // The new row is on record, and the unread item still covers the goal.
    expect(await held()).toEqual({ rows: 2, items: 1 });
  });
});

describe("the cost cap", () => {
  it("halts the run and says so, rather than failing", async () => {
    const wb = await workerDb();
    // No admin card names this setting yet, so there is no action to call.
    // §4.14 resolves it from the workspace's own settings map, and that is
    // what the run reads.
    await wb.admin.query(
      `update workspaces
          set settings = settings || '{"agentRunCostCapUsd": 0}'::jsonb
        where id = $1`,
      [workspaceId],
    );

    const result = await runAt(0);
    expect(result.recorded).toBe(0);

    const [run] = await runs();
    expect(run?.status).toBe("cancelled");
    expect(run?.error).toBeNull();
    expect(
      run?.log.some((entry) => entry.message.toLowerCase().includes("cap")),
    ).toBe(true);
    // Halting is not failing. A cap that reported an error would page
    // somebody about a limit the workspace chose.
    expect(await sentNudges()).toHaveLength(0);
  });
});
