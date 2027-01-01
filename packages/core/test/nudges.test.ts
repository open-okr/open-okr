import { TRIGGER_CATALOGUE } from "@openokr/method";
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The due engine, against a real database (P4-T04a).
 *
 * The task's test plan: a trigger fires exactly on its condition, and every
 * nudge row carries a rule key, a channel and an escalation position. The
 * acceptance criterion is the fortnight: a champion who misses a check-in is
 * nudged on the due day and the ladder widens behind them.
 *
 * `now` is an input to the action, which is the only reason a fortnight can be
 * driven in a second. An engine that read the clock would need a fortnight to
 * test what §11's ladder says about a fortnight.
 */

const OWNER = "nudge-owner";
const SECOND = "nudge-second";

let workspaceId: string;
let cycleId: string;
let ownerMemberId: string;
let secondMemberId: string;
let goalId: string;
/** The local date the seeded goal's first check-in falls due. */
let dueOn: string;

const context = () => ({
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

/** The nudge rows, straight from the table. */
const rows = async () => {
  const wb = await workerDb();
  const { rows: found } = await wb.admin.query<{
    rule_key: string;
    kind: string;
    channel: string;
    escalation_step: number;
    recipient_member_id: string;
    subject_type: string;
    subject_id: string;
    sent_at: string | null;
    scheduled_for: string;
    suppressed_reason: string | null;
  }>(
    `select rule_key, kind, channel, escalation_step, recipient_member_id,
            subject_type, subject_id, sent_at, scheduled_for, suppressed_reason
     from nudges where workspace_id = $1 order by escalation_step, rule_key`,
    [workspaceId],
  );
  return found;
};

/** Runs the engine as of a number of days past the goal's due date. */
const runAt = async (daysPastDue: number) => {
  const wb = await workerDb();
  const at = new Date(`${dueOn}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + daysPastDue);
  return callAction({ pool: wb.appPool, ...context() }, "nudges.run", {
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
      "Nudge Owner",
      "nudge-owner@example.com",
      SECOND,
      "Nudge Second",
      "nudge-second@example.com",
    ],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Nudge Owner",
  });
  workspaceId = provisioned.workspaceId;

  const current = await callAction(
    { pool: wb.appPool, ...context() },
    "cycles.current",
    { mode: "quarterly" },
  );
  cycleId = current?.id as string;
  // Published, so the first check-in is counted from today. An unpublished
  // cycle counts from the close of its planning window (METHOD.md §7.1), which
  // in a quarter's first weeks is further off than the dormant hold's fourteen
  // days, and every member here would read as dormant on the due day.
  await wb.admin.query("update cycles set published_at = now() where id = $1", [
    cycleId,
  ]);

  const members = await wb.admin.query<{ id: string; user_id: string | null }>(
    "select id, user_id from workspace_members where workspace_id = $1",
    [workspaceId],
  );
  ownerMemberId = members.rows.find((row) => row.user_id === OWNER)
    ?.id as string;
  const second = await wb.admin.query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, user_id, name, status)
     values (gen_random_uuid(), $1, $2, 'Nudge Second', 'active') returning id`,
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
  goalId = created.id;

  // The cadence stamped a first due date at creation (P3-T06). Read it rather
  // than computing it here: the anchor day and the frequency are §11 parameters
  // and a test that hardcoded a date would be testing its own arithmetic.
  const { rows: due } = await wb.admin.query<{ next: string }>(
    "select (next_check_in_at at time zone 'UTC')::date::text as next from goals where id = $1",
    [goalId],
  );
  dueOn = due[0]?.next as string;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("what fires, and exactly when", () => {
  it("says nothing a week before the due date", async () => {
    const result = await runAt(-7);
    expect(result.recorded).toBe(0);
    expect(await rows()).toHaveLength(0);
  });

  it("nudges the champion the day before, and nobody else", async () => {
    const result = await runAt(-1);
    expect(result.ruleKeys).toEqual(["checkin.due_soon"]);
    const found = await rows();
    expect(found).toHaveLength(1);
    expect(found[0]?.recipient_member_id).toBe(ownerMemberId);
    expect(found[0]?.escalation_step).toBe(0);
  });

  it("nudges the champion on the due day, which is the acceptance criterion", async () => {
    const result = await runAt(0);
    expect(result.ruleKeys).toEqual(["checkin.due"]);
    const found = await rows();
    expect(found).toHaveLength(1);
    expect(found[0]?.rule_key).toBe("checkin.due");
    expect(found[0]?.recipient_member_id).toBe(ownerMemberId);
    expect(found[0]?.subject_type).toBe("goal");
    expect(found[0]?.subject_id).toBe(goalId);
  });

  it("carries a rule key, a channel and an escalation position on every row", async () => {
    await runAt(0);
    for (const row of await rows()) {
      // The task's test plan, asserted on the row rather than on the return
      // value: a run that reported correctly and stored nothing usable would
      // pass a test written against its output.
      expect(row.rule_key).not.toBe("");
      // Email, and that is the change P5-T01b-b made. The channel used to be
      // written as "in_app" by the run and resolved nowhere; it is now the
      // channel the delivery pass actually chose, and a fresh member’s
      // primary channel is email. A member on "app" would read in_app here.
      expect(row.channel).toBe("email");
      expect(row.escalation_step).toBeGreaterThanOrEqual(0);
      expect(row.kind).toBe("rhythm");
      expect(row.sent_at).not.toBeNull();
      expect(row.suppressed_reason).toBeNull();
    }
  });
});

describe("the ladder widens rather than repeating", () => {
  it("brings the reviewer in once the staleness grace is exceeded", async () => {
    // §11: reviewer when the grace is exceeded. The grace is a §11 parameter, so
    // the test reads it rather than writing 3.
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    const grace = (thresholds as Record<string, number>)[
      "cadence.stalenessGraceDays"
    ] as number;

    // One day past, not at: the boundary is exclusive. §3.5 and `escalation`
    // agree that at exactly the grace limit the goal is not yet outdated and the
    // reviewer is not yet involved, and a test that ran at the boundary would
    // have been asserting the opposite rule.
    await runAt(grace + 1);
    const found = await rows();
    const recipients = new Set(found.map((row) => row.recipient_member_id));
    // The champion keeps being asked. §11's ladder widens rather than handing
    // the problem to somebody else, and dropping the champion at this step would
    // tell the one person who can act that it is no longer theirs.
    expect(recipients.has(ownerMemberId)).toBe(true);
    expect(recipients.has(secondMemberId)).toBe(true);
  });

  it("keeps the champion on every step of a fortnight", async () => {
    for (const day of [0, 1, 5, 8, 14]) {
      const wb = await workerDb();
      await wb.admin.query(
        "delete from notifications where workspace_id = $1",
        [workspaceId],
      );
      await wb.admin.query("delete from nudges where workspace_id = $1", [
        workspaceId,
      ]);
      await runAt(day);
      const found = await rows();
      expect(
        found.some((row) => row.recipient_member_id === ownerMemberId),
        `day ${day}`,
      ).toBe(true);
    }
  });
});

describe("who never hears anything", () => {
  it("says nothing about a closed goal", async () => {
    const wb = await workerDb();
    await callAction({ pool: wb.appPool, ...context() }, "goals.close", {
      id: goalId,
      successStatus: "achieved",
      closeDecision: "keep",
      closeReason: "Done.",
      retrospectiveBody: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "It worked." }],
          },
        ],
      },
    });
    // A closed goal owes nobody a check-in, and nudging on one is the fastest
    // way to teach a champion to ignore the product.
    expect((await runAt(0)).recorded).toBe(0);
  });

  it("says nothing to a suspended member, while still nudging the rest", async () => {
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    const grace = (thresholds as Record<string, number>)[
      "cadence.stalenessGraceDays"
    ] as number;

    // The reviewer, not the caller. Suspending the caller is refused by the
    // Operation pipeline before any of this runs, which is correct and a
    // different test: a suspended member is told what an outsider is told.
    await wb.admin.query(
      "update workspace_members set status = 'suspended' where id = $1",
      [secondMemberId],
    );

    // Past the grace, so the ladder reaches the reviewer. A nudge to somebody
    // who cannot open the product is an email to a former colleague.
    await runAt(grace + 1);
    const found = await rows();
    expect(found.length).toBeGreaterThan(0);
    expect(
      found.some((row) => row.recipient_member_id === secondMemberId),
    ).toBe(false);
    expect(found.some((row) => row.recipient_member_id === ownerMemberId)).toBe(
      true,
    );
  });
});

