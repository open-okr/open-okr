/**
 * Notification and subscription actions (TECHNICAL-PLAN §4.10, §4.11,
 * P2-T06). The in-app inbox: list, mark read, snooze. Settings: read and
 * update the member's own routing. Subscriptions: a self-service toggle,
 * which is what "mute" means here — canceling the subscription, the same
 * primitive `reconcileMentions` uses to remove one on edit.
 */
import {
  activeOnly,
  activities,
  checkIns,
  cycles,
  goals,
  initiatives,
  kpis,
  NOTIFICATION_REASONS,
  notifications,
  nudges,
  okrSessions,
  spaces,
  subscriptionLists,
  subscriptions,
  tasks,
  type WorkspaceTx,
  withWorkspace,
  workspaceMembers,
} from "@openokr/db";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { renderActivity } from "../activities/renderers.ts";
import { resolveRhythm } from "../cycles/rhythm.ts";
import { readRhythmRow, workspaceTimeZone } from "../cycles/service.ts";
import { subjectAddress } from "../ids/address.ts";
import { claimDueBatches } from "../notifications/drain.ts";
import { roleHolders } from "../notifications/recipients.ts";
import {
  getOrCreateNotificationSettings,
  updateNotificationSettings,
} from "../notifications/settings.ts";
import {
  cancelSubscription,
  ensureSubscriptionList,
  resumeSubscription,
  subscribeMember,
} from "../notifications/subscriptions.ts";
import { readerMaySeeSubject } from "../notifications/visibility.ts";
import { dormantMembersInTx } from "../nudges/dormant.ts";
import { OperationError, type OperationTx } from "../operations/operation.ts";
import { resolveMemberLanguage } from "../settings/member-language.ts";
import { defineReadAction, defineWriteAction } from "./define.ts";
import { wallClock } from "./wall-clock.ts";

/**
 * One inbox row (screen S-03, P6-G07a).
 *
 * **The reason enum came from the table, not from a copy of it.** It listed
 * four of the six until P6-G07a: `review` and `check_in` were added to
 * `NOTIFICATION_REASONS` at P3-T07 and P4-T04 and never reached this schema,
 * so the OpenAPI document and the command line described an inbox that could
 * not contain a reviewer's obligation or a nudge. Nothing validated the output,
 * which is why it went unnoticed, and a client that did validate would have
 * rejected the two reasons that matter most.
 */
const notificationRow = z.object({
  id: z.uuid(),
  reason: z.enum(NOTIFICATION_REASONS),
  channel: z.string(),
  readAt: z.string().nullable(),
  snoozedUntil: z.string().nullable(),
  createdAt: z.string(),
  /**
   * What this row is about, so it can be grouped and linked.
   *
   * Null only on a row written before migration 0074, where the activity's own
   * subject is the fallback and there is nothing to fall back to when the
   * producer wrote no activity either.
   */
  subjectType: z.string().nullable(),
  subjectId: z.string().nullable(),
  /**
   * The subject's own title or name, so a group heading can say which goal it
   * is rather than only that it is a goal. Null for a subject type with no
   * title of its own, such as a check-in, and for one that no longer exists.
   */
  subjectTitle: z.string().nullable(),
  /**
   * What happened, in the activity renderer's words: the same sentence the
   * feed shows, so the inbox and the feed can never describe one event
   * differently. Null for a nudge, which has no activity behind it.
   */
  rendered: z.string().nullable(),
  /** Who did it, for a row with an activity whose actor is a member. */
  actorName: z.string().nullable(),
  /**
   * The rule a proactive message cites (UIUX-PLAN §3: "Every proactive
   * message shows its rule"). Null for everything that is not a nudge.
   */
  ruleKey: z.string().nullable(),
  /**
   * Whether the reader still holds a live subscription to this subject, so the
   * row can offer mute without the screen guessing. False when the subject is
   * one nothing subscribes to, such as an invitation or a role change.
   */
  watching: z.boolean(),
});

/** The page the screen draws, and the ceiling the read will not go above. */
const INBOX_PAGE_SIZE = 50;

/** The member behind an activity, joined under its own name. */
const actors = alias(workspaceMembers, "actors");

/**
 * The acting member, or null when the caller is not one.
 *
 * The inbox is addressed to a member, so a caller with no member row has no
 * inbox rather than an empty one. Returning null and letting each action decide
 * keeps the read answering `[]` where it always did, so nothing that already
 * calls it changes behaviour.
 */
async function actingMember(
  tx: OperationTx,
  workspaceId: string,
  userId: string | undefined,
): Promise<string | null> {
  if (!userId) {
    return null;
  }
  const [member] = await tx
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .limit(1);
  return member?.id ?? null;
}

