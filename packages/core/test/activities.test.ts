import { randomUUID } from "node:crypto";
import { type WorkspaceTx, withWorkspace, workspaces } from "@openokr/db";
import { workerDb } from "@openokr/test-support/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  bindGroup,
  ensureContext,
  ensureMemberGroup,
} from "../src/access/contexts.ts";
import { ACCESS_LEVELS } from "../src/access/levels.ts";
import { callAction } from "../src/actions/registry.ts";
import { aggregateFeed, queryFeed } from "../src/activities/feed.ts";
import {
  ACTIVITY_RENDERERS,
  renderActivity,
} from "../src/activities/renderers.ts";
import {
  ensureSubscriptionList,
  subscribeMember,
} from "../src/notifications/subscriptions.ts";
import { runOperation } from "../src/operations/operation.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The typed activity feed engine (P2-T07 test plan, TECHNICAL-PLAN §4.11,
 * screen S-31).
 *
 * An event kind outside the catalogue cannot be persisted, and the whole
 * operation rolls back with it. A member without access to a restricted
 * context sees no activity from it in the workspace feed, while a member
 * with access does. Aggregation collapses consecutive same-actor profile
 * edits into one row, but never a narrative event like a suspension. Feed
 * pagination is stable across pages.
 */

const OWNER = "activity-owner";

let workspaceId: string;
let ownerMemberId: string;

async function withReadTx<T>(fn: (tx: WorkspaceTx) => Promise<T>): Promise<T> {
  const wb = await workerDb();
  return withWorkspace(drizzle(wb.appPool), workspaceId, fn);
}

async function addMember(name: string): Promise<string> {
  const wb = await workerDb();
  const result = await wb.admin.query<{ id: string }>(
    `insert into workspace_members (id, workspace_id, name, kind, status)
     values (gen_random_uuid(), $1, $2, 'human', 'active')
     returning id`,
    [workspaceId, name],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error("insert into workspace_members returned no row");
  }
  return row.id;
}

/**
 * `resourceType` defaults to the untracked "test-aggregate" — safe for
 * plain feed-visibility, since `queryFeed` gates on this context's own
 * stored id directly and never re-resolves by type. The fan-out test below
 * passes "blob" instead, because *that* path goes through
 * `resolveRecipients`'s `getAccessScoped`, whose `SUBJECT_RESOLVERS` map
 * (access/reads.ts) is exhaustive and fail-closed — an unregistered type
 * raises there rather than resolving. "blob" would be the wrong default
 * here, though: `queryFeed`'s own liveness filter specifically checks a
 * `blob` subject against the real `blobs` table, and this helper never
 * creates one, so a "blob"-typed activity would be silently dropped as a
 * dangling reference rather than shown.
 */
async function makeRestrictedActivity(
  resourceId: string,
  grantedMemberId: string,
  resourceType = "test-aggregate",
): Promise<void> {
  const wb = await workerDb();
  await runOperation(
    { pool: wb.appPool },
    {
      action: "test.restricted-activity",
      workspaceId,
      actor: { kind: "human", userId: OWNER },
      async execute({ tx }) {
        const contextId = await ensureContext(tx, {
          workspaceId,
          resourceType,
          resourceId,
        });
        const groupId = await ensureMemberGroup(tx, {
          workspaceId,
          memberId: grantedMemberId,
        });
        await bindGroup(tx, {
          workspaceId,
          groupId,
          contextId,
          level: ACCESS_LEVELS.view,
        });
        return {
          result: undefined,
          activity: {
            kind: "test.restricted-note",
            subjectType: resourceType,
            subjectId: resourceId,
            contextId,
          },
          audit: {
            action: "test.restricted-activity",
            targetType: resourceType,
          },
        };
      },
    },
  );
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $2, $3)",
    [OWNER, "Activity Owner", "activity-owner@example.com"],
  );
  const provisioned = await provisionWorkspaceForUser(wb.appPool, {
    id: OWNER,
    name: "Activity Owner",
  });
  workspaceId = provisioned.workspaceId;
  ownerMemberId = provisioned.memberId;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("an event kind outside the catalogue cannot be persisted", () => {
  it("rejects the whole operation, leaving no activity or audit row behind", async () => {
    const wb = await workerDb();
    const before = await wb.admin.query(
      "select (select count(*) from activities) as a, (select count(*) from audit_events) as b",
    );

    await expect(
      runOperation(
        { pool: wb.appPool },
        {
          action: "test.unregistered-kind",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "not.a.real.kind",
                subjectType: "workspace",
                subjectId: workspaceId,
              },
              audit: {
                action: "test.unregistered-kind",
                targetType: "workspace",
              },
            };
          },
        },
      ),
    ).rejects.toThrow(/not in the activity catalogue/i);

    const after = await wb.admin.query(
      "select (select count(*) from activities) as a, (select count(*) from audit_events) as b",
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });

  it("rejects a registered kind given a payload that does not match its schema", async () => {
    const wb = await workerDb();
    await expect(
      runOperation(
        { pool: wb.appPool },
        {
          action: "test.bad-payload",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "workspace.renamed",
                subjectType: "workspace",
                subjectId: workspaceId,
                payload: { onlyFrom: "not the right shape" },
              },
              audit: { action: "test.bad-payload", targetType: "workspace" },
            };
          },
        },
      ),
    ).rejects.toThrow(/invalid payload/i);
  });

  it("still allows a test.* scaffold kind through, unvalidated", async () => {
    const wb = await workerDb();
    await expect(
      runOperation(
        { pool: wb.appPool },
        {
          action: "test.scaffold-kind",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "test.anything-at-all",
                subjectType: "workspace",
                subjectId: workspaceId,
              },
              audit: { action: "test.scaffold-kind", targetType: "workspace" },
            };
          },
        },
      ),
    ).resolves.toBeUndefined();
  });
});