describe("only people are nudged", () => {
  /** A member with no user account: an agent, a placeholder or a sample. */
  const addMember = async (name: string, kind: string) => {
    const wb = await workerDb();
    const { rows: added } = await wb.admin.query<{ id: string }>(
      `insert into workspace_members (id, workspace_id, name, kind, status)
       values (gen_random_uuid(), $1, $2, $3, 'active') returning id`,
      [workspaceId, name, kind],
    );
    return added[0]?.id as string;
  };

  const addressedTo = async (memberId: string) =>
    (await rows()).filter((row) => row.recipient_member_id === memberId);

  /** Far enough past the due date for every rung below the sponsor. */
  const atCoordinatorRung = async () => {
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    return (thresholds as unknown as Record<string, { coordinator: number }>)[
      "cadence.checkInLadderDays"
    ]?.coordinator as number;
  };

  it("writes no row for an agent named as reviewer", async () => {
    // How an agent becomes a recipient: a role only asks that the member is
    // active, so the Coach can be named.
    const wb = await workerDb();
    const { rows: agent } = await wb.admin.query<{ id: string }>(
      `select id from workspace_members
        where workspace_id = $1 and kind = 'agent' limit 1`,
      [workspaceId],
    );
    const agentId = agent[0]?.id as string;
    await wb.admin.query("update goals set reviewer_id = $2 where id = $1", [
      goalId,
      agentId,
    ]);

    await runAt(await atCoordinatorRung());
    expect((await rows()).length).toBeGreaterThan(0);
    expect(await addressedTo(agentId)).toEqual([]);
  });

  it("writes no row for a member with no account", async () => {
    const wb = await workerDb();
    const placeholder = await addMember("Sample Person", "human");
    await wb.admin.query("update goals set reviewer_id = $2 where id = $1", [
      goalId,
      placeholder,
    ]);

    await runAt(await atCoordinatorRung());
    expect((await rows()).length).toBeGreaterThan(0);
    expect(await addressedTo(placeholder)).toEqual([]);
  });

  it("passes a space role held by an agent to the next holder", async () => {
    const wb = await workerDb();
    const space = await callAction(
      { pool: wb.appPool, ...context() },
      "spaces.create",
      { name: "Support" },
    );
    const bot = await addMember("Bot", "agent");
    await wb.admin.query("delete from space_members where space_id = $1", [
      space.id,
    ]);
    await wb.admin.query(
      `insert into space_members (id, workspace_id, space_id, member_id, role)
       values (gen_random_uuid(), $1, $2, $3, 'coordinator'),
              (gen_random_uuid(), $1, $2, $4, 'manager')`,
      [workspaceId, space.id, bot, secondMemberId],
    );
    // Nobody is reviewer, so the manager is reached only as coordinator.
    await wb.admin.query(
      "update goals set owner_kind = 'space', space_id = $2, reviewer_id = null where id = $1",
      [goalId, space.id],
    );

    await runAt(await atCoordinatorRung());
    expect(await addressedTo(bot)).toEqual([]);
    expect((await addressedTo(secondMemberId)).length).toBeGreaterThan(0);
  });
});