export const listNotifications = defineReadAction({
  name: "notifications.list",
  summary: "The signed-in member's own inbox.",
  input: z.object({
    unreadOnly: z.boolean().optional(),
    /** One reason, for §3's reason filter. Absent means every reason. */
    reason: z.enum(NOTIFICATION_REASONS).optional(),
    cursor: z.object({ createdAt: z.string(), id: z.uuid() }).optional(),
  }),
  output: z.array(notificationRow),
  access: ACCESS_LEVELS.view,
  page: { cursorFrom: ["createdAt", "id"] },
  async handler(context, input) {
    const db = drizzle(context.pool);
    const locale = await resolveMemberLanguage(context);
    return withWorkspace(db, context.workspaceId, async (rawTx) => {
      const tx = rawTx as OperationTx;
      const memberId = await actingMember(
        tx,
        context.workspaceId,
        context.actor.userId,
      );
      if (!memberId) {
        return [];
      }

      const now = new Date();
      const conditions = [
        eq(notifications.recipientMemberId, memberId),
        or(
          isNull(notifications.snoozedUntil),
          lte(notifications.snoozedUntil, now),
        ),
      ];
      if (input.unreadOnly) {
        conditions.push(isNull(notifications.readAt));
      }
      if (input.reason) {
        conditions.push(eq(notifications.reason, input.reason));
      }
      if (input.cursor) {
        // Keyset rather than an offset, and the id breaks the tie: two
        // notifications written in the same millisecond are ordinary in a
        // fan-out, and an offset page would show one of them twice.
        const at = new Date(input.cursor.createdAt);
        conditions.push(
          or(
            lt(notifications.createdAt, at),
            and(
              eq(notifications.createdAt, at),
              lt(notifications.id, input.cursor.id),
            ),
          ) as never,
        );
      }

      const rows = await tx
        .select({
          id: notifications.id,
          reason: notifications.reason,
          channel: notifications.channel,
          readAt: notifications.readAt,
          snoozedUntil: notifications.snoozedUntil,
          createdAt: notifications.createdAt,
          // Coalesced in that order: the row's own subject where it has one,
          // then the activity behind it for a row written before migration
          // 0074, then the nudge's. Left joins, because a row can have none.
          ownSubjectType: notifications.subjectType,
          ownSubjectId: notifications.subjectId,
          activityKind: activities.kind,
          activityPayload: activities.payload,
          actorName: actors.name,
          activitySubjectType: activities.subjectType,
          activitySubjectId: activities.subjectId,
          ruleKey: nudges.ruleKey,
          nudgeSubjectType: nudges.subjectType,
          nudgeSubjectId: nudges.subjectId,
        })
        .from(notifications)
        .leftJoin(activities, eq(activities.id, notifications.activityId))
        .leftJoin(actors, eq(actors.id, activities.actorMemberId))
        .leftJoin(nudges, eq(nudges.id, notifications.nudgeId))
        .where(
          activeOnly(
            notifications,
            eq(notifications.workspaceId, context.workspaceId),
            and(...conditions),
          ),
        )
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(INBOX_PAGE_SIZE);

      // The subjects this reader is watching, in one query rather than one per
      // row. Only the subjects on this page, so a member watching a thousand
      // things pays for the fifty in front of them.
      const watched = await watchedSubjects(
        tx,
        context.workspaceId,
        memberId,
        rows.map((row) => ({
          subjectType:
            row.ownSubjectType ??
            row.activitySubjectType ??
            row.nudgeSubjectType,
          subjectId:
            row.ownSubjectId ?? row.activitySubjectId ?? row.nudgeSubjectId,
        })),
      );

      const visible: z.infer<typeof notificationRow>[] = [];
      for (const row of rows) {
        const subjectType =
          row.ownSubjectType ??
          row.activitySubjectType ??
          row.nudgeSubjectType ??
          null;
        const subjectId =
          row.ownSubjectId ??
          row.activitySubjectId ??
          row.nudgeSubjectId ??
          null;
        if (
          !(await readerMaySeeSubject(
            tx,
            context.workspaceId,
            memberId,
            subjectType,
            subjectId,
          ))
        ) {
          continue;
        }
        visible.push({
          id: row.id,
          reason: row.reason,
          channel: row.channel,
          readAt: row.readAt?.toISOString() ?? null,
          snoozedUntil: row.snoozedUntil?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
          subjectType,
          subjectId,
          subjectTitle: null,
          rendered: row.activityKind
            ? renderActivity(
                row.activityKind,
                row.activityPayload ?? {},
                locale,
                memberId,
              )
            : null,
          actorName: row.actorName ?? null,
          ruleKey: row.ruleKey ?? null,
          watching:
            subjectType !== null &&
            subjectId !== null &&
            watched.has(`${subjectType}:${subjectId}`),
        });
      }
      // Titled after the access filter, so a subject the reader cannot see
      // never has its title read, let alone returned.
      const titles = await subjectTitles(tx, context.workspaceId, visible);
      return visible.map((row) => ({
        ...row,
        subjectTitle: titles.get(`${row.subjectType}:${row.subjectId}`) ?? null,
      }));
    });
  },
});