describe("access-scoped feed visibility", () => {
  it("hides a restricted-context activity from a member without access, and shows it to one with", async () => {
    const withAccess = await addMember("With Access");
    const withoutAccess = await addMember("Without Access");
    await makeRestrictedActivity(randomUUID(), withAccess);

    const visibleTo = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: withAccess }),
    );
    const hiddenFrom = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: withoutAccess }),
    );

    expect(visibleTo.some((item) => item.kind === "test.restricted-note")).toBe(
      true,
    );
    expect(
      hiddenFrom.some((item) => item.kind === "test.restricted-note"),
    ).toBe(false);
  });

  it("keeps a workspace-level activity (no context) visible to every active member", async () => {
    const wb = await workerDb();
    const bystander = await addMember("Bystander");
    await runOperation(
      { pool: wb.appPool },
      {
        action: "workspace.rename",
        workspaceId,
        actor: { kind: "human", userId: OWNER },
        async execute({ tx, workspaceId: wid }) {
          await tx
            .update(workspaces)
            .set({ name: "Renamed" })
            .where(eq(workspaces.id, wid));
          return {
            result: undefined,
            activity: {
              kind: "workspace.renamed",
              subjectType: "workspace",
              subjectId: wid,
              payload: { from: "Old", to: "Renamed" },
            },
            audit: { action: "workspace.rename", targetType: "workspace" },
          };
        },
      },
    );

    const feed = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: bystander }),
    );
    expect(feed.some((item) => item.kind === "workspace.renamed")).toBe(true);
  });
});

describe("aggregation", () => {
  it("collapses five consecutive profile edits by the same actor into one row", async () => {
    const wb = await workerDb();
    for (let i = 0; i < 5; i++) {
      await runOperation(
        { pool: wb.appPool },
        {
          action: "test.profile-edit",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "member.profile_updated",
                subjectType: "workspace_member",
                subjectId: ownerMemberId,
                payload: { name: "Activity Owner" },
              },
              audit: {
                action: "test.profile-edit",
                targetType: "workspace_member",
              },
            };
          },
        },
      );
    }

    const items = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId }),
    );
    const aggregated = aggregateFeed(
      items,
      new Set(["member.profile_updated"]),
    );
    const editRows = aggregated.filter(
      (item) => item.kind === "member.profile_updated",
    );
    expect(editRows).toHaveLength(1);
    expect(editRows[0]?.aggregatedCount).toBe(5);
  });

  it("never collapses a narrative kind, even repeated back to back", async () => {
    const wb = await workerDb();
    const member = await addMember("Flappy");
    for (let i = 0; i < 2; i++) {
      await runOperation(
        { pool: wb.appPool },
        {
          action: "test.suspend-toggle",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "member.suspended",
                subjectType: "workspace_member",
                subjectId: member,
                payload: { name: "Flappy" },
              },
              audit: {
                action: "test.suspend-toggle",
                targetType: "workspace_member",
              },
            };
          },
        },
      );
    }

    const items = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId }),
    );
    // member.suspended is deliberately absent from AGGREGATABLE_KINDS.
    const aggregated = aggregateFeed(
      items,
      new Set(["member.profile_updated"]),
    );
    const suspendRows = aggregated.filter(
      (item) => item.kind === "member.suspended",
    );
    expect(suspendRows).toHaveLength(2);
    expect(suspendRows.every((row) => row.aggregatedCount === 1)).toBe(true);
  });
});

