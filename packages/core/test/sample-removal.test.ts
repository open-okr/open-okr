import { workerDb } from "@openokr/test-support/db";
import { beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { buildDemoWorkspace } from "../src/demo/builder.ts";
import { richTextFromPlainText } from "../src/rich-text/from-text.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * Removing the sample company (docs/design/sample-data-removal.md §5).
 *
 * Each test loads the sample the way the setup wizard does, with the ledger
 * on, and then reads or removes it as the founder.
 */

const OWNER = "sample-owner";

let workspaceId: string;

const ctx = async (userId = OWNER, extra: Record<string, unknown> = {}) => {
  const wb = await workerDb();
  return {
    pool: wb.appPool,
    workspaceId,
    actor: { kind: "human" as const, userId },
    ...extra,
  };
};

const ledger = async (where = "") => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    load_id: string;
    subject_type: string;
    subject_id: string;
    removed_at: Date | null;
  }>(
    `select load_id, subject_type, subject_id, removed_at from sample_records
      where workspace_id = $1 ${where} order by created_at, subject_type`,
    [workspaceId],
  );
  return rows;
};

const load = async (recordSample = true) => {
  const wb = await workerDb();
  return buildDemoWorkspace({
    pool: wb.appPool,
    workspaceId,
    adminUserId: OWNER,
    recordSample,
  });
};

const preview = async () =>
  callAction(await ctx(), "workspace.sampleRemovalPreview", {});

const remove = async (
  counts?: Awaited<ReturnType<typeof preview>>,
  userId = OWNER,
  extra: Record<string, unknown> = {},
) => {
  const plan = counts ?? (await preview());
  return callAction(await ctx(userId, extra), "workspace.removeSample", {
    expected: { removed: plan.removed, realRowsRemoved: plan.realRowsRemoved },
  });
};

const founderMemberId = async (): Promise<string> => {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{ id: string }>(
    `select id from workspace_members
      where workspace_id = $1 and user_id = $2 and deleted_at is null`,
    [workspaceId, OWNER],
  );
  if (!rows[0]) {
    throw new Error("No founder.");
  }
  return rows[0].id;
};

/** A sample goal in the current quarter, and a sample person. */
const sampleFacts = async () => {
  const wb = await workerDb();
  const cycle = await callAction(await ctx(), "cycles.current", {
    mode: "quarterly",
  });
  if (!cycle) {
    throw new Error("No current cycle.");
  }
  const { rows } = await wb.admin.query<{ id: string }>(
    `select g.id from goals g
       join sample_records r on r.subject_id = g.id and r.subject_type = 'goal'
      where g.workspace_id = $1 and g.cycle_id = $2 and g.deleted_at is null
      order by g.created_at limit 1`,
    [workspaceId, cycle.id],
  );
  const members = await ledger("and subject_type = 'member'");
  const lastQuarter = await ledger("and subject_type = 'cycle'");
  return {
    cycleId: cycle.id,
    sampleGoalId: rows[0]?.id as string,
    sampleMemberId: members[0]?.subject_id as string,
    lastQuarterId: lastQuarter[0]?.subject_id as string,
  };
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3)",
    [OWNER, "Sample Owner", "sample-owner@example.com"],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Sample Owner",
  });
  workspaceId = provisioned.workspaceId;
});

describe("the sample ledger", () => {
  it("records every root of a wizard load under one load id", async () => {
    await load();
    const rows = await ledger();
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
  });

  it("records nothing for an operator seed (Q5)", async () => {
    await load(false);
    expect(await ledger()).toHaveLength(0);
    const plan = await preview();
    expect(plan.loadIds).toEqual([]);
  });
});