/**
 * Where each titled subject type keeps its title. A type missing here has no
 * title of its own and its rows carry null.
 */
const TITLE_SOURCES = {
  goal: {
    table: goals,
    id: goals.id,
    ws: goals.workspaceId,
    title: goals.title,
  },
  initiative: {
    table: initiatives,
    id: initiatives.id,
    ws: initiatives.workspaceId,
    title: initiatives.title,
  },
  task: {
    table: tasks,
    id: tasks.id,
    ws: tasks.workspaceId,
    title: tasks.title,
  },
  kpi: { table: kpis, id: kpis.id, ws: kpis.workspaceId, title: kpis.title },
  space: {
    table: spaces,
    id: spaces.id,
    ws: spaces.workspaceId,
    title: spaces.name,
  },
  cycle: {
    table: cycles,
    id: cycles.id,
    ws: cycles.workspaceId,
    title: cycles.name,
  },
  session: {
    table: okrSessions,
    id: okrSessions.id,
    ws: okrSessions.workspaceId,
    title: okrSessions.title,
  },
} as const;

/** One query per subject type on the page, keyed `type:id`. */
async function subjectTitles(
  tx: OperationTx,
  workspaceId: string,
  rows: readonly { subjectType: string | null; subjectId: string | null }[],
): Promise<ReadonlyMap<string, string>> {
  const idsByType = new Map<keyof typeof TITLE_SOURCES, Set<string>>();
  for (const row of rows) {
    if (!row.subjectType || !row.subjectId) {
      continue;
    }
    if (!(row.subjectType in TITLE_SOURCES)) {
      continue;
    }
    const type = row.subjectType as keyof typeof TITLE_SOURCES;
    const held = idsByType.get(type) ?? new Set<string>();
    held.add(row.subjectId);
    idsByType.set(type, held);
  }
  const titles = new Map<string, string>();
  // A check-in has no title of its own, so its group is named after the
  // objective it is about: "1 day after publication" under a bare
  // "Check-in" said nothing about which one (usability review N5).
  const checkInIds = [
    ...new Set(
      rows.flatMap((row) =>
        row.subjectType === "check_in" && row.subjectId ? [row.subjectId] : [],
      ),
    ),
  ];
  if (checkInIds.length > 0) {
    const found = await tx
      .select({ id: checkIns.id, title: goals.title })
      .from(checkIns)
      .innerJoin(goals, eq(goals.id, checkIns.subjectId))
      .where(
        activeOnly(
          checkIns,
          eq(checkIns.workspaceId, workspaceId),
          inArray(checkIns.id, checkInIds),
        ),
      );
    for (const one of found) {
      titles.set(`check_in:${one.id}`, one.title);
    }
  }
  for (const [type, ids] of idsByType) {
    const source = TITLE_SOURCES[type];
    const found = await tx
      .select({ id: source.id, title: source.title })
      .from(source.table)
      .where(and(eq(source.ws, workspaceId), inArray(source.id, [...ids])));
    for (const one of found) {
      titles.set(`${type}:${one.id}`, one.title);
    }
  }
  return titles;
}

/**
 * Which of these subjects the member holds a live subscription to.
 *
 * One query for the page. A canceled subscription is not one: `mute` cancels
 * rather than deletes, so the row has to read the flag and not merely the
 * row's existence.
 */
async function watchedSubjects(
  tx: OperationTx,
  workspaceId: string,
  memberId: string,
  subjects: readonly {
    subjectType: string | null;
    subjectId: string | null;
  }[],
): Promise<ReadonlySet<string>> {
  const pairs = subjects.filter(
    (subject): subject is { subjectType: string; subjectId: string } =>
      subject.subjectType !== null && subject.subjectId !== null,
  );
  if (pairs.length === 0) {
    return new Set();
  }
  const rows = await tx
    .select({
      subjectType: subscriptionLists.subjectType,
      subjectId: subscriptionLists.subjectId,
    })
    .from(subscriptions)
    .innerJoin(
      subscriptionLists,
      eq(subscriptionLists.id, subscriptions.listId),
    )
    .where(
      activeOnly(
        subscriptions,
        eq(subscriptions.workspaceId, workspaceId),
        eq(subscriptions.memberId, memberId),
        eq(subscriptions.canceled, false),
      ),
    );
  const held = new Set(
    rows.map((row) => `${row.subjectType}:${row.subjectId}`),
  );
  return new Set(
    pairs
      .map((subject) => `${subject.subjectType}:${subject.subjectId}`)
      .filter((key) => held.has(key)),
  );
}

