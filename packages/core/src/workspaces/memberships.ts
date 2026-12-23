/**
 * Which workspaces a person belongs to, and which one this request is for.
 *
 * The list is read inside row-level security through `app.user_id`, so a
 * member sees their own memberships and nothing else (TECHNICAL-PLAN §4.1).
 */
import {
  activeOnly,
  withUser,
  workspaceMembers,
  workspaces,
} from "@openokr/db";
import { isShippedLocale, type ShippedLocaleCode } from "@openokr/formats";
import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";

export interface Membership {
  readonly workspaceId: string;
  readonly memberId: string;
  /** The workspace's name, for the switcher. */
  readonly name: string;
  readonly slug: string;
  /**
   * Whether the workspace is taking writes (TECHNICAL-PLAN §4.1, P6-G25).
   *
   * Read here rather than through an action of its own, because every signed-in
   * page already resolves its membership and none of them could see this. The
   * permission layer has collapsed a non-active workspace to view-only since
   * P2-T09 and nothing told a reader why their save was refused.
   */
  readonly state: "active" | "read_only" | "frozen";
}

/**
 * Every live membership for a user, oldest workspace first.
 *
 * The order is stable because ids are time-ordered, which matters: it decides
 * which workspace somebody lands in when they have no cookie yet.
 */
export async function listMembershipsForUser(
  pool: Pool,
  userId: string,
): Promise<readonly Membership[]> {
  if (userId === "") {
    return [];
  }
  const db = drizzle(pool);
  return withUser(db, userId, (tx) =>
    tx
      .select({
        workspaceId: workspaces.id,
        memberId: workspaceMembers.id,
        name: workspaces.name,
        slug: workspaces.slug,
        state: workspaces.state,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          activeOnly(workspaceMembers, eq(workspaceMembers.userId, userId)),
          activeOnly(workspaces),
        ),
      )
      .orderBy(asc(workspaces.createdAt), asc(workspaces.id)),
  );
}

/**
 * The timezone an account-level mail tells its time in (UAT 0.8.0 Q-7): the
 * person's own in their first workspace, then that workspace's, then UTC. An
 * account belongs to no workspace, so this is the nearest answer the person
 * gave; a zone the runtime does not know is no answer.
 */
export async function timezoneForAccount(
  pool: Pool,
  userId: string,
): Promise<string> {
  if (userId === "") {
    return "UTC";
  }
  const [first] = await withUser(drizzle(pool), userId, (tx) =>
    tx
      .select({
        member: workspaceMembers.timezone,
        workspace: sql<string | null>`${workspaces.settings}->>'timezone'`,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          activeOnly(workspaceMembers, eq(workspaceMembers.userId, userId)),
          activeOnly(workspaces),
        ),
      )
      .orderBy(asc(workspaces.createdAt), asc(workspaces.id))
      .limit(1),
  );
  for (const zone of [first?.member, first?.workspace]) {
    if (zone && knownZone(zone)) {
      return zone;
    }
  }
  return "UTC";
}

/**
 * The language an account-level mail is written in when no request says: the
 * person's own in their first workspace, then that workspace's. Undefined
 * leaves the instance's language to the caller, which is the order the
 * signed-in screens use (`apps/web/lib/locale.ts`).
 */
export async function languageForAccount(
  pool: Pool,
  userId: string,
): Promise<ShippedLocaleCode | undefined> {
  if (userId === "") {
    return undefined;
  }
  const [first] = await withUser(drizzle(pool), userId, (tx) =>
    tx
      .select({
        member: workspaceMembers.language,
        workspace: sql<string | null>`${workspaces.settings}->>'language'`,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          activeOnly(workspaceMembers, eq(workspaceMembers.userId, userId)),
          activeOnly(workspaces),
        ),
      )
      .orderBy(asc(workspaces.createdAt), asc(workspaces.id))
      .limit(1),
  );
  return [first?.member, first?.workspace].find(isShippedLocale);
}

function knownZone(zone: string): boolean {
  try {
    // machine use: validating timezone
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The workspace a request is scoped to.
 *
 * The cookie is a hint from the browser and is treated as one: it can only
 * pick between memberships that are already in the list. A cookie naming
 * somebody else's workspace, or nothing at all, quietly resolves to the
 * member's own first workspace rather than erroring, because a stale cookie is
 * an ordinary thing and not a security event to shout about.
 */
export function resolveActiveWorkspace(
  memberships: readonly Membership[],
  cookieValue: string | undefined,
): Membership | undefined {
  const requested = memberships.find(
    (membership) => membership.workspaceId === cookieValue,
  );
  return requested ?? memberships[0];
}