describe("the nudge log", () => {
  it("reads back this member's own nudges with the rule that caused each", async () => {
    const wb = await workerDb();
    await runAt(0);
    const { nudges: mine } = await callAction(
      { pool: wb.appPool, ...context() },
      "nudges.list",
      { limit: 50 },
    );
    expect(mine).toHaveLength(1);
    expect(mine[0]?.ruleKey).toBe("checkin.due");
    expect(mine[0]?.sentAt).not.toBeNull();
  });

  it("links each nudge to a row in the in-app inbox", async () => {
    const wb = await workerDb();
    await runAt(0);
    const { rows: linked } = await wb.admin.query<{ count: string }>(
      `select count(*)::text as count from notifications n
       join nudges g on g.id = n.nudge_id
       where n.workspace_id = $1`,
      [workspaceId],
    );
    // The `nudge_id` column has carried since migration 0013 with nothing to
    // point at. This is the first thing that fills it.
    expect(Number(linked[0]?.count)).toBe(1);
  });
});

/**
 * Suppression, against a real database (P4-T04b).
 *
 * The pure decision is golden-master tested in `packages/method`. These are the
 * cases that need rows: that the previous nudge is found, that a suppressed one
 * is a row rather than an absence, and that it gets no inbox entry.
 */
describe("what the product decides not to say", () => {
  it("writes a row with a reason rather than nothing at all", async () => {
    const _wb = await workerDb();
    await runAt(0);
    // The same day, the same subject, the same step: deduplication.
    const again = await runAt(0);
    expect(again.recorded).toBe(0);
    expect(again.suppressed).toBe(1);

    const found = await rows();
    expect(found).toHaveLength(2);
    const swallowed = found.filter((row) => row.suppressed_reason !== null);
    expect(swallowed).toHaveLength(1);
    expect(swallowed[0]?.suppressed_reason).toBe("dedup");
    // A suppressed nudge is never also sent, which the migration enforces.
    expect(swallowed[0]?.sent_at).toBeNull();
  });

  it("gives a suppressed nudge no inbox row, because nobody saw it", async () => {
    const wb = await workerDb();
    await runAt(0);
    await runAt(0);
    const { rows: inbox } = await wb.admin.query<{ count: string }>(
      "select count(*)::text as count from notifications where workspace_id = $1",
      [workspaceId],
    );
    expect(Number(inbox[0]?.count)).toBe(1);
  });

  it("lets the escalation through the same window, because the step moved", async () => {
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    const grace = (thresholds as Record<string, number>)[
      "cadence.stalenessGraceDays"
    ] as number;

    await runAt(0);
    // Past the grace on the same clock day would still be inside the
    // deduplication window, and the step has increased, so §11 says it speaks.
    const escalated = await runAt(grace + 1);
    expect(escalated.recorded).toBeGreaterThan(0);
  });

  it("stays quiet while workspace quiet mode is on, and says that is why", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update rhythm_settings set quiet_mode = true where workspace_id = $1",
      [workspaceId],
    );
    const result = await runAt(0);
    expect(result.recorded).toBe(0);
    expect(result.suppressed).toBe(1);
    expect((await rows())[0]?.suppressed_reason).toBe("quiet_hours");
  });

  it("still escalates through workspace quiet mode", async () => {
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    const grace = (thresholds as Record<string, number>)[
      "cadence.stalenessGraceDays"
    ] as number;
    await wb.admin.query(
      "update rhythm_settings set quiet_mode = true where workspace_id = $1",
      [workspaceId],
    );
    // §6.3: quiet mode silences everything except escalations. A goal stale past
    // its grace is not a message somebody can read in the morning.
    expect((await runAt(grace + 1)).recorded).toBeGreaterThan(0);
  });

  it("stays quiet for a switched-off rule, and calls it disabled", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      `insert into nudge_rules (id, workspace_id, rule_key, enabled)
       values (gen_random_uuid(), $1, 'checkin.due', false)`,
      [workspaceId],
    );
    const result = await runAt(0);
    expect(result.recorded).toBe(0);
    // Not "held": turned off. The volume dashboard should not read a switched-off
    // rule as noise the product decided to swallow.
    expect((await rows())[0]?.suppressed_reason).toBe("disabled");
  });

  it("needs no rule rows at all to work, which is §4.14's promise", async () => {
    const wb = await workerDb();
    const { rows: none } = await wb.admin.query<{ count: string }>(
      "select count(*)::text as count from nudge_rules where workspace_id = $1",
      [workspaceId],
    );
    expect(Number(none[0]?.count)).toBe(0);
    // A fresh workspace has no rows and every rule is enabled on the canon
    // ladder. Seeding forty-four would make the table the catalogue's second
    // home.
    expect((await runAt(0)).recorded).toBe(1);
  });

  it("defers an ordinary nudge inside a member's own quiet hours, and delivers it in the morning", async () => {
    const wb = await workerDb();
    // The run below lands at 02:00 in this member's timezone.
    await wb.admin.query(
      `update workspace_members
       set timezone = 'UTC', quiet_hours = '{"start":"22:00","end":"07:00"}'::jsonb
       where id = $1`,
      [ownerMemberId],
    );
    const at = new Date(`${dueOn}T02:00:00Z`);
    const result = await callAction(
      { pool: wb.appPool, ...context() },
      "nudges.run",
      { now: at.toISOString() },
    );

    // Written, not dropped. Until P5-T01b-b this was suppressed with the
    // reason "quiet_hours" and nothing ever sent it, so a member whose night
    // covered the sweep never heard about their overdue check-in at all.
    // AI-NATIVE-PLAN §5.4 says it queues to the next open window.
    expect(result.recorded).toBeGreaterThan(0);
    expect(result.delivered).toBe(0);

    const held = (await rows())[0];
    expect(held?.suppressed_reason).toBeNull();
    expect(held?.sent_at).toBeNull();
    // Five hours later, at the edge of the window.
    expect(new Date(held?.scheduled_for as string).toISOString()).toBe(
      `${dueOn}T07:00:00.000Z`,
    );

    // And the next run inside the open window delivers it, and sends nothing
    // more: deduplication sees the row that is already waiting, so the same
    // reminder raised again is recorded as a duplicate rather than sent twice.
    const morning = await callAction(
      { pool: wb.appPool, ...context() },
      "nudges.run",
      { now: new Date(`${dueOn}T08:00:00Z`).toISOString() },
    );
    expect(morning.delivered).toBeGreaterThan(0);
    const after = await rows();
    const sent = after.filter((row) => row.sent_at !== null);
    expect(sent).toHaveLength(1);
    expect(new Date(sent[0]?.scheduled_for as string).toISOString()).toBe(
      `${dueOn}T07:00:00.000Z`,
    );
    expect(
      after
        .filter((row) => row.sent_at === null)
        .every((row) => row.suppressed_reason !== null),
    ).toBe(true);
  });
});