/**
 * The number on the Inbox item in the sidebar (UIUX-PLAN §3, S-03, P6-G07a).
 *
 * Unread and not snoozed, which is the same set the screen's default view
 * lists, so the badge and the list cannot disagree. Snoozed rows are excluded
 * on purpose: a snooze that left the badge standing would be a snooze that did
 * nothing the reader asked for.
 *
 * **Not access-scoped, and it says so rather than pretending.** A count is a
 * number, not a subject, and scoping it would mean running the getter over
 * every unread row on every page load to decide a digit. What it can overstate
 * by is the rows whose subject the reader has since lost access to, which the
 * screen then does not list. The alternative is a badge that costs a page of
 * access checks on every navigation in the product.
 */
export const unreadNotificationCount = defineReadAction({
  name: "notifications.unreadCount",
  summary: "How many unread, unsnoozed notifications the member has.",
  input: z.object({}),
  output: z.object({ unread: z.number().int() }),
  access: ACCESS_LEVELS.view,
  async handler(context) {
    const db = drizzle(context.pool);
    return withWorkspace(db, context.workspaceId, async (rawTx) => {
      const tx = rawTx as OperationTx;
      const memberId = await actingMember(
        tx,
        context.workspaceId,
        context.actor.userId,
      );
      if (!memberId) {
        return { unread: 0 };
      }
      const now = new Date();
      const [row] = await tx
        .select({ unread: count() })
        .from(notifications)
        .where(
          activeOnly(
            notifications,
            eq(notifications.workspaceId, context.workspaceId),
            eq(notifications.recipientMemberId, memberId),
            isNull(notifications.readAt),
            or(
              isNull(notifications.snoozedUntil),
              lte(notifications.snoozedUntil, now),
            ) as never,
          ),
        );
      return { unread: Number(row?.unread ?? 0) };
    });
  },
});

/**
 * How many notifications the member has under each filter Activity offers:
 * every one, the unread ones, and one count per reason (usability review I1).
 *
 * Counted over every unsnoozed row, as the badge is, rather than over the
 * one page of 50 the list returns: counting the page said "50" beside a
 * badge of 257 (D1). It shares the badge's one overstatement, rows whose
 * subject the reader has since lost access to.
 */
export const notificationReasonCounts = defineReadAction({
  name: "notifications.reasonCounts",
  summary:
    "How many unsnoozed notifications the member has in all, unread, and per reason.",
  input: z.object({}),
  output: z.object({
    total: z.number().int(),
    unread: z.number().int(),
    byReason: z.record(z.string(), z.number().int()),
  }),
  access: ACCESS_LEVELS.view,
  async handler(context) {
    const db = drizzle(context.pool);
    return withWorkspace(db, context.workspaceId, async (rawTx) => {
      const tx = rawTx as OperationTx;
      const memberId = await actingMember(
        tx,
        context.workspaceId,
        context.actor.userId,
      );
      if (!memberId) {
        return { total: 0, unread: 0, byReason: {} };
      }
      const now = new Date();
      const rows = await tx
        .select({
          reason: notifications.reason,
          all: count(),
          unread: sql<number>`count(*) filter (where ${notifications.readAt} is null)`,
        })
        .from(notifications)
        .where(
          activeOnly(
            notifications,
            eq(notifications.workspaceId, context.workspaceId),
            eq(notifications.recipientMemberId, memberId),
            or(
              isNull(notifications.snoozedUntil),
              lte(notifications.snoozedUntil, now),
            ) as never,
          ),
        )
        .groupBy(notifications.reason);
      const byReason: Record<string, number> = {};
      let total = 0;
      let unread = 0;
      for (const row of rows) {
        byReason[row.reason] = Number(row.all);
        total += Number(row.all);
        unread += Number(row.unread);
      }
      return { total, unread, byReason };
    });
  },
});

