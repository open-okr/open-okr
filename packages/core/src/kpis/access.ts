/**
 * Per-KPI access contexts and bindings (0.10.0 K2, docs/design/kpi-access.md).
 *
 * Every KPI owns an `access_contexts` row with resourceType "kpi".
 * The context holds:
 * - workspace_standard at view (10), untagged (KA-D2)
 * - owner's member group at full (100), tag "owner" (KA-D4)
 * - grantee shares with tag "share" at view (10) or edit (70) (KA-D6)
 * - Champion and Coach at view (10) when spaceless (KA-D9)
 */
import {
  accessBindings,
  accessContexts,
  activeOnly,
  kpis,
  type WorkspaceTx,
  withWorkspace,
} from "@openokr/db";
import { eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  bindGroup,
  ensureMemberGroup,
  ensureWorkspaceStandardGroup,
  unbindGroup,
} from "../access/contexts.ts";
import { ACCESS_LEVELS, type AccessLevel } from "../access/levels.ts";
import {
  resolveMemberAccessLevel,
  resolveMemberRoleLevel,
  visibleResourceIds,
} from "../access/reads.ts";
import { OperationError } from "../operations/errors.ts";

export interface EnsureKpiContextInput {
  readonly workspaceId: string;
  readonly kpiId: string;
}

/**
 * Returns the live `kpi` context id, creating it when missing with the bindings
 * of §3.1. Insert uses `on conflict do nothing` on `access_contexts_resource_idx`,
 * then selects, so two concurrent callers end with one row.
 */