describe("rendering", () => {
  it("says the numbers a payload carries as numbers", () => {
    expect(renderActivity("session.winsNamed", { count: 3 })).toBe(
      "Named 3 wins for the week",
    );
    expect(renderActivity("session.winsNamed", { count: 1 })).toBe(
      "Named one win for the week",
    );
    expect(renderActivity("member.leaveSet", { name: "Mei", count: 0 })).toBe(
      "Mei has no leave marked",
    );
    expect(renderActivity("member.leaveSet", { name: "Mei", count: 2 })).toBe(
      "Mei marked their leave",
    );
    expect(
      renderActivity("channel.templatesSynced", { recorded: 4, withdrawn: 1 }),
    ).toBe("Synced 4 WhatsApp templates, withdrawing 1");
    expect(renderActivity("session.commitmentsSet", { count: 3 })).toBe(
      "Set 3 commitments for this week",
    );
  });

  it("renders each summary family from the catalogue in the reader's language", () => {
    expect(renderActivity("role.assigned", {}, "ms")).toBe(
      "Seorang ahli diberi peranan yang berbeza",
    );
    expect(renderActivity("member.suspended", { name: "Jane Doe" }, "ms")).toBe(
      "Jane Doe telah digantung",
    );
    expect(
      renderActivity("check_in.published", { status: "on_track" }, "ms"),
    ).toBe("Satu kemas kini diterbitkan sebagai di landasan");
    expect(
      renderActivity(
        "comment.created",
        { subjectType: "goal", excerpt: "Hi" },
        "ms",
      ),
    ).toBe("Mengulas pada matlamat: Hi");
    expect(
      renderActivity("goal.created", { title: "Grow", level: "team" }, "ms"),
    ).toBe('Matlamat pasukan "Grow" telah dibuat');
    expect(renderActivity("key_result.removed", { title: "NPS" }, "ms")).toBe(
      'Keputusan utama "NPS" telah dibuang',
    );
    expect(renderActivity("session.winsNamed", { count: 3 }, "ms")).toBe(
      "Menamakan 3 kejayaan untuk minggu ini",
    );
    expect(renderActivity("cycle.created", { name: "Q1" }, "ms")).toBe(
      'Kitaran "Q1" telah dibuat',
    );
    expect(
      renderActivity("webhook.turned_off", { name: "Hook", failures: 4 }, "ms"),
    ).toBe(
      'Webhook "Hook" dimatikan selepas 4 penghantaran gagal berturut-turut',
    );
    expect(
      renderActivity("member.self_deleted", { goals: 2, keyResults: 1 }, "ms"),
    ).toBe(
      "Seorang ahli memadam akaunnya. 2 matlamat dan 1 keputusan utama kini memerlukan pemilik",
    );
  });

  it("keeps the English sentences and user content as written", () => {
    expect(renderActivity("role.assigned", {})).toBe(
      "A member was given a different role",
    );
    expect(renderActivity("check_in.published", { status: "on_track" })).toBe(
      "A check-in was published as on track",
    );
    expect(
      renderActivity("comment.created", { subjectType: "goal", excerpt: "Hi" }),
    ).toBe("Commented on a goal: Hi");
    expect(
      renderActivity("member.self_deleted", { goals: 2, keyResults: 1 }),
    ).toBe(
      "A member deleted their account. 2 goals and 1 key result now need an owner",
    );
    expect(
      renderActivity(
        "comment.created",
        { subjectType: "goal", excerpt: "Halo" },
        "xx",
      ),
    ).toBe("Commented on a goal: Halo");
  });

  it("renders every registered kind in Malay without a missing key", () => {
    for (const kind of Object.keys(ACTIVITY_RENDERERS)) {
      expect(() => renderActivity(kind, {}, "ms"), kind).not.toThrow();
    }
  });

  it("renders a registered kind's payload into a readable sentence", () => {
    expect(renderActivity("member.suspended", { name: "Jane Doe" })).toBe(
      "Jane Doe was suspended",
    );
  });
});