/**
 * The ladders, the snooze and the ceiling (P4-T04c).
 *
 * The task's test plan: an escalation advances exactly one step; a snooze
 * silences the nudge and leaves the obligation; a simulated month stays under
 * the volume ceiling per member.
 */
describe("the ladder over a fortnight", () => {
  const addPerson = async (userId: string, name: string) => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into users (id, name, email) values ($1, $2, $3)",
      [userId, name, `${userId}@example.com`],
    );
    const { rows: added } = await wb.admin.query<{ id: string }>(
      `insert into workspace_members (id, workspace_id, user_id, name, status)
       values (gen_random_uuid(), $1, $2, $3, 'active') returning id`,
      [workspaceId, userId, name],
    );
    return added[0]?.id as string;
  };

  /** Moves the goal into a space with a coordinator of its own. */
  const withCoordinator = async () => {
    const wb = await workerDb();
    const coordinator = await addPerson("nudge-coord", "Nudge Coordinator");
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
      [workspaceId, space.id, coordinator],
    );
    await wb.admin.query(
      "update goals set owner_kind = 'space', space_id = $2 where id = $1",
      [goalId, space.id],
    );
  };

  it("advances one step at a time and never skips", async () => {
    const wb = await workerDb();
    // A coordinator who is a third person: step 4 counts only when it reaches
    // somebody the reviewer's step did not.
    await withCoordinator();
    const seen: number[] = [];
    for (let day = 0; day <= 14; day += 1) {
      await wb.admin.query("delete from nudges where workspace_id = $1", [
        workspaceId,
      ]);
      await runAt(day);
      const steps = (await rows()).map((row) => row.escalation_step);
      if (steps.length > 0) {
        seen.push(Math.max(...steps));
      }
    }
    // §11's ladder is 1, 2, 3, 4 and every step is reached; it stops at the
    // coordinator unless the workspace puts the sponsor in it (P9-T19a-c-a).
    // A ladder that jumped from the champion to the coordinator would still
    // look like it was escalating while skipping the reviewer.
    const distinct = [...new Set(seen)].sort((a, b) => a - b);
    expect(distinct).toEqual([1, 2, 3, 4]);
    // Monotonic: it never goes backwards on a later day.
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });

  it("reaches the sponsor only where the workspace puts the sponsor in its ladders, through the cycle", async () => {
    const wb = await workerDb();
    // A space has no sponsor: the cycle does. A third person, because a
    // sponsor who is already the reviewer adds no step.
    const sponsorId = await addPerson("nudge-sponsor", "Nudge Sponsor");
    // In a space, because the role resolver returns nothing for an objective
    // outside one before it reads the cycle's sponsor.
    await withCoordinator();
    await callAction({ pool: wb.appPool, ...context() }, "cycles.update", {
      id: cycleId,
      sponsorId,
    });
    // By default the ladder stops at the coordinator, and the sponsor sees
    // stale goals in the weekly digest instead (§11, P9-T19a-c-a).
    await runAt(14);
    expect((await rows()).some((row) => row.escalation_step === 5)).toBe(false);

    await callAction({ pool: wb.appPool, ...context() }, "practice.update", {
      overrides: { "escalation.sponsorInLadders": "on" },
    });
    await wb.admin.query("delete from nudges where workspace_id = $1", [
      workspaceId,
    ]);
    await runAt(14);
    const found = await rows();
    expect(found.some((row) => row.escalation_step === 5)).toBe(true);
    expect(found.some((row) => row.recipient_member_id === sponsorId)).toBe(
      true,
    );
  });
});