export const markNotificationRead = defineWriteAction({
  name: "notifications.markRead",
  summary: "Marks one of the signed-in member's own notifications read.",
  input: z.object({ notificationId: z.uuid() }),
  output: z.object({ id: z.uuid() }),
  // A write, so at least edit — every active member holds it on the
  // workspace's own context through workspace_standard.
  access: ACCESS_LEVELS.edit,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId, actor }) {
      if (!actor.memberId) {
        throw new OperationError("not_found", "No such notification.");
      }
      const [updated] = await tx
        .update(notifications)
        .set({ readAt: new Date(), updatedAt: new Date() })
        .where(
          activeOnly(
            notifications,
            eq(notifications.id, input.notificationId),
            eq(notifications.workspaceId, workspaceId),
            eq(notifications.recipientMemberId, actor.memberId),
          ),
        )
        .returning({ id: notifications.id });
      if (!updated) {
        throw new OperationError("not_found", "No such notification.");
      }
      return {
        result: { id: updated.id },
        activity: {
          kind: "notification.read",
          subjectType: "notification",
          subjectId: updated.id,
        },
        audit: {
          action: "notifications.markRead",
          targetType: "notification",
          targetId: updated.id,
        },
      };
    },
  }),
});

export const snoozeNotification = defineWriteAction({
  name: "notifications.snooze",
  summary: "Hides one of the signed-in member's own notifications until later.",
  input: z.object({
    notificationId: z.uuid(),
    untilMinutes: z.number().int().positive(),
  }),
  output: z.object({ id: z.uuid(), snoozedUntil: z.string() }),
  // Same reasoning as markNotificationRead above.
  access: ACCESS_LEVELS.edit,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId, actor }) {
      if (!actor.memberId) {
        throw new OperationError("not_found", "No such notification.");
      }
      const snoozedUntil = new Date(
        Date.now() + input.untilMinutes * 60 * 1000,
      );
      const [updated] = await tx
        .update(notifications)
        .set({ snoozedUntil, updatedAt: new Date() })
        .where(
          activeOnly(
            notifications,
            eq(notifications.id, input.notificationId),
            eq(notifications.workspaceId, workspaceId),
            eq(notifications.recipientMemberId, actor.memberId),
          ),
        )
        .returning({ id: notifications.id });
      if (!updated) {
        throw new OperationError("not_found", "No such notification.");
      }
      return {
        result: { id: updated.id, snoozedUntil: snoozedUntil.toISOString() },
        activity: {
          kind: "notification.snoozed",
          subjectType: "notification",
          subjectId: updated.id,
        },
        audit: {
          action: "notifications.snooze",
          targetType: "notification",
          targetId: updated.id,
        },
      };
    },
  }),
});

const settingsOutput = z.object({
  memberId: z.uuid(),
  mentionImmediate: z.boolean(),
  batchWindowMinutes: z.number(),
  dailySummary: z.boolean(),
  dailySummaryTime: z.string(),
  /**
   * A channel per reason, and the primary channel for every reason absent
   * (P6-G08).
   *
   * `notification_settings.routing` has been read by `notifyRecipients` since
   * P2-T06 and there was no way to see it or set it: this schema described four
   * of the row's fields and the routing was not one of them, so the member half
   * of §4.14 was unreachable. The gap audit recorded it under B-06.
   */
  routing: z.record(z.string(), z.string()),
});

/**
 * The settings row as the contract describes it.
 *
 * `NotificationRouting` allows an undefined value per key, because a partial
 * record is what the jsonb column holds and a caller reading a reason that was
 * never set gets undefined. The contract describes what is actually stored, so
 * the undefined entries are dropped here rather than declared as nullable
 * fields nothing ever writes.
 */
function settingsView(
  row: Awaited<ReturnType<typeof getOrCreateNotificationSettings>>,
): z.infer<typeof settingsOutput> {
  const routing: Record<string, string> = {};
  for (const [reason, channel] of Object.entries(row.routing)) {
    if (channel !== undefined) {
      routing[reason] = channel;
    }
  }
  return {
    memberId: row.memberId,
    mentionImmediate: row.mentionImmediate,
    batchWindowMinutes: row.batchWindowMinutes,
    dailySummary: row.dailySummary,
    dailySummaryTime: row.dailySummaryTime,
    routing,
  };
}

export const getNotificationSettings = defineReadAction({
  name: "notifications.getSettings",
  summary: "The signed-in member's own notification settings.",
  input: z.object({}),
  output: settingsOutput.extend({
    /**
     * Idle days while mail and chat are held for dormancy (METHOD.md §11),
     * null otherwise.
     */
    mailPausedDays: z.number().int().nullable(),
  }),
  access: ACCESS_LEVELS.view,
  async handler(context) {
    const db = drizzle(context.pool);
    return withWorkspace(db, context.workspaceId, async (tx) => {
      const userId = context.actor.userId;
      if (!userId) {
        throw new OperationError("not_found", "No such member.");
      }
      const [member] = await tx
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          activeOnly(
            workspaceMembers,
            eq(workspaceMembers.workspaceId, context.workspaceId),
            eq(workspaceMembers.userId, userId),
          ),
        )
        .limit(1);
      if (!member) {
        throw new OperationError("not_found", "No such member.");
      }
      const dormant = await dormantMembersInTx(tx, {
        workspaceId: context.workspaceId,
        now: new Date(),
        timeZone: await workspaceTimeZone(tx, context.workspaceId),
        thresholds: resolveRhythm(await readRhythmRow(tx, context.workspaceId))
          .thresholds,
        memberIds: [member.id],
      });
      return {
        ...settingsView(
          await getOrCreateNotificationSettings(
            tx,
            context.workspaceId,
            member.id,
          ),
        ),
        mailPausedDays: dormant.get(member.id) ?? null,
      };
    });
  },
});

