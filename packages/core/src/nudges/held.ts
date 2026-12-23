/**
 * What the weekly ceiling held back, put where the member will find it
 * (METHOD.md §11, P9-T19a-c-b).
 *
 * "Anything past the ceiling waits for the next digest." A held nudge is a
 * row with the reason `ceiling` and no `sent_at`: it was never said, and it is
 * still owed. The morning summary lists it in words where it goes by an
 * outside channel, and this puts it in the inbox whichever channel the summary
 * went by, so a member who reads only the product sees it too.
 *
 * A member who turned the summary off has no next digest to wait for, so for
 * them it goes in the moment it is held. It still never becomes a message of
 * its own: an inbox row is the record, not a second push past the limit.
 */
import {
  activeOnly,
  notifications,
  nudges,
  type WorkspaceTx,
} from "@openokr/db";
import { and, eq, gt, inArray, isNull, notExists, sql } from "drizzle-orm";
import { inboxReasonFor } from "./inbox-reason.ts";

/** How far back a summary reaches for what was held: the ceiling's own week. */
const HELD_WINDOW_MS = 7 * 86_400_000;

/**
 * Writes an inbox row for each held nudge of this member that has none yet,
 * from the last week, or for the named nudges only. A subject with an unread
 * item already gets none. Returns how many.
 */
export async function releaseHeldInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly memberId: string;
    readonly now: Date;
    /** Only these held nudges, rather than everything held this week. */
    readonly nudgeIds?: readonly string[];
  },
): Promise<number> {
  const held = await tx
    .select({
      id: nudges.id,
      ruleKey: nudges.ruleKey,
      subjectType: nudges.subjectType,
      subjectId: nudges.subjectId,
    })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        and(
          eq(nudges.workspaceId, input.workspaceId),
          eq(nudges.recipientMemberId, input.memberId),
          eq(nudges.suppressedReason, "ceiling"),
          // Settled while it waited: the check-in it asks for is published (Q10).
          isNull(nudges.actedAt),
          isNull(nudges.sentAt),
          input.nudgeIds === undefined
            ? gt(
                nudges.createdAt,
                new Date(input.now.getTime() - HELD_WINDOW_MS),
              )
            : inArray(nudges.id, [...input.nudgeIds]),
          // Once each: a summary that runs twice, or a release at the hold
          // followed by a summary, never writes a second row.
          notExists(
            tx
              .select({ one: sql`1` })
              .from(notifications)
              .where(eq(notifications.nudgeId, nudges.id)),
          ),
        ),
      ),
    );
  // One unread item for a subject is enough to bring the member to it.
  const unread = await tx
    .select({
      subjectType: notifications.subjectType,
      subjectId: notifications.subjectId,
    })
    .from(notifications)
    .where(
      activeOnly(
        notifications,
        and(
          eq(notifications.workspaceId, input.workspaceId),
          eq(notifications.recipientMemberId, input.memberId),
          isNull(notifications.readAt),
        ),
      ),
    );
  const covered = new Set(
    unread.map((row) => `${row.subjectType}:${row.subjectId}`),
  );
  const fresh = held.filter((row) => {
    const key = `${row.subjectType}:${row.subjectId}`;
    if (covered.has(key)) {
      return false;
    }
    // Two rules held about one subject make one item too.
    covered.add(key);
    return true;
  });
  if (fresh.length === 0) {
    return 0;
  }
  // openokr:allow-mutation: called inside the Operation that delivered the
  // summary or recorded the hold, so the rows commit with it.
  await tx.insert(notifications).values(
    fresh.map((row) => ({
      workspaceId: input.workspaceId,
      recipientMemberId: input.memberId,
      nudgeId: row.id,
      subjectType: row.subjectType,
      subjectId: row.subjectId,
      // The same reason the nudge would have had if it had been delivered.
      reason: inboxReasonFor(row.ruleKey),
      channel: "in_app",
      sentAt: input.now,
    })),
  );
  return fresh.length;
}
