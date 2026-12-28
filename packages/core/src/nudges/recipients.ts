/**
 * Who can receive a nudge: a human or a guest, active, with a user account.
 *
 * One condition, so the ladder, the summary and the peer step cannot disagree.
 * An agent reads nothing, and a placeholder or sample person has no address:
 * a nudge to either was stamped as sent and reached nobody.
 *
 * A condition for a query over `workspaceMembers`, to sit beside `activeOnly`.
 */
import { workspaceMembers } from "@openokr/db";
import { and, eq, inArray, isNotNull, type SQL } from "drizzle-orm";

export const canReceiveNudge = (): SQL =>
  and(
    eq(workspaceMembers.status, "active"),
    inArray(workspaceMembers.kind, ["human", "guest"]),
    isNotNull(workspaceMembers.userId),
  ) as SQL;