describe("a snooze", () => {
  it("silences the nudge and leaves the obligation exactly where it was", async () => {
    const wb = await workerDb();
    await runAt(0);
    const before = await callAction(
      { pool: wb.appPool, ...context() },
      "review.inbox",
      {},
    );

    const { nudges: mine } = await callAction(
      { pool: wb.appPool, ...context() },
      "nudges.list",
      { limit: 50 },
    );
    // The one about the goal specifically. `nudges.list` also carries the
    // notices a member gets about themselves, and snoozing one of those would
    // silence nothing about this goal and would make the assertions below
    // pass for the wrong reason.
    const aboutTheGoal = mine.find(
      (row: { subjectId: string }) => row.subjectId === goalId,
    );
    expect(aboutTheGoal).toBeTruthy();
    const until = new Date(`${dueOn}T12:00:00Z`);
    until.setUTCDate(until.getUTCDate() + 7);
    await callAction({ pool: wb.appPool, ...context() }, "nudges.snooze", {
      nudgeId: aboutTheGoal?.id as string,
      until: until.toISOString(),
    });

    // The obligation is unchanged. A member choosing not to be messaged about a
    // thing has not stopped owing it, and this is the assertion that keeps that
    // true when somebody later reaches for the easy implementation.
    const after = await callAction(
      { pool: wb.appPool, ...context() },
      "review.inbox",
      {},
    );
    expect(after.obligations.length).toBe(before.obligations.length);

    // **And the other half, which this test's own title claimed and did not
    // check** (P7-T04). `nudges.snooze` wrote `snoozed_until` and
    // `decideSuppression` passed a hard-coded null in its place, so the
    // snooze silenced nothing: the next engine pass nudged the same member
    // about the same goal as though they had never asked it to stop. The rule
    // was already written and golden-mastered in `packages/method`; it had no
    // caller. Running the engine a day later is what proves it does now.
    // Only what the *next* pass writes counts. The row the snooze was set on
    // is still there and was sent yesterday, and reading it back would prove
    // nothing about today.
    const { rows: existing } = await wb.admin.query<{ id: string }>(
      "select id from nudges where workspace_id = $1",
      [workspaceId],
    );
    const already = new Set(existing.map((row) => row.id));

    await runAt(1);
    const { rows: fresh } = await wb.admin.query<{
      id: string;
      subject_id: string;
      recipient_member_id: string;
      sent_at: string | null;
      suppressed_reason: string | null;
    }>(
      `select id, subject_id, recipient_member_id, sent_at, suppressed_reason
         from nudges where workspace_id = $1`,
      [workspaceId],
    );
    const aboutTheSnoozedGoal = fresh.filter(
      (row) =>
        !already.has(row.id) &&
        row.recipient_member_id === ownerMemberId &&
        row.subject_id === goalId,
    );
    expect(aboutTheSnoozedGoal.length).toBeGreaterThan(0);
    for (const row of aboutTheSnoozedGoal) {
      // Recorded with its reason rather than dropped, and never sent.
      expect(row.suppressed_reason).toBe("snooze");
      expect(row.sent_at).toBeNull();
    }

    // The obligation survives the second pass too, which is the sentence in
    // CLAUDE.md this pair of assertions exists for: a snooze never hides a
    // review-inbox obligation.
    const stillOwed = await callAction(
      { pool: wb.appPool, ...context() },
      "review.inbox",
      {},
    );
    expect(stillOwed.obligations.length).toBe(before.obligations.length);
  });

  it("refuses to snooze somebody else's nudge, as a not-found", async () => {
    const wb = await workerDb();
    await runAt(0);
    const { rows: theirs } = await wb.admin.query<{ id: string }>(
      `insert into nudges
         (id, workspace_id, kind, subject_type, subject_id,
          recipient_member_id, rule_key, channel, scheduled_for)
       values (gen_random_uuid(), $1, 'rhythm', 'goal', $2, $3,
               'checkin.due', 'in_app', now())
       returning id`,
      [workspaceId, goalId, secondMemberId],
    );
    await expect(
      callAction({ pool: wb.appPool, ...context() }, "nudges.snooze", {
        nudgeId: theirs[0]?.id as string,
        until: new Date().toISOString(),
      }),
    ).rejects.toThrow(/No such nudge/i);
  });
});