describe("notification fan-out driven from activities", () => {
  it("notifies a subscriber when an operation opts its activity into fan-out", async () => {
    const wb = await workerDb();
    const subscriber = await addMember("Subscriber");
    const fanoutDoc = randomUUID();
    await makeRestrictedActivity(fanoutDoc, subscriber, "blob");

    await runOperation(
      { pool: wb.appPool },
      {
        action: "test.subscribe-and-notify",
        workspaceId,
        actor: { kind: "human", userId: OWNER },
        async execute({ tx }) {
          const listId = await ensureSubscriptionList(tx, {
            workspaceId,
            subjectType: "blob",
            subjectId: fanoutDoc,
          });
          await subscribeMember(tx, {
            workspaceId,
            listId,
            memberId: subscriber,
            reason: "joined",
          });
          return {
            result: undefined,
            activity: {
              kind: "test.fanout-trigger",
              subjectType: "blob",
              subjectId: fanoutDoc,
              notify: true,
            },
            audit: {
              action: "test.subscribe-and-notify",
              targetType: "blob",
            },
          };
        },
      },
    );

    const rows = await wb.admin.query(
      "select count(*)::int as n from notifications where recipient_member_id = $1",
      [subscriber],
    );
    expect(rows.rows[0].n).toBe(1);
  });
});

describe("feed pagination", () => {
  it("does not repeat or skip items across two cursor-based pages", async () => {
    const wb = await workerDb();
    for (let i = 0; i < 5; i++) {
      await runOperation(
        { pool: wb.appPool },
        {
          action: "test.paginate",
          workspaceId,
          actor: { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: undefined,
              activity: {
                kind: "member.updated",
                subjectType: "workspace_member",
                subjectId: ownerMemberId,
                payload: { name: `Update ${i}` },
              },
              audit: {
                action: "test.paginate",
                targetType: "workspace_member",
              },
            };
          },
        },
      );
    }

    const firstPage = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId, limit: 2 }),
    );
    expect(firstPage).toHaveLength(2);
    const last = firstPage[firstPage.length - 1];
    if (!last) {
      throw new Error("expected a first page");
    }
    const secondPage = await withReadTx((tx) =>
      queryFeed(tx, {
        workspaceId,
        memberId: ownerMemberId,
        limit: 2,
        cursor: { at: last.at, id: last.id },
      }),
    );

    const firstIds = new Set(firstPage.map((item) => item.id));
    expect(secondPage.some((item) => firstIds.has(item.id))).toBe(false);
  });
});

describe("the feed at space, goal and profile scope (P6-G11b)", () => {
  const ctx = (userId = OWNER) => ({
    workspaceId,
    actor: { kind: "human" as const, userId },
  });

  /** The default space provisioning made. */
  async function defaultSpace(): Promise<string> {
    const wb = await workerDb();
    const spaces = await callAction(
      { pool: wb.appPool, ...ctx() },
      "spaces.list",
      {},
    );
    return (spaces as Array<{ id: string }>)[0]?.id as string;
  }

  async function aGoal(title: string): Promise<string> {
    const wb = await workerDb();
    const cycle = await callAction(
      { pool: wb.appPool, ...ctx() },
      "cycles.ensureCurrent",
      {},
    );
    const goal = await callAction(
      { pool: wb.appPool, ...ctx() },
      "goals.create",
      {
        title,
        cycleId: cycle.id,
        level: "company",
        ownerKind: "space",
        spaceId: await defaultSpace(),
        championId: ownerMemberId,
        reviewerId: ownerMemberId,
        weight: 1,
      },
    );
    return goal.id;
  }

  it("carries a goal's own key results and not a sibling's", async () => {
    const wb = await workerDb();
    const mine = await aGoal("Land fifty mid-market accounts");
    const sibling = await aGoal("Cut onboarding to a day");

    await callAction({ pool: wb.appPool, ...ctx() }, "goals.addKeyResult", {
      goalId: mine,
      title: "Signed accounts from 10 to 50",
      direction: "increase",
      indicatorType: "lagging",
      baselineValue: 10,
      targetValue: 50,
      weight: 1,
    });

    const feed = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.goalFeed",
      { goalId: mine },
    );

    // A key result resolves to its goal's own context, which is what makes
    // "this goal and everything under it" one context id rather than a list.
    expect(feed.length).toBeGreaterThan(0);
    expect(
      feed.some((row) => row.subjectId === sibling),
      "a sibling goal leaked into this feed",
    ).toBe(false);
  });

  it("carries what a member did, not what was done to them", async () => {
    const wb = await workerDb();
    const other = await addMember("Somebody Else");
    await aGoal("Something the owner did");

    const mine = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.profileFeed",
      { memberId: ownerMemberId },
    );
    expect(mine.length).toBeGreaterThan(0);
    for (const row of mine) {
      expect(row.actorMemberId).toBe(ownerMemberId);
    }

    // The other member has done nothing, though plenty has happened around
    // them. A subject filter would have answered differently.
    const theirs = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.profileFeed",
      { memberId: other },
    );
    expect(theirs).toEqual([]);
  });

  it("refuses a member who is not in this workspace", async () => {
    const wb = await workerDb();
    await expect(
      callAction({ pool: wb.appPool, ...ctx() }, "activities.profileFeed", {
        memberId: "00000000-0000-4000-8000-000000000000",
      }),
    ).rejects.toThrow(/no such member/i);
  });

  it("carries a space's goals, not only the space's own rows", async () => {
    const wb = await workerDb();
    const goalId = await aGoal("Inside the space");

    const feed = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.spaceFeed",
      { spaceId: await defaultSpace() },
    );

    // The point of collecting the contexts: a goal owns its own, so a space
    // feed filtered on the space's context alone would miss every goal in it.
    expect(feed.some((row) => row.subjectId === goalId)).toBe(true);
  });

  it("refuses a space the reader cannot see, rather than answering empty", async () => {
    const wb = await workerDb();
    // An id that is not a space in this workspace. Not-found and empty are
    // different answers: empty says the space exists and is quiet.
    await expect(
      callAction({ pool: wb.appPool, ...ctx() }, "activities.spaceFeed", {
        spaceId: "00000000-0000-4000-8000-000000000000",
      }),
    ).rejects.toThrow();
  });

  it("pages each scope on its own cursor", async () => {
    const wb = await workerDb();
    const goalId = await aGoal("Paged");
    const first = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.goalFeed",
      { goalId },
    );
    expect(first.length).toBeGreaterThan(0);

    const last = first[first.length - 1];
    const next = await callAction(
      { pool: wb.appPool, ...ctx() },
      "activities.goalFeed",
      { goalId, cursor: { at: last?.at as string, id: last?.id as string } },
    );
    // Everything before the oldest row of the first page, which for a goal
    // this young is nothing. What matters is that it does not repeat page one.
    expect(next.some((row) => row.id === first[0]?.id)).toBe(false);
  });
});

