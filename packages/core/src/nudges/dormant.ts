/**
 * Who has stopped (METHOD.md §11 "Dormant member hold",
 * docs/design/agents.md §15).
 *
 * Activity is what a person did: an activity row they are the actor of, or a
 * use of one of their tokens, with the day they joined as the floor.
 * `notifications.read_at` is not read, because publishing a check-in and data
 * changes set it for people who did nothing.
 *
 * Two queries for a whole run, whatever the number of members.
 */
import {
  activeOnly,
  goals,
  type WorkspaceTx,
  workspaceMembers,
} from "@openokr/db";
import type { CheckInFrequency, ResolvedThresholds } from "@openokr/method";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { daysPastDue } from "../cadence/service.ts";
import { canReceiveNudge } from "./recipients.ts";

/** One check-in period in days. A month and a quarter are round numbers. */
const PERIOD_DAYS: Record<CheckInFrequency, number> = {
  daily: 1,
  weekly: 7,
  biweekly: 14,
  monthly: 30,
  quarterly: 91,
};

/**
 * The dormant members, each with the whole days they have been idle. A member
 * missing from the map is not dormant.
 */
export async function dormantMembersInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly now: Date;
    readonly timeZone: string;
    readonly thresholds: ResolvedThresholds;
    /** Only these members, rather than everybody who can receive a nudge. */
    readonly memberIds?: readonly string[];
  },
): Promise<ReadonlyMap<string, number>> {
  const { days, periods } = input.thresholds["cadence.dormantAfter"];
  if (days === 0) {
    return new Map();
  }

  // The table is named in full inside the subqueries: a bare `id` there would
  // resolve to the subquery's own table.
  const members = await tx
    .select({
      id: workspaceMembers.id,
      newest: sql<string>`greatest(
        workspace_members.created_at,
        (select max(a.at) from activities a
          where a.workspace_id = workspace_members.workspace_id
            and a.actor_member_id = workspace_members.id
            and a.actor_kind = 'human'),
        (select max(t.last_used_at) from api_tokens t
          where t.workspace_id = workspace_members.workspace_id
            and t.member_id = workspace_members.id))`,
    })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          canReceiveNudge(),
          input.memberIds
            ? inArray(workspaceMembers.id, [...input.memberIds])
            : undefined,
        ),
      ),
    );

  // The slowest rhythm among each member's open objectives, so a person who is
  // on time with a monthly check-in is not held between two of them.
  const owned = await tx
    .selectDistinct({
      championId: goals.championId,
      frequency: goals.checkInFrequency,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        isNull(goals.closedAt),
      ),
    );
  const slowest = new Map<string, number>();
  for (const goal of owned) {
    if (!goal.championId) {
      continue;
    }
    const period =
      PERIOD_DAYS[
        goal.frequency ?? input.thresholds["cadence.checkInFrequency"]
      ];
    slowest.set(
      goal.championId,
      Math.max(period, slowest.get(goal.championId) ?? 0),
    );
  }

  const dormant = new Map<string, number>();
  for (const member of members) {
    const idle = daysPastDue(member.newest, input.now, input.timeZone) ?? 0;
    const span = Math.max(days, periods * (slowest.get(member.id) ?? 0));
    if (idle >= span) {
      dormant.set(member.id, idle);
    }
  }
  return dormant;
}