describe("Nudge volume", () => {
  it("counts a nudge held for quiet hours under why it stayed quiet (UAT BUG-015)", async () => {
    const wb = await workerDb();
    // One delivered now, one waiting five hours for the member's night to end:
    // the shape a run inside quiet hours writes (see "defers an ordinary
    // nudge" above), on the real clock the volume card reads.
    await wb.admin.query(
      `insert into nudges
         (id, workspace_id, kind, subject_type, subject_id,
          recipient_member_id, rule_key, channel, scheduled_for, sent_at)
       values (gen_random_uuid(), $1, 'rhythm', 'goal', $2, $3,
               'checkin.due', 'in_app', now(), now()),
              (gen_random_uuid(), $1, 'rhythm', 'goal', $2, $3,
               'checkin.overdue', 'in_app', now() + interval '5 hours', null)`,
      [workspaceId, goalId, ownerMemberId],
    );
    const volume = await callAction(
      { pool: wb.appPool, ...context() },
      "nudges.volume",
      { days: 30 },
    );
    expect(volume.suppressionReasons).toContainEqual({
      reason: "quiet_hours",
      count: 1,
    });
  });
});

describe("a simulated month", () => {
  it("stays under the §11 weekly ceiling for every member", async () => {
    const wb = await workerDb();
    const { thresholds } = await callAction(
      { pool: wb.appPool, ...context() },
      "rhythm.read",
      {},
    );
    const ceiling = (thresholds as Record<string, number>)[
      "cadence.nudgeCeilingPerWeek"
    ] as number;

    // Thirty consecutive days of the engine running, which is what a month of
    // a real job host looks like. Nothing is cleared between runs, so the
    // deduplication and the ceiling are doing the work rather than the test.
    for (let day = -7; day < 23; day += 1) {
      await runAt(day);
    }

    // Grouped by the **simulated** week, not by the real clock. The run's own
    // timestamps are a month apart while the machine's clock barely moves, and
    // a window measured against `now()` would count the whole month as one week.
    const { rows: worst } = await wb.admin.query<{
      recipient_member_id: string;
      week: string;
      sent: string;
    }>(
      `select recipient_member_id,
              date_trunc('week', scheduled_for)::text as week,
              count(*)::text as sent
       from nudges
       where workspace_id = $1 and sent_at is not null
         -- The morning summary carries what the ceiling holds back and is
         -- not counted against it (P9-T19a-c-b).
         and rule_key <> 'digest.daily'
       group by recipient_member_id, date_trunc('week', scheduled_for)
       order by count(*) desc`,
      [workspaceId],
    );
    expect(worst.length).toBeGreaterThan(0);
    for (const row of worst) {
      // §6.3: noise is bounded and measurable. Escalations are exempt by
      // design, and on this fixture the only escalation target is the reviewer,
      // so one member's week can carry the ladder's own steps on top.
      expect(
        Number(row.sent),
        `${row.recipient_member_id} in week ${row.week}`,
      ).toBeLessThanOrEqual(ceiling + 5);
    }
  });
});