/**
 * The feed's live insert, at every scope (S-31, P6-G11c).
 *
 * `workspaceFeedChannel` shipped at P2-T07 and nothing ever published on it,
 * so no feed anywhere moved without a navigation. What is proved here is the
 * producing half: every activity leaves one outbox row addressed to the
 * workspace's channel, inside the write's own transaction. The four scopes
 * share that one channel, and which of them a given event concerns is decided
 * by the stream route, which is proved end to end.
 */
describe("every activity announces that the feed moved", () => {
  it("enqueues one thin event, carrying the actor and nothing else", async () => {
    const wb = await workerDb();
    await wb.admin.query("delete from outbox where topic = $1", ["feed.added"]);

    const subject = randomUUID();
    await runOperation(
      { pool: wb.appPool },
      {
        action: "test.feed",
        workspaceId,
        actor: { kind: "human", userId: OWNER },
        async execute() {
          return {
            result: {},
            activity: {
              kind: "workspace.renamed",
              payload: { from: "Before", to: "After" },
              subjectType: "workspace",
              subjectId: subject,
            },
            audit: { action: "test.feed", targetType: "workspace" },
          };
        },
      },
    );

    const rows = await wb.admin.query<{
      payload: Record<string, unknown>;
      idempotency_key: string;
    }>("select payload, idempotency_key from outbox where topic = $1", [
      "feed.added",
    ]);
    expect(rows.rows).toHaveLength(1);
    const payload = rows.rows[0]?.payload;
    expect(payload?.channel).toBe(`workspace:${workspaceId}:feed`);
    expect(payload?.actorMemberId).toBe(ownerMemberId);
    // No kind, no subject, no space. The route sends a bare ping and the
    // re-read that follows applies the scope filter and can(), so anything
    // more here would be information the browser has no business receiving.
    expect(Object.keys(payload ?? {}).sort()).toEqual([
      "activityId",
      "actorMemberId",
      "channel",
      "workspaceId",
    ]);
    expect(rows.rows[0]?.idempotency_key).toBe(
      `feed.added:${payload?.activityId as string}`,
    );
  });

  it("says nothing for a write that suppressed its dispatch", async () => {
    // An import writes thousands of rows through the pipeline with dispatch
    // suppressed. A thousand pings would make every open feed in the
    // workspace re-render a thousand times and say nothing that one refresh
    // at the end would not. The rows are on the feed either way.
    const wb = await workerDb();
    await wb.admin.query("delete from outbox where topic = $1", ["feed.added"]);

    await runOperation(
      { pool: wb.appPool },
      {
        action: "test.feed",
        workspaceId,
        actor: { kind: "human", userId: OWNER },
        suppressNotifications: true,
        async execute() {
          return {
            result: {},
            activity: {
              kind: "workspace.renamed",
              payload: { from: "Before", to: "After" },
              subjectType: "workspace",
              subjectId: randomUUID(),
            },
            audit: { action: "test.feed", targetType: "workspace" },
          };
        },
      },
    );

    const rows = await wb.admin.query(
      "select id from outbox where topic = $1",
      ["feed.added"],
    );
    expect(rows.rows).toHaveLength(0);
  });

  it("says nothing for a private kind, and the feed never returns it (plan 0.12.0 Q5)", async () => {
    const wb = await workerDb();
    await wb.admin.query("delete from outbox where topic = $1", ["feed.added"]);

    const housekeeping = [
      { kind: "notifications.drained", payload: { claimed: 0 } },
      {
        kind: "blob.reaped",
        payload: { discarded: 0, bytesLeft: 0, olderThanMinutes: 60 },
      },
      { kind: "channel.log_swept", payload: { deleted: 0, retentionDays: 30 } },
    ] as const;
    for (const item of housekeeping) {
      await runOperation(
        { pool: wb.appPool },
        {
          action: "test.feed",
          workspaceId,
          actor: { kind: "system" },
          async execute() {
            return {
              result: {},
              activity: {
                kind: item.kind,
                payload: item.payload,
                subjectType: "workspace",
                subjectId: workspaceId,
              },
              audit: { action: "test.feed", targetType: "workspace" },
            };
          },
        },
      );
    }

    const pings = await wb.admin.query(
      "select id from outbox where topic = $1",
      ["feed.added"],
    );
    expect(pings.rows).toHaveLength(0);

    const feed = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId }),
    );
    for (const item of housekeeping) {
      expect(feed.some((row) => row.kind === item.kind)).toBe(false);
    }
  });

  it("hides a system agent run and keeps one a person started", async () => {
    const wb = await workerDb();
    await wb.admin.query("delete from outbox where topic = $1", ["feed.added"]);

    const completed = (actor: "system" | "human") =>
      runOperation(
        { pool: wb.appPool },
        {
          action: "test.feed",
          workspaceId,
          actor:
            actor === "system"
              ? { kind: "system" }
              : { kind: "human", userId: OWNER },
          async execute() {
            return {
              result: {},
              activity: {
                kind: "agent.run_completed",
                payload: { trigger: actor },
                subjectType: "workspace",
                subjectId: workspaceId,
              },
              audit: { action: "test.feed", targetType: "workspace" },
            };
          },
        },
      );
    await completed("system");
    const afterSystem = await wb.admin.query(
      "select id from outbox where topic = $1",
      ["feed.added"],
    );
    expect(afterSystem.rows).toHaveLength(0);

    await completed("human");
    const afterHuman = await wb.admin.query(
      "select id from outbox where topic = $1",
      ["feed.added"],
    );
    expect(afterHuman.rows).toHaveLength(1);

    const feed = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId }),
    );
    const runs = feed.filter((row) => row.kind === "agent.run_completed");
    expect(runs).toHaveLength(1);
  });

  it("wakes open screens for a system run that did something, and still hides it", async () => {
    const wb = await workerDb();
    await wb.admin.query("delete from outbox where topic = $1", ["feed.added"]);
    await runOperation(
      { pool: wb.appPool },
      {
        action: "test.feed",
        workspaceId,
        actor: { kind: "system" },
        async execute() {
          return {
            result: {},
            activity: {
              kind: "agent.run_completed",
              payload: { recorded: 1 },
              subjectType: "workspace",
              subjectId: workspaceId,
              wakesScreens: true,
            },
            audit: { action: "test.feed", targetType: "workspace" },
          };
        },
      },
    );
    const pings = await wb.admin.query(
      "select id from outbox where topic = $1",
      ["feed.added"],
    );
    expect(pings.rows).toHaveLength(1);
    const feed = await withReadTx((tx) =>
      queryFeed(tx, { workspaceId, memberId: ownerMemberId }),
    );
    expect(feed.some((row) => row.kind === "agent.run_completed")).toBe(false);
  });
});