export async function ensureKpiContextInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: WorkspaceTx<TSchema>, input: EnsureKpiContextInput): Promise<string> {
  // openokr:allow-mutation: called inside an Operation's execute or getter.
  const [inserted] = await tx
    .insert(accessContexts)
    .values({
      workspaceId: input.workspaceId,
      resourceType: "kpi",
      resourceId: input.kpiId,
    })
    .onConflictDoNothing({
      target: [
        accessContexts.workspaceId,
        accessContexts.resourceType,
        accessContexts.resourceId,
      ],
      where: isNull(accessContexts.deletedAt),
    })
    .returning({ id: accessContexts.id });

  const contextId: string | undefined = inserted?.id;
  if (!contextId) {
    const [existing] = await tx
      .select({ id: accessContexts.id })
      .from(accessContexts)
      .where(
        activeOnly(
          accessContexts,
          eq(accessContexts.workspaceId, input.workspaceId),
          eq(accessContexts.resourceType, "kpi"),
          eq(accessContexts.resourceId, input.kpiId),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new OperationError("not_found", "No such KPI context.");
    }
    return existing.id;
  }

  // Initial bindings (§3.1):
  // 1. workspace_standard at view (10), untagged
  const stdGroupId = await ensureWorkspaceStandardGroup(tx, {
    workspaceId: input.workspaceId,
  });
  await bindGroup(tx, {
    workspaceId: input.workspaceId,
    groupId: stdGroupId,
    contextId,
    level: ACCESS_LEVELS.view,
  });

  // 2. Owner's member group at full (100), tagged "owner" (if KPI has an owner)
  const [kpi] = await tx
    .select({ ownerMemberId: kpis.ownerMemberId })
    .from(kpis)
    .where(
      activeOnly(
        kpis,
        eq(kpis.workspaceId, input.workspaceId),
        eq(kpis.id, input.kpiId),
      ),
    )
    .limit(1);

  if (kpi?.ownerMemberId) {
    const ownerGroupId = await ensureMemberGroup(tx, {
      workspaceId: input.workspaceId,
      memberId: kpi.ownerMemberId,
    });
    await bindGroup(tx, {
      workspaceId: input.workspaceId,
      groupId: ownerGroupId,
      contextId,
      level: ACCESS_LEVELS.full,
      tag: "owner",
    });
  }

  return contextId;
}

export interface KpiAccessRepair {
  /** 1 when the KPI had no live `kpi` context and one was created, else 0. */
  readonly contextsCreated: number;
  /** Standard and owner bindings written, on a new or an existing context. */
  readonly bindingsAdded: number;
}

/**
 * Brings one KPI to the state data change 0037 leaves an instance in
 * (docs/design/kpi-access.md §4.1.3, plan 0.11.0 K12): its own context, the
 * `workspace_standard` binding at view and the owner's binding at full.
 *
 * `ensureKpiContextInTx` writes the bindings only when it creates the
 * context. A 0.9.x spaceless KPI arrives with a context that holds only the
 * Champion's and the Coach's bindings, so this also fills the two missing
 * bindings on a context that already exists. Agent bindings are never added
 * (KA-D9). Idempotent: a second call writes nothing.
 */
export async function ensureKpiAccessBindingsInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: WorkspaceTx<TSchema>,
  input: EnsureKpiContextInput,
): Promise<KpiAccessRepair> {
  const [held] = await tx
    .select({ id: accessContexts.id })
    .from(accessContexts)
    .where(
      activeOnly(
        accessContexts,
        eq(accessContexts.workspaceId, input.workspaceId),
        eq(accessContexts.resourceType, "kpi"),
        eq(accessContexts.resourceId, input.kpiId),
      ),
    )
    .limit(1);

  if (!held) {
    const contextId = await ensureKpiContextInTx(tx, input);
    const written = await tx.execute<{ n: number }>(
      sql`select count(*)::int as n from access_bindings
           where workspace_id = ${input.workspaceId}
             and context_id = ${contextId}
             and deleted_at is null`,
    );
    return {
      contextsCreated: 1,
      bindingsAdded: Number(written.rows[0]?.n ?? 0),
    };
  }

  const contextId = held.id;
  let bindingsAdded = 0;

  // Standard binding: only when no live untagged binding of the group exists,
  // so a higher level somebody granted is kept as it is.
  const stdGroupId = await ensureWorkspaceStandardGroup(tx, {
    workspaceId: input.workspaceId,
  });
  const std = await tx.execute<{ n: number }>(
    sql`select count(*)::int as n from access_bindings
         where workspace_id = ${input.workspaceId}
           and group_id = ${stdGroupId}
           and context_id = ${contextId}
           and tag is null
           and deleted_at is null`,
  );
  if (Number(std.rows[0]?.n ?? 0) === 0) {
    await bindGroup(tx, {
      workspaceId: input.workspaceId,
      groupId: stdGroupId,
      contextId,
      level: ACCESS_LEVELS.view,
    });
    bindingsAdded += 1;
  }

  // Owner binding: the same owner rule as 0037 step 3, a live member who is
  // not an agent, and only when the context holds no live owner binding.
  const owner = await tx.execute<{ member_id: string }>(
    sql`select m.id as member_id
          from kpis k
          join workspace_members m
            on m.id = k.owner_member_id
           and m.workspace_id = k.workspace_id
           and m.kind <> 'agent'
           and m.deleted_at is null
         where k.workspace_id = ${input.workspaceId}
           and k.id = ${input.kpiId}
           and k.deleted_at is null
           and not exists (
             select 1 from access_bindings b
              where b.workspace_id = k.workspace_id
                and b.context_id = ${contextId}
                and b.tag = 'owner'
                and b.deleted_at is null
           )`,
  );
  const ownerMemberId = owner.rows[0]?.member_id;
  if (ownerMemberId) {
    const ownerGroupId = await ensureMemberGroup(tx, {
      workspaceId: input.workspaceId,
      memberId: ownerMemberId,
    });
    await bindGroup(tx, {
      workspaceId: input.workspaceId,
      groupId: ownerGroupId,
      contextId,
      level: ACCESS_LEVELS.full,
      tag: "owner",
    });
    bindingsAdded += 1;
  }

  return { contextsCreated: 0, bindingsAdded };
}

export interface RebindKpiOwnerInput {
  readonly workspaceId: string;
  readonly contextId: string;
  readonly from: string | null;
  readonly to: string | null;
}

/**
 * Rebinds owner on a KPI context (0.10.0 K2, §5).
 * unbindGroup with tag owner for from; bindGroup at 100 with tag owner for to.
 */