describe("removing the sample company", () => {
  it("soft-deletes every root in one step, closes the ledger and writes one audit row", async () => {
    const wb = await workerDb();
    await load();
    const plan = await preview();
    expect(plan.removed.members).toBe(7);
    expect(plan.removed.goals).toBeGreaterThan(0);
    expect(plan.realRowsRemoved).toEqual({
      keyResults: 0,
      checkIns: 0,
      comments: 0,
      kpiReadings: 0,
    });
    expect(plan.frameKept).toBe(true);

    await remove(plan);

    const open = await ledger("and removed_at is null");
    expect(open).toHaveLength(0);
    const company = await callAction(await ctx(), "goals.list", {
      includeClosed: true,
      level: "company",
    });
    expect(company.goals).toHaveLength(0);
    const { rows: liveSample } = await wb.admin.query(
      `select m.id from workspace_members m
         join sample_records r on r.subject_id = m.id
        where m.workspace_id = $1 and m.deleted_at is null`,
      [workspaceId],
    );
    expect(liveSample).toHaveLength(0);
    const { rows: audit } = await wb.admin.query<{ payload: unknown }>(
      `select payload from audit_events
        where workspace_id = $1 and action = 'workspace.sampleRemoved'`,
      [workspaceId],
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.payload).toMatchObject({
      removed: { members: 7 },
      keptContainers: [],
    });
    const { rows: activity } = await wb.admin.query(
      `select id from activities
        where workspace_id = $1 and kind = 'workspace.sample_removed'`,
      [workspaceId],
    );
    expect(activity).toHaveLength(1);
    // The founder is never sample (S3).
    expect(await founderMemberId()).toBeTruthy();
  });

  it("keeps real goals: clears a sample parent, keeps a sample cycle holding one, and passes a sample owner's goal to the remover", async () => {
    const wb = await workerDb();
    await load();
    const facts = await sampleFacts();
    const founder = await founderMemberId();

    const aligned = await callAction(await ctx(), "goals.create", {
      title: "Ship the onboarding rewrite",
      cycleId: facts.cycleId,
      level: "company",
      ownerKind: "workspace",
      championId: founder,
      parentGoalId: facts.sampleGoalId,
      weight: 1,
    });
    const inLastQuarter = await callAction(await ctx(), "goals.create", {
      title: "Close the books on time",
      cycleId: facts.lastQuarterId,
      level: "company",
      ownerKind: "workspace",
      championId: founder,
      weight: 1,
    });
    const ownedBySample = await callAction(await ctx(), "goals.create", {
      title: "Hire two engineers",
      cycleId: facts.cycleId,
      level: "company",
      ownerKind: "workspace",
      championId: facts.sampleMemberId,
      reviewerId: founder,
      weight: 1,
    });

    const plan = await preview();
    expect(plan.pointersCleared.parentLinks).toBe(1);
    expect(plan.pointersCleared.owners).toBe(1);
    expect(plan.keptContainers.map((kept) => kept.id)).toContain(
      facts.lastQuarterId,
    );

    const done = await remove(plan);
    expect(done.keptContainers.map((kept) => kept.id)).toContain(
      facts.lastQuarterId,
    );

    const { rows } = await wb.admin.query<{
      id: string;
      parent_goal_id: string | null;
      champion_id: string;
      deleted_at: Date | null;
    }>(
      "select id, parent_goal_id, champion_id, deleted_at from goals where id = any($1)",
      [[aligned.id, inLastQuarter.id, ownedBySample.id]],
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(aligned.id)?.deleted_at).toBeNull();
    expect(byId.get(aligned.id)?.parent_goal_id).toBeNull();
    expect(byId.get(inLastQuarter.id)?.deleted_at).toBeNull();
    expect(byId.get(ownedBySample.id)?.champion_id).toBe(founder);

    const { rows: cycle } = await wb.admin.query<{ deleted_at: Date | null }>(
      "select deleted_at from cycles where id = $1",
      [facts.lastQuarterId],
    );
    expect(cycle[0]?.deleted_at).toBeNull();
    const { rows: audit } = await wb.admin.query<{ payload: unknown }>(
      `select payload from audit_events
        where workspace_id = $1 and action = 'workspace.sampleRemoved'`,
      [workspaceId],
    );
    expect(audit[0]?.payload).toMatchObject({
      keptContainers: [facts.lastQuarterId],
    });
  });

  // A space is where people put their work, so any of it keeps the space: a
  // removed space takes its tasks, initiatives and sessions off every screen.
  it.each([
    [
      "task",
      async (spaceId: string) => {
        await callAction(await ctx(), "tasks.create", {
          spaceId,
          title: "Call the first ten customers",
        });
      },
    ],
    [
      "initiative",
      async (spaceId: string) => {
        await callAction(await ctx(), "initiatives.create", {
          spaceId,
          title: "Customer calls",
          ownerId: await founderMemberId(),
        });
      },
    ],
    [
      "session",
      async (spaceId: string) => {
        await callAction(await ctx(), "sessions.create", {
          spaceId,
          kind: "weekly",
          title: "Our own weekly",
          scheduledFor: "2027-01-04T09:00:00.000Z",
          facilitatorId: await founderMemberId(),
        });
      },
    ],
  ] as const)(
    "keeps a sample space that holds a real %s",
    async (_kind, work) => {
      const wb = await workerDb();
      await load();
      const spaces = await ledger("and subject_type = 'space'");
      const spaceId = spaces[0]?.subject_id as string;
      await work(spaceId);

      const plan = await preview();
      expect(plan.keptContainers.map((container) => container.id)).toEqual([
        spaceId,
      ]);
      expect(plan.removed.spaces).toBe(spaces.length - 1);

      await remove(plan);
      const { rows } = await wb.admin.query<{ deleted_at: Date | null }>(
        "select deleted_at from spaces where id = $1",
        [spaceId],
      );
      expect(rows[0]?.deleted_at).toBeNull();
    },
  );

  it("counts a real comment on a sample goal before removing it with the goal", async () => {
    await load();
    const facts = await sampleFacts();
    await callAction(await ctx(), "comments.create", {
      subjectType: "goal",
      subjectId: facts.sampleGoalId,
      body: richTextFromPlainText("Is this still the plan?"),
    });

    const plan = await preview();
    expect(plan.realRowsRemoved.comments).toBe(1);
    const done = await remove(plan);
    expect(done.realRowsRemoved.comments).toBe(1);
  });

  it("refuses a stale confirmation with conflict and removes nothing", async () => {
    await load();
    const facts = await sampleFacts();
    const stale = await preview();
    await callAction(await ctx(), "comments.create", {
      subjectType: "goal",
      subjectId: facts.sampleGoalId,
      body: richTextFromPlainText("Written after the preview."),
    });

    await expect(remove(stale)).rejects.toMatchObject({ code: "conflict" });
    expect(await ledger("and removed_at is not null")).toHaveLength(0);
  });

  it("refuses while a sample person can sign in, and names them", async () => {
    const wb = await workerDb();
    await load();
    const facts = await sampleFacts();
    await wb.admin.query(
      "insert into users (id, name, email) values ($1, $2, $3)",
      ["persona", "Persona", "persona@northwind.example"],
    );
    await wb.admin.query(
      "update workspace_members set user_id = 'persona' where id = $1",
      [facts.sampleMemberId],
    );
    const { rows } = await wb.admin.query<{ name: string }>(
      "select name from workspace_members where id = $1",
      [facts.sampleMemberId],
    );

    const plan = await preview();
    expect(plan.blockedBy.map((member) => member.name)).toEqual([
      rows[0]?.name,
    ]);
    await expect(remove(plan)).rejects.toThrow(rows[0]?.name ?? "");
    expect(await ledger("and removed_at is not null")).toHaveLength(0);
  });

  it("refuses a member without full access, a token and an agent surface", async () => {
    const wb = await workerDb();
    await load();
    const plan = await preview();

    const email = "plain@example.com";
    await wb.admin.query(
      "insert into users (id, name, email) values ($1, $2, $3)",
      ["plain", "Plain Member", email],
    );
    const link = await callAction(
      await ctx(),
      "invitations.createPersonalLink",
      { email },
    );
    await callAction(await ctx("plain"), "invitations.acceptLink", {
      token: link.token,
    });

    await expect(remove(plan, "plain")).rejects.toBeTruthy();
    await expect(remove(plan, OWNER, { channel: "api" })).rejects.toMatchObject(
      { code: "forbidden" },
    );
    await expect(remove(plan, OWNER, { channel: "mcp" })).rejects.toMatchObject(
      { code: "forbidden" },
    );
    expect(await ledger("and removed_at is not null")).toHaveLength(0);
  });

  it("records a new load when the sample is loaded again after removal", async () => {
    await load();
    const first = (await ledger())[0]?.load_id;
    await remove();
    const rebuilt = await load();
    expect(rebuilt.alreadySeeded).toBe(false);
    const open = await ledger("and removed_at is null");
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((row) => row.load_id !== first)).toBe(true);
  });

  it("loads again after the founder's row moved in the table (the directory has no order)", async () => {
    await load();
    await remove();
    // An update writes a new row version, so the founder is no longer the
    // first row a bare select returns. The agents are.
    const wb = await workerDb();
    await wb.admin.query(
      "update workspace_members set title = 'Founder', updated_at = now() where id = $1",
      [await founderMemberId()],
    );
    const rebuilt = await load();
    expect(rebuilt.alreadySeeded).toBe(false);
    const cycles = await wb.admin.query<{ sponsor_id: string | null }>(
      `select sponsor_id from cycles
        where workspace_id = $1 and deleted_at is null and sponsor_id is not null`,
      [workspaceId],
    );
    expect(cycles.rows.length).toBeGreaterThan(0);
    expect(cycles.rows.every((row) => row.sponsor_id === null)).toBe(false);
    const sponsors = await wb.admin.query<{ kind: string }>(
      `select m.kind from cycles c join workspace_members m on m.id = c.sponsor_id
        where c.workspace_id = $1 and c.deleted_at is null`,
      [workspaceId],
    );
    expect(sponsors.rows.every((row) => row.kind === "human")).toBe(true);
  });

  it("builds nothing and records nothing when loaded twice without a removal", async () => {
    await load();
    const before = await ledger();
    const again = await load();
    expect(again.alreadySeeded).toBe(true);
    expect(await ledger()).toHaveLength(before.length);
  });

  it("creates nothing when the loading user has no active member", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update workspace_members set status = 'suspended' where workspace_id = $1 and user_id = $2",
      [workspaceId, OWNER],
    );
    // Refused before anything is written: the access check no longer finds
    // the workspace for a member who is not active.
    await expect(load()).rejects.toThrow("No such workspace.");
    expect(await ledger()).toHaveLength(0);
    const { rows } = await wb.admin.query<{ n: string }>(
      "select count(*) n from workspace_members where workspace_id = $1 and user_id is null and kind = 'human'",
      [workspaceId],
    );
    expect(Number(rows[0]?.n)).toBe(0);
  });
});
