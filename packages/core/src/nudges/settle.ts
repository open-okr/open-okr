/**
 * What an answered check-in period does to its reminders (release 0.11.1 Q10).
 *
 * A publication that answers the period marks every `checkin.*` reminder about
 * the objective as acted on and reads its inbox items, for every recipient. The
 * obligation is met, not postponed, so snoozes and the review inbox are left
 * alone. No activity row is written for the other recipients: somebody else
 * publishing must not make them look active (agents.md §15.2).
 */
import {
  activeOnly,
  goals,
  notifications,
  nudges,
  type WorkspaceTx,
} from "@openokr/db";
import { and, eq, inArray, isNotNull, isNull, like } from "drizzle-orm";
import { daysPastDue } from "../cadence/service.ts";
import { workspaceTimeZone } from "../cycles/service.ts";

export async function settleCheckInRemindersInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly goalId: string;
    readonly now: Date;
  },
): Promise<void> {
  await actOn(
    tx,
    input,
    and(eq(nudges.subjectType, "goal"), eq(nudges.subjectId, input.goalId)),
  );

  // A champion with two objectives due on one day heard once, about themselves
  // (`checkin.week`), so that message is met only when nothing is left due.
  const [goal] = await tx
    .select({ championId: goals.championId })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        eq(goals.id, input.goalId),
      ),
    )
    .limit(1);
  if (!goal?.championId) {
    return;
  }

  // "Due" as the ladder counts it: an open objective on or past its due day.
  const championed = await tx
    .select({ nextCheckInAt: goals.nextCheckInAt })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        eq(goals.championId, goal.championId),
        isNotNull(goals.nextCheckInAt),
        isNull(goals.closedAt),
      ),
    );
  const timeZone = await workspaceTimeZone(tx, input.workspaceId);
  const stillDue = championed.some(
    (row) => (daysPastDue(row.nextCheckInAt, input.now, timeZone) ?? -1) >= 0,
  );
  if (stillDue) {
    return;
  }

  await actOn(
    tx,
    input,
    and(
      eq(nudges.ruleKey, "checkin.week"),
      eq(nudges.subjectType, "member"),
      eq(nudges.subjectId, goal.championId),
    ),
  );
}

/** Marks the matching open check-in reminders acted and their items read. */
async function actOn(
  tx: WorkspaceTx,
  input: { readonly workspaceId: string; readonly now: Date },
  which: ReturnType<typeof and>,
): Promise<void> {
  // openokr:allow-mutation: the publishing Operation's own transaction.
  const acted = await tx
    .update(nudges)
    .set({ actedAt: input.now, updatedAt: input.now })
    .where(
      activeOnly(
        nudges,
        eq(nudges.workspaceId, input.workspaceId),
        like(nudges.ruleKey, "checkin.%"),
        isNull(nudges.actedAt),
        which,
      ),
    )
    .returning({ id: nudges.id });
  if (acted.length === 0) {
    return;
  }

  // openokr:allow-mutation: same transaction.
  await tx
    .update(notifications)
    .set({ readAt: input.now, updatedAt: input.now })
    .where(
      activeOnly(
        notifications,
        eq(notifications.workspaceId, input.workspaceId),
        inArray(
          notifications.nudgeId,
          acted.map((row) => row.id),
        ),
        isNull(notifications.readAt),
      ),
    );
}