export const updateOwnNotificationSettings = defineWriteAction({
  name: "notifications.updateSettings",
  summary: "Updates the signed-in member's own notification settings.",
  input: z.object({
    mentionImmediate: z.boolean().optional(),
    // Bounded, where this was any positive integer. A window of a million
    // minutes is a member who never hears from the product again, and the
    // registry's own schema is where that bound is written (P6-G08).
    batchWindowMinutes: z.number().int().min(1).max(1440).optional(),
    dailySummary: z.boolean().optional(),
    dailySummaryTime: wallClock.optional(),
    /**
     * The whole map, not one entry (P6-G08).
     *
     * `notification_settings.routing` has been read by `notifyRecipients` on
     * every fan-out since P2-T06 and nothing could write it: this input
     * described four of the row's fields and the routing was not one of them,
     * so per-reason routing was storage with no way in. A reason absent from
     * the map falls back to the member's primary channel, so removing an
     * override means sending a map without that key; a per-entry patch would
     * need a second verb to delete one, and the map is six keys at most.
     */
    // `partialRecord`, not `record`. In Zod 4 a record keyed by an enum is
    // exhaustive: it demands an entry for all six reasons, which is exactly
    // the map §4.14 says not to store, because a reason absent is what "follow
    // my primary channel" means. Caught by the test that stores two overrides.
    routing: z
      .partialRecord(
        z.enum(NOTIFICATION_REASONS),
        z.enum(["app", "email", "slack", "teams", "whatsapp", "telegram"]),
      )
      .optional(),
  }),
  output: settingsOutput,
  // A write, so at least edit — same reasoning as markNotificationRead above.
  access: ACCESS_LEVELS.edit,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId, actor }) {
      if (!actor.memberId) {
        throw new OperationError("forbidden", "No member to update.");
      }
      const updated = await updateNotificationSettings(tx, {
        workspaceId,
        memberId: actor.memberId,
        ...input,
      });
      return {
        result: settingsView(updated),
        activity: {
          kind: "notification_settings.updated",
          subjectType: "workspace_member",
          subjectId: actor.memberId,
        },
        audit: {
          action: "notifications.updateSettings",
          targetType: "workspace_member",
          targetId: actor.memberId,
        },
      };
    },
  }),
});

/**
 * Whether the reader is watching one subject, and why (S-03, P6-G07b).
 *
 * **`subscriptions.toggle` had no read beside it.** It shipped at P2-T06 and
 * could subscribe or unsubscribe, and nothing could answer "am I watching
 * this", so a control for it could only be a button that guessed its own
 * state. That is why no page had one.
 *
 * **The reason is the half worth reading.** A member added because they were
 * mentioned, and a member added because they are the reviewer, are both
 * watching, and only one of them chose to be. A control that says "watching"
 * and nothing else invites somebody to turn off an obligation without knowing
 * it was one.
 *
 * A subject nobody has ever subscribed to has no list, which is not an error:
 * nobody is watching it, and saying so is the answer.
 */