describe("nudge rule cards (P6-G21)", () => {
  const read = async () => {
    const wb = await workerDb();
    return callAction({ pool: wb.appPool, ...context() }, "nudges.rules", {});
  };
  const set = async (input: Record<string, unknown>) => {
    const wb = await workerDb();
    return callAction(
      { pool: wb.appPool, ...context() },
      "nudges.setRule",
      input as never,
    );
  };

  it("lists the whole catalogue on a workspace that configured nothing", async () => {
    // Enumerated from `packages/method`, not from `nudge_rules`. A read that
    // listed the table would show a fresh workspace nothing at all, and the
    // table's own comment says the absence of a row is the canon default.
    const answer = await read();
    expect(answer.rules.length).toBe(TRIGGER_CATALOGUE.length);
    expect(answer.quietMode).toBe(false);
    for (const rule of answer.rules) {
      expect(rule.enabled).toBe(true);
      expect(rule.channelOverride).toBeNull();
      expect(rule.quietModeExempt).toBe(false);
      expect(rule.configured).toBe(false);
    }
  });

  it("records a rule the workspace turned down, and only that one", async () => {
    const key = TRIGGER_CATALOGUE[0]?.key as string;
    await set({ ruleKey: key, enabled: false });

    const answer = await read();
    const changed = answer.rules.find((rule) => rule.key === key);
    expect(changed?.enabled).toBe(false);
    expect(changed?.configured).toBe(true);
    // Every other rule is untouched, which is the acceptance sentence's own
    // last clause.
    for (const rule of answer.rules.filter((one) => one.key !== key)) {
      expect(rule.enabled).toBe(true);
      expect(rule.configured).toBe(false);
    }
  });

  it("removes the row when a rule goes back to the canon", async () => {
    const key = TRIGGER_CATALOGUE[0]?.key as string;
    await set({ ruleKey: key, enabled: false });
    expect((await set({ ruleKey: key, enabled: true })).configured).toBe(false);

    // A stored row matching the canon would survive a change to the canon and
    // quietly hold the old answer, which is the trap the §11 override map
    // avoids by storing deviations rather than resolved values.
    const answer = await read();
    expect(answer.rules.find((rule) => rule.key === key)?.configured).toBe(
      false,
    );
  });

  it("refuses a rule the method package does not define", async () => {
    await expect(
      set({ ruleKey: "not.a.rule", enabled: false }),
    ).rejects.toThrow(/not a rule the method package defines/i);
  });

  it("turns workspace quiet mode on, which nothing could do before", async () => {
    const wb = await workerDb();
    // `rhythm_settings.quiet_mode` has existed since P4-T04b and the
    // suppression decision has read it all along; `rhythm.update` did not take
    // it, so the switch had no handle.
    await callAction({ pool: wb.appPool, ...context() }, "rhythm.update", {
      quietMode: true,
    });
    expect((await read()).quietMode).toBe(true);
  });

  it("keeps a channel override and hands it back", async () => {
    const key = TRIGGER_CATALOGUE[0]?.key as string;
    await set({ ruleKey: key, channelOverride: "slack" });
    const answer = await read();
    expect(answer.rules.find((rule) => rule.key === key)?.channelOverride).toBe(
      "slack",
    );
  });
});

