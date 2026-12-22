/**
 * Who may change an instance-wide setting on a self-hosted instance
 * (docs/design/agent-sign-up.md §0 and §12, §19 Q4 answered "a").
 *
 * The instance settings on Admin > General (the name, the default language,
 * the registration policy, email confirmation, the update check) used to ask
 * for `full` in the caller's current workspace. Every person who signs up on
 * an open instance owns a workspace at `full`, so every one of them could
 * change settings that govern everybody. The rule is now: a live member at
 * `full` of the instance's first workspace, and nobody else.
 *
 * **The first workspace is the oldest workspace row, deleted or not.** The
 * instance keeps no explicit record of the workspace that claimed it: the
 * wizard's claim makes an account, the sign-up hook makes its workspace, and
 * setup completion stores only a timestamp. The oldest row is that workspace.
 * A soft-deleted first workspace still counts as first and then admits
 * nobody, because skipping it would hand instance administration to whoever
 * made the next oldest workspace, which on an open instance is a stranger.
 * Fail closed: the settings can still be set through their environment
 * variables, or after a deployment-level change.
 *
 * **On a cloud nobody qualifies.** There the operator decides every one of
 * these settings through `requireOperator`, unchanged.
 */
import {
  activeOnly,
  includeDeleted,
  withSystemScan,
  withUser,
  workspaceMembers,
  workspaces,
} from "@openokr/db";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { resolveOwnWorkspaceAccessLevel } from "../access/reads.ts";
import { isCloudEnabled } from "../tenancy/settings.ts";

export interface InstanceAdministrator {
  /** The instance's first workspace, which the audit rows name. */
  readonly workspaceId: string;
  /** The caller's member row in it. */
  readonly memberId: string;
  readonly userId: string;
}

/** The oldest workspace row on the instance, with whether it is deleted. */
async function firstWorkspace(
  pool: Pool,
): Promise<{ readonly id: string; readonly deleted: boolean } | undefined> {
  const [row] = await withSystemScan(drizzle(pool), (tx) =>
    tx
      .select({ id: workspaces.id, deletedAt: workspaces.deletedAt })
      // openokr:allow-raw-read: which workspace is first is an instance fact read before any member is known; deleted rows count on purpose.
      .from(workspaces)
      .where(includeDeleted(workspaces))
      .orderBy(asc(workspaces.createdAt), asc(workspaces.id))
      .limit(1),
  );
  return row ? { id: row.id, deleted: row.deletedAt !== null } : undefined;
}

/**
 * The caller as an instance administrator, or `null` when they are not one.
 *
 * `null` for every reason alike (a cloud, no workspace yet, a deleted first
 * workspace, no live membership in it, a suspended member, a level below
 * `full`), so a caller answers each the same way and the refusal says
 * nothing about which held.
 */
export async function resolveInstanceAdministrator(
  pool: Pool,
  userId: string,
): Promise<InstanceAdministrator | null> {
  if (await isCloudEnabled(pool)) {
    return null;
  }
  const first = await firstWorkspace(pool);
  if (!first || first.deleted) {
    return null;
  }
  // The person's own membership, through the policy that lets a signed-in
  // person read their own rows and nobody else's.
  const [member] = await withUser(drizzle(pool), userId, (tx) =>
    tx
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        activeOnly(
          workspaceMembers,
          eq(workspaceMembers.workspaceId, first.id),
          eq(workspaceMembers.userId, userId),
          eq(workspaceMembers.status, "active"),
          eq(workspaceMembers.kind, "human"),
        ),
      )
      .limit(1),
  );
  if (!member) {
    return null;
  }
  // The level every write resolves, which also excludes a suspended member.
  const level = await resolveOwnWorkspaceAccessLevel(pool, first.id, member.id);
  if (level < ACCESS_LEVELS.full) {
    return null;
  }
  return { workspaceId: first.id, memberId: member.id, userId };
}

/** Whether the caller may change instance-wide settings. */
export async function isInstanceAdministrator(
  pool: Pool,
  userId: string,
): Promise<boolean> {
  return (await resolveInstanceAdministrator(pool, userId)) !== null;
}