export async function rebindKpiOwnerInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: WorkspaceTx<TSchema>, input: RebindKpiOwnerInput): Promise<void> {
  if (input.from === input.to) {
    return;
  }
  if (input.from) {
    const fromGroupId = await ensureMemberGroup(tx, {
      workspaceId: input.workspaceId,
      memberId: input.from,
    });
    await unbindGroup(tx, {
      workspaceId: input.workspaceId,
      groupId: fromGroupId,
      contextId: input.contextId,
      tag: "owner",
    });
  }
  if (input.to) {
    const toGroupId = await ensureMemberGroup(tx, {
      workspaceId: input.workspaceId,
      memberId: input.to,
    });
    await bindGroup(tx, {
      workspaceId: input.workspaceId,
      groupId: toGroupId,
      contextId: input.contextId,
      level: ACCESS_LEVELS.full,
      tag: "owner",
    });
  }
}

export interface RequireKpiAccessInput {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly kpiId: string;
  readonly requires?: AccessLevel;
}

/**
 * Throws not_found for a missing or deleted KPI, for a KPI with no context,
 * and for a level below requires. The level is the member's on the KPI's own
 * context (0.11.0 K10, kpi-access.md §4.1.5).
 */
export async function requireKpiAccess<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: WorkspaceTx<TSchema>,
  input: RequireKpiAccessInput,
): Promise<{ contextId: string; level: number }> {
  const [kpi] = await tx
    .select({ id: kpis.id })
    .from(kpis)
    .where(
      activeOnly(
        kpis,
        eq(kpis.workspaceId, input.workspaceId),
        eq(kpis.id, input.kpiId),
      ),
    )
    .limit(1);

  if (!kpi) {
    throw new OperationError(
      "not_found",
      "No such KPI, or you do not have access to it.",
    );
  }

  const requires = input.requires ?? ACCESS_LEVELS.view;

  const [context] = await tx
    .select({ id: accessContexts.id })
    .from(accessContexts)
    .where(
      activeOnly(
        accessContexts,
        eq(accessContexts.workspaceId, input.workspaceId),
        eq(accessContexts.resourceType, "kpi"),
        eq(accessContexts.resourceId, input.kpiId),
      ),
    )
    .limit(1);

  // No context means not-found (0.11.0 K10): the 0.10.x straggler rule is
  // gone, because data change 0038 and the archive import give every KPI one.
  if (!context) {
    throw new OperationError(
      "not_found",
      "No such KPI, or you do not have access to it.",
    );
  }
  const level = await resolveMemberAccessLevel(tx, {
    workspaceId: input.workspaceId,
    memberId: input.memberId,
    contextId: context.id,
  });
  if (level < requires) {
    throw new OperationError(
      "not_found",
      "No such KPI, or you do not have access to it.",
    );
  }
  return { contextId: context.id, level };
}

export interface VisibleKpiIdsInput {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly ids: readonly string[];
  readonly requires?: AccessLevel;
}

/**
 * The subset of KPI ids the member may see, in one statement (0.11.0 K10,
 * kpi-access.md §4.1.5). A KPI with no context is visible to nobody.
 */
export async function visibleKpiIds<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: WorkspaceTx<TSchema>, input: VisibleKpiIdsInput): Promise<Set<string>> {
  if (input.ids.length === 0) {
    return new Set();
  }
  return visibleResourceIds(tx, {
    workspaceId: input.workspaceId,
    memberId: input.memberId,
    resourceType: "kpi",
    ids: input.ids,
    requires: input.requires ?? ACCESS_LEVELS.view,
  });
}

export interface RequireKpiRoleInput {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly requires: AccessLevel;
}

/**
 * Requires the member's workspace role on domain "kpi" to be at least `requires` (0.10.0 K5, §5).
 * Throws `forbidden` when roleLevel < requires. For the actions of KA-D17.
 */
export async function requireKpiRole<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: WorkspaceTx<TSchema>, input: RequireKpiRoleInput): Promise<void> {
  const roleLevel = await resolveMemberRoleLevel(tx, {
    workspaceId: input.workspaceId,
    memberId: input.memberId,
    domain: "kpi",
  });

  if (roleLevel === null || roleLevel < input.requires) {
    throw new OperationError(
      "forbidden",
      "Your role does not grant enough access on KPIs.",
    );
  }
}

export interface SetKpiShareInput {
  readonly workspaceId: string;
  readonly contextId: string;
  readonly memberId: string;
  readonly level: AccessLevel;
}