export const readSubscription = defineReadAction({
  name: "subscriptions.read",
  summary:
    "Whether the signed-in member is watching a subject, why, and how many others are.",
  input: z.object({
    subjectType: z.string().min(1),
    subjectId: subjectAddress(),
  }),
  output: z.object({
    watching: z.boolean(),
    /** Why they were subscribed, or null when they are not. */
    reason: z.enum(NOTIFICATION_REASONS).nullable(),
    /** Everybody on the list, including the reader. */
    watchers: z.number().int(),
    /** Whether the list sends to the whole space rather than to a list. */
    everyone: z.boolean(),
  }),
  access: ACCESS_LEVELS.view,
  async handler(context, input) {
    const db = drizzle(context.pool);
    return withWorkspace(db, context.workspaceId, async (rawTx) => {
      const tx = rawTx as OperationTx;
      const memberId = await actingMember(
        tx,
        context.workspaceId,
        context.actor.userId,
      );
      if (!memberId) {
        throw new OperationError("not_found", "No such subject.");
      }

      // The same visibility check the inbox makes. A subject the reader may
      // not see answers not-found rather than confirming it exists.
      const visible = await readerMaySeeSubject(
        tx,
        context.workspaceId,
        memberId,
        input.subjectType,
        input.subjectId,
      );
      if (!visible) {
        throw new OperationError("not_found", "No such subject.");
      }

      const [list] = await tx
        .select({
          id: subscriptionLists.id,
          sendToEveryone: subscriptionLists.sendToEveryone,
        })
        .from(subscriptionLists)
        .where(
          activeOnly(
            subscriptionLists,
            eq(subscriptionLists.workspaceId, context.workspaceId),
            eq(subscriptionLists.subjectType, input.subjectType),
            eq(subscriptionLists.subjectId, input.subjectId),
          ),
        )
        .limit(1);

      // A goal's champion and reviewer hear about it without pressing Watch
      // (UAT BUG-007), so the control has to say they are watching until they
      // turn it off. \`roleHolders\` already leaves out who has.
      const byRole = (
        await roleHolders(
          tx,
          {
            workspaceId: context.workspaceId,
            subjectType: input.subjectType,
            subjectId: input.subjectId,
          },
          list?.id ?? null,
          [],
        )
      ).some((holder) => holder.memberId === memberId);

      if (!list) {
        // No list is not a missing row to repair: it means nobody has ever
        // subscribed, which is a complete answer.
        return {
          watching: byRole,
          reason: byRole ? ("joined" as const) : null,
          watchers: byRole ? 1 : 0,
          everyone: false,
        };
      }

      const rows = await tx
        .select({
          memberId: subscriptions.memberId,
          reason: subscriptions.reason,
        })
        .from(subscriptions)
        .where(
          activeOnly(
            subscriptions,
            eq(subscriptions.workspaceId, context.workspaceId),
            eq(subscriptions.listId, list.id),
            // **Cancelled, not deleted.** Unsubscribing sets `canceled` and
            // keeps the row, so the history of who was ever on a list
            // survives. A read that only asked `activeOnly` counted somebody
            // who had muted the subject as still watching it, which is what
            // the test for turning a watch off found.
            eq(subscriptions.canceled, false),
          ),
        );

      const mine = rows.find((row) => row.memberId === memberId);
      const watching = mine !== undefined || byRole;
      return {
        watching,
        reason: mine?.reason ?? (byRole ? ("joined" as const) : null),
        watchers: rows.length + (mine === undefined && byRole ? 1 : 0),
        everyone: list.sendToEveryone,
      };
    });
  },
});

export const toggleSubscription = defineWriteAction({
  name: "subscriptions.toggle",
  summary: "Subscribes or unsubscribes the signed-in member from a subject.",
  input: z.object({
    subjectType: z.string().min(1),
    subjectId: subjectAddress(),
    subscribe: z.boolean(),
  }),
  output: z.object({ subscribed: z.boolean() }),
  // Same reasoning as markNotificationRead above.
  access: ACCESS_LEVELS.edit,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId, actor }) {
      if (!actor.memberId) {
        throw new OperationError("forbidden", "No member to subscribe.");
      }
      const listId = await ensureSubscriptionList(tx, {
        workspaceId,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
      });
      if (input.subscribe) {
        await subscribeMember(tx, {
          workspaceId,
          listId,
          memberId: actor.memberId,
          reason: "role",
        });
        await resumeSubscription(tx, {
          workspaceId,
          listId,
          memberId: actor.memberId,
        });
      } else {
        // A champion or reviewer may have no row at all and still be told
        // about the goal (UAT BUG-007). Writing the row before cancelling it
        // is what makes "stop telling me" stick for them too.
        await subscribeMember(tx, {
          workspaceId,
          listId,
          memberId: actor.memberId,
          reason: "role",
        });
        await cancelSubscription(tx, {
          workspaceId,
          listId,
          memberId: actor.memberId,
        });
      }
      return {
        result: { subscribed: input.subscribe },
        activity: {
          kind: input.subscribe
            ? "subscription.added"
            : "subscription.canceled",
          subjectType: input.subjectType,
          subjectId: input.subjectId,
        },
        audit: {
          action: "subscriptions.toggle",
          targetType: input.subjectType,
          targetId: input.subjectId,
        },
      };
    },
  }),
});