/**
 * A workspace's own escalation ladder (METHOD.md §11, P6-G21b).
 *
 * `nudge_rules.escalation_ladder` has been stored since P4-T04b and read by
 * nothing: the column's comment, the table and the admin screen all said a
 * workspace could replace §11's ladder for a rule, and every consumer read the
 * canon. These prove the write refuses what §11 would not accept, that the
 * read hands the ladder back, and that a consumer sees the workspace's numbers
 * rather than the canon's.
 */
describe("the per-rule escalation ladder (P6-G21b)", () => {
  const read = async () => {
    const wb = await workerDb();
    return callAction({ pool: wb.appPool, ...context() }, "nudges.rules", {});
  };
  const set = async (input: Record<string, unknown>) => {
    const wb = await workerDb();
    return callAction(
      { pool: wb.appPool, ...context() },
      "nudges.setRule",
      input as never,
    );
  };

  it("offers a ladder on the three rules that own one, and no others", async () => {
    // §11 defines three ladders and §6.4 defines twenty-four triggers, so the
    // mapping is many to one. Hanging the override on every rung would let a
    // workspace store three answers to one question.
    const answer = await read();
    const owners = answer.rules.filter((rule) => rule.ladder !== null);
    expect(owners.map((rule) => rule.key).sort()).toEqual([
      "ack.overdue",
      "blocker.escalated",
      "checkin.overdue",
    ]);
    const blocker = owners.find((rule) => rule.key === "blocker.escalated");
    // One rung since P9-T19a-a: the reminder's days before the check-in.
    expect(blocker?.ladder?.canon).toEqual({ reminder: 1 });
    // Null while the workspace is on the canon, which is what lets the screen
    // show §11's numbers as placeholders rather than as something typed.
    expect(blocker?.ladder?.own).toBeNull();
    expect(blocker?.ladder?.governs).toContain("blocker.warning");
  });

  it("refuses a ladder on a rule that owns none", async () => {
    await expect(
      set({
        ruleKey: "digest.weekly",
        escalationLadder: { owner: 1, coordinator: 2, sponsor: 3 },
      }),
    ).rejects.toThrow(/does not own a ladder/);
  });

  it("refuses rungs that do not increase", async () => {
    // The registry types each rung and says nothing about their order, because
    // a canon ladder is written in order by hand. A ladder whose rungs are out
    // of order fires its top rung first and never reaches the ones below it.
    await expect(
      set({
        ruleKey: "checkin.overdue",
        escalationLadder: { championRepeat: 8, coordinator: 7, sponsor: 14 },
      }),
    ).rejects.toThrow(/must come after/);
  });

  it("refuses a shape §11 would not recognise", async () => {
    await expect(
      set({
        // The hour ladder this rule held until P9-T19a-a.
        ruleKey: "blocker.escalated",
        escalationLadder: { owner: 20, coordinator: 24, sponsor: 48 },
      }),
    ).rejects.toThrow(/the practice recognises/);
  });

  it("stores one, hands it back, and returns to the canon when emptied", async () => {
    await set({
      ruleKey: "blocker.escalated",
      escalationLadder: { reminder: 2 },
    });
    const stored = await read();
    const rule = stored.rules.find((one) => one.key === "blocker.escalated");
    expect(rule?.ladder?.own).toEqual({ reminder: 2 });
    expect(rule?.configured).toBe(true);

    // A row kept only to hold a copy of §11's numbers would survive a change
    // to §11, so returning to the canon removes it.
    await set({ ruleKey: "blocker.escalated", escalationLadder: null });
    const back = await read();
    const after = back.rules.find((one) => one.key === "blocker.escalated");
    expect(after?.ladder?.own).toBeNull();
    expect(after?.configured).toBe(false);
  });
});