/**
 * Sets an individual KPI share (0.10.0 K6, §5).
 * Ensures member group, then inserts or updates the live `share` binding to exactly `level`.
 * Lowering level is allowed for the `share` tag (KA-D6).
 */
export async function setKpiShareInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: WorkspaceTx<TSchema>,
  input: SetKpiShareInput,
): Promise<{ previous: AccessLevel | null }> {
  const groupId = await ensureMemberGroup(tx, {
    workspaceId: input.workspaceId,
    memberId: input.memberId,
  });

  const [held] = await tx
    .select({ id: accessBindings.id, level: accessBindings.level })
    .from(accessBindings)
    .where(
      activeOnly(
        accessBindings,
        eq(accessBindings.workspaceId, input.workspaceId),
        eq(accessBindings.groupId, groupId),
        eq(accessBindings.contextId, input.contextId),
        eq(accessBindings.tag, "share"),
      ),
    )
    .limit(1);

  if (held) {
    const previous = held.level as AccessLevel;
    if (held.level !== input.level) {
      // openokr:allow-mutation: the calling Operation's own transaction.
      await tx
        .update(accessBindings)
        .set({ level: input.level })
        .where(activeOnly(accessBindings, eq(accessBindings.id, held.id)));
    }
    return { previous };
  }

  // openokr:allow-mutation: the calling Operation's own transaction.
  await tx.insert(accessBindings).values({
    workspaceId: input.workspaceId,
    groupId,
    contextId: input.contextId,
    level: input.level,
    tag: "share",
  });
  return { previous: null };
}

export interface RemoveKpiShareInput {
  readonly workspaceId: string;
  readonly contextId: string;
  readonly memberId: string;
}

/**
 * Removes an individual KPI share (0.10.0 K6, §5).
 * Soft-deletes the `share` binding tagged 'share'.
 * Returns previous level (or null) and whether a binding was removed.
 */
export async function removeKpiShareInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: WorkspaceTx<TSchema>,
  input: RemoveKpiShareInput,
): Promise<{ previous: AccessLevel | null; removed: boolean }> {
  const groupId = await ensureMemberGroup(tx, {
    workspaceId: input.workspaceId,
    memberId: input.memberId,
  });

  const [held] = await tx
    .select({ id: accessBindings.id, level: accessBindings.level })
    .from(accessBindings)
    .where(
      activeOnly(
        accessBindings,
        eq(accessBindings.workspaceId, input.workspaceId),
        eq(accessBindings.groupId, groupId),
        eq(accessBindings.contextId, input.contextId),
        eq(accessBindings.tag, "share"),
      ),
    )
    .limit(1);

  if (held) {
    // openokr:allow-mutation: the calling Operation's own transaction.
    await tx
      .update(accessBindings)
      .set({ deletedAt: sql`now()` })
      .where(activeOnly(accessBindings, eq(accessBindings.id, held.id)));
    return { previous: held.level as AccessLevel, removed: true };
  }

  return { previous: null, removed: false };
}

/**
 * Resolves the role-level for the 'kpi' domain and editable KPI ids for a member,
 * under the tenant floor (withWorkspace).
 */
export async function resolveKpiGridAccess(
  pool: Pool,
  workspaceId: string,
  memberId: string,
  kpiIds: readonly string[],
): Promise<{
  readonly canEdit: boolean;
  readonly editableKpiIds?: ReadonlySet<string>;
}> {
  const db = drizzle(pool);
  return withWorkspace(db, workspaceId, async (tx) => {
    const roleLevel = await resolveMemberRoleLevel(tx, {
      workspaceId,
      memberId,
      domain: "kpi",
    });
    // If no role assigned, fall back to true (member edit)
    const canEdit = (roleLevel ?? ACCESS_LEVELS.edit) >= ACCESS_LEVELS.edit;
    if (canEdit || kpiIds.length === 0) {
      return { canEdit };
    }
    const editable = await visibleKpiIds(tx, {
      workspaceId,
      memberId,
      ids: kpiIds,
      requires: ACCESS_LEVELS.edit,
    });
    return { canEdit: false, editableKpiIds: editable };
  });
}