/**
 * A watcher an import found (P6-T04b).
 *
 * `subscriptions.toggle` subscribes the signed-in member and nobody else,
 * which is right for the product: choosing to follow something is a decision
 * only its owner makes. An import is restoring decisions other people already
 * made, in another system, sometimes years ago, so it needs to name the
 * member. Widening `toggle` with a member id would let anyone sign anyone up
 * to anything, which is the same trade `people.importMember` and `goals
 * .importCheckIn` refused before it.
 *
 * **No legacy key.** A subscription is unique per list and member, so a second
 * run of the same company finds the row already there. There is nothing to
 * recognise it by that the pair does not already say.
 *
 * A placeholder, an agent and a suspended member are silently not subscribed:
 * §7.2 says so and `subscribeMember` enforces it. The result reports which
 * happened, so the import can say how many watchers had nobody to notify
 * rather than claiming it wrote rows it did not.
 */
export const importWatcher = defineWriteAction({
  name: "subscriptions.importWatcher",
  agentSurface: false,
  summary: "Subscribes a member an import found watching something.",
  input: z.object({
    subjectType: z.string().min(1),
    subjectId: z.uuid(),
    /** The member who was watching in the source, not the one importing. */
    memberId: z.uuid(),
    reason: z.enum(NOTIFICATION_REASONS).default("role"),
  }),
  output: z.object({ subscribed: z.boolean() }),
  access: ACCESS_LEVELS.full,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId }) {
      const listId = await ensureSubscriptionList(tx, {
        workspaceId,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
      });
      const before = await countSubscribers(tx, listId, input.memberId);
      await subscribeMember(tx, {
        workspaceId,
        listId,
        memberId: input.memberId,
        reason: input.reason,
      });
      const subscribed =
        before || (await countSubscribers(tx, listId, input.memberId));
      return {
        result: { subscribed },
        activity: {
          kind: "subscription.added",
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          payload: { imported: true, memberId: input.memberId },
        },
        audit: {
          action: "subscriptions.importWatcher",
          targetType: input.subjectType,
          targetId: input.subjectId,
          payload: { memberId: input.memberId },
        },
      };
    },
  }),
});

/** Whether this member already has a live row on this list. Read twice around
 * the write, because `subscribeMember` returns nothing and declining to
 * subscribe a placeholder looks identical to succeeding. */
async function countSubscribers(
  tx: OperationTx,
  listId: string,
  memberId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      activeOnly(
        subscriptions,
        eq(subscriptions.listId, listId),
        eq(subscriptions.memberId, memberId),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Drains the batches whose window has closed (P6-G01b).
 *
 * **Nothing had ever called this path.** P2-T06 coalesced notifications into
 * batches correctly and its own comment said so plainly: "nothing dispatches a
 * `pending` batch or an unsent immediate row yet". Four months later nothing
 * did, so a member who chose a thirty-minute window received nothing rather
 * than one mail every half hour, and `renderDigest` had no caller outside the
 * package barrel. The gap audit recorded it as the second half of B-01.
 *
 * **A write action through the pipeline, not a bare function**, because it
 * changes rows and enqueues side effects and those two have to commit
 * together. The claim and the outbox row land in one transaction, so a crash
 * between them is impossible rather than merely unlikely.
 *
 * The scheduler host calls it per workspace as `system`, the same principal
 * the agent cadences run as. An administrator can call it by hand, which is
 * what makes the drain testable without a clock.
 */
export const drainNotificationBatches = defineWriteAction({
  name: "notifications.drainBatches",
  agentSurface: false,
  summary:
    "Claims every notification batch whose window has closed and enqueues its digest.",
  input: z.object({
    /** Defaults to the moment the request arrives. Overridden by tests. */
    now: z.string().optional(),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  output: z.object({
    claimed: z.number().int(),
    waiting: z.number().int(),
  }),
  access: ACCESS_LEVELS.full,
  operation: (_context, input) => ({
    async execute({ tx, workspaceId }) {
      const now = input.now ? new Date(input.now) : new Date();
      const drained = await claimDueBatches(tx as WorkspaceTx, {
        workspaceId,
        now,
        ...(input.limit ? { limit: input.limit } : {}),
      });
      const result = { claimed: drained.claimed, waiting: drained.waiting };
      // The scheduler calls this all day; an idle run is not an event.
      if (drained.claimed === 0) {
        return { result, unchanged: true };
      }
      return {
        result,
        // The outbox rows the claim produced, written by the pipeline in this
        // same transaction. This is the only way a side effect leaves a write
        // path in this product.
        outbox: drained.outbox,
        activity: {
          kind: "notifications.drained",
          subjectType: "workspace",
          subjectId: workspaceId,
          payload: { claimed: drained.claimed },
        },
        audit: {
          action: "notifications.drainBatches",
          targetType: "workspace",
          targetId: workspaceId,
          payload: { claimed: drained.claimed },
        },
      };
    },
  }),
});
