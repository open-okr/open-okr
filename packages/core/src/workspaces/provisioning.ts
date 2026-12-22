/**
 * Workspace provisioning (TECHNICAL-PLAN §4.1, §4.14).
 *
 * The acceptance criterion for P1-T06, in one sentence: the first person to
 * register lands in a complete, working workspace without answering a single
 * question. Everything that makes that true happens in the one transaction
 * below, so there is no state where a workspace exists without its first
 * member, or a member without their settings.
 *
 * **Shaped for the Operation pipeline.** P1-T07 turns this into an Operation:
 * authorise against freshly loaded rows, then one transaction covering the
 * change, the access bindings, the activity row, the audit row and the outbox
 * row. The transaction here is that transaction, minus the parts whose tables
 * do not exist yet. When those land it gains statements rather than changing
 * shape.
 *
 * P2-T01 closes the last gap: the workspace gets its own access context and
 * `workspace_standard` group, and the first member gets a `member` group of
 * their own with a `full` binding on that context. `can()`, which actually
 * reads any of this, is P2-T02; until then `resolveActor` still resolves
 * every active member to `full` by construction.
 *
 * P3-T01 adds the default space, named after the workspace with the first
 * member as its manager (§4.14). Existing workspaces get theirs from the
 * `0003_backfill_default_space` data-change script rather than from a check on
 * every read.
 */
import {
  activeOnly,
  inviteLinks,
  newId,
  withUser,
  workspaceMembers,
  workspaces,
} from "@openokr/db";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  bindGroup,
  ensureContext,
  ensureMemberGroup,
  ensureWorkspaceStandardGroup,
} from "../access/contexts.ts";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { seedBuiltinRoles } from "../access/roles.ts";
import { seedChampionInTx } from "../agents/champion.ts";
import { seedCoachInTx } from "../agents/coach.ts";
import {
  ensureCurrentCycleInTx,
  ensureRhythmSettingsInTx,
} from "../cycles/service.ts";
import { generateInviteToken, hashInviteToken } from "../invitations/tokens.ts";
import { runOperation } from "../operations/operation.ts";
import {
  type ProvisioningContext,
  resolveMemberSettings,
  resolveWorkspaceSettings,
} from "../settings/registry.ts";
import { resolveInstanceDefaultLanguage } from "../settings/workspace-defaults.ts";
import { createSpaceInTx } from "../spaces/service.ts";
import {
  applyPlanInTx,
  resolveCloudTenancy,
  resolveDefaultPlan,
  resolveSignupTrial,
  seedTenantInTx,
  startTrialInTx,
} from "../tenancy/index.ts";

export interface WorkspaceUser {
  readonly id: string;
  readonly name: string;
}

interface CreateWorkspaceOptions {
  /** Defaults to a name built from the person's own. */
  readonly name?: string;
  /** The registering browser's timezone. Validated by the settings registry. */
  readonly timezone?: string;
  /** Defaults to the instance's own resolved default language. */
  readonly language?: string;
}

/**
 * Who a workspace is for: somebody with an account, or an address an operator
 * named. The second gets a waiting owner's row and a single-use invitation, and
 * accepting it claims the row, through the path an import's members use.
 */
export type CreateWorkspaceInput = CreateWorkspaceOptions &
  (
    | { readonly user: WorkspaceUser }
    | { readonly waitingOwner: { readonly email: string } }
  );

export interface ProvisionedWorkspace {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly name: string;
  readonly slug: string;
}

/** How many times a slug collision is retried before giving up. */
const SLUG_ATTEMPTS = 6;

/**
 * A URL-safe slug from a workspace name.
 *
 * Non-Latin names are the interesting case: stripping accents and punctuation
 * can leave nothing at all, and an empty slug is not a usable address. Those
 * fall back to a generic stem, which the collision loop then makes unique.
 */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    // Drop combining accents, so "Zoë" becomes "zoe" rather than "zo".
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // Apostrophes disappear rather than separate: "Ada's" is one word, so
    // "adas", not "ada-s".
    .replace(/['’]/g, "")
    // One dash per run, so each end holds at most one, and the trims below
    // take a single character rather than a run (CodeQL js/polynomial-redos).
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .replace(/-$/, "")
    .slice(0, 40)
    .replace(/-$/, "");
  return slug === "" ? "workspace" : slug;
}

/** The default workspace name: the person's own, editable immediately. */
export function defaultWorkspaceName(userName: string): string {
  const trimmed = userName.trim();
  const name = trimmed === "" ? "My" : trimmed;
  return name.endsWith("s") ? `${name}' workspace` : `${name}'s workspace`;
}

/** Postgres unique-violation, anywhere in the error chain Drizzle wraps. */
const isUniqueViolation = (error: unknown): boolean => {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ((current as { code?: string }).code === "23505") {
      return true;
    }
  }
  return false;
};

const randomSuffix = (): string =>
  Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, "0");

/**
 * Creates a workspace with this person as its first member.
 *
 * Not idempotent: calling it twice makes two workspaces, which is what joining
 * a second workspace means. `provisionWorkspaceForUser` is the idempotent
 * bootstrap built on top of it.
 */
export async function createWorkspace(
  pool: Pool,
  input: CreateWorkspaceInput,
): Promise<ProvisionedWorkspace> {
  const workspaceId = newId();
  // The instance's own resolved default, so a fresh workspace's language
  // sees `OPENOKR_DEFAULT_LANGUAGE` and an administered override the same
  // way every other instance setting does, rather than the registry's
  // hardcoded constant of last resort. Only asked for when the caller has no
  // language of its own to offer.
  const language =
    input.language ?? (await resolveInstanceDefaultLanguage(pool));

  // Resolved here rather than inside the transaction, for the reason the
  // language above has the same shape: `system_settings` sits above the
  // tenant floor and Postgres refuses to read it without
  // `app.instance_admin`, which a tenant-scoped transaction never sets. On
  // a self-hosted instance this resolves to off and the seed below writes
  // nothing (P8-T02a).
  const cloud = await resolveCloudTenancy(pool);
  const defaultPlan = cloud.enabled ? await resolveDefaultPlan(pool) : null;
  // A sign-up's own trial (tenant-lifecycle.md §11 Q1, plan 0.7.0 P4b): only
  // for a workspace made for somebody who signed up, never one an operator
  // makes for an owner still to come, whose trial the operator sets.
  const trial =
    cloud.enabled && "user" in input ? await resolveSignupTrial(pool) : null;

  // A bootstrap operation: it creates the workspace it runs in, so there is no
  // member to authorise against and no workspace to load. Everything else is
  // the ordinary pipeline, including the audit row, which is why the first
  // entry in every workspace's chain is its own creation.
  //
  // The tenant floor still applies to the row that creates the tenant. The id
  // is generated here and applied as the workspace setting before the insert,
  // so the policy's `with check` passes on a workspace that does not exist
  // yet. Nothing is exempted and no policy is loosened to make this work.
  return runOperation(
    { pool },
    {
      action: "workspace.provision",
      workspaceId,
      actor: { kind: "system" },
      bootstrap: true,
      async execute({ tx }) {
        const provisioned = await insertWorkspaceAndMember(tx, workspaceId, {
          ...input,
          language,
        });
        const invitation =
          "waitingOwner" in input
            ? await inviteWaitingOwnerInTx(tx, {
                workspaceId,
                email: input.waitingOwner.email,
              })
            : null;
        // One statement, in the shape every other module contributes
        // (TECHNICAL-PLAN §4.14). Returns immediately when the cloud is off,
        // so the self-hosted path executes a call and writes nothing.
        await seedTenantInTx(tx, { workspaceId, cloud });
        if (trial) {
          await startTrialInTx(tx, { workspaceId, ...trial });
        } else if (defaultPlan) {
          await applyPlanInTx(tx, { workspaceId, plan: defaultPlan });
        }
        return {
          result: provisioned,
          activity: {
            kind: "workspace.provisioned",
            subjectType: "workspace",
            subjectId: workspaceId,
            payload: { name: provisioned.name, slug: provisioned.slug },
          },
          audit: {
            action: "workspace.provision",
            targetType: "workspace",
            targetId: workspaceId,
            // The acting member does not exist yet, so the user this workspace
            // was created for is recorded here instead.
            payload: {
              ...("user" in input
                ? { userId: input.user.id }
                : { waitingOwnerEmail: input.waitingOwner.email }),
              name: provisioned.name,
              slug: provisioned.slug,
              memberId: provisioned.memberId,
            },
          },
          ...(invitation ? { outbox: [invitation] } : {}),
        };
      },
    },
  );
}

/**
 * Ensures this person has a workspace, and returns it.
 *
 * Idempotent, and safe to call concurrently. Better Auth runs after-create
 * hooks once its own transaction has already committed, so a failure during
 * provisioning leaves a real user with no workspace. This is both the hook and
 * the repair for that state, which is why it checks before it creates.
 */
/**
 * The one invitation a waiting owner gets, in the transaction that made their
 * workspace, so neither exists without the other.
 */
async function inviteWaitingOwnerInTx(
  tx: Tx,
  input: { readonly workspaceId: string; readonly email: string },
) {
  const token = generateInviteToken();
  // openokr:allow-mutation: the provisioning operation's own transaction, which
  // is what makes the workspace and its invitation commit together.
  const [link] = await tx
    .insert(inviteLinks)
    .values({
      workspaceId: input.workspaceId,
      mode: "personal",
      tokenHash: hashInviteToken(token),
      email: input.email,
      maxUses: 1,
      memberKind: "human",
    })
    .returning({ id: inviteLinks.id });
  const created = link as NonNullable<typeof link>;
  return {
    // The raw token travels only this way, and the relay strips it on delivery,
    // as for every other invitation (`invitations.createPersonalLink`).
    topic: "invitation.email",
    payload: {
      linkId: created.id,
      workspaceId: input.workspaceId,
      to: input.email,
      token,
    },
    idempotencyKey: `invitation.email:${created.id}`,
  };
}

export async function provisionWorkspaceForUser(
  pool: Pool,
  user: WorkspaceUser,
  /**
   * `name` is what the person asked their workspace to be called, from an
   * agent sign-in (agent-sign-up.md §4). Without it the founder's name names
   * it, as on the web.
   */
  context: ProvisioningContext & { readonly name?: string } = {},
): Promise<ProvisionedWorkspace> {
  // Creating the workspace is an Operation with its own transaction, so the
  // "have they got one already" check cannot share that transaction. A
  // session-level lock on a dedicated connection covers both instead: two
  // browser tabs finishing sign-up together would otherwise both find no
  // membership and both create a workspace.
  const guard = await pool.connect();
  try {
    await guard.query("select pg_advisory_lock(hashtext($1))", [
      `provision:${user.id}`,
    ]);

    const existing = await findMembership(pool, user.id);
    if (existing) {
      return existing;
    }

    return await createWorkspace(pool, { user, ...context });
  } finally {
    // Releasing before the connection returns to the pool matters: a
    // session-level lock outlives the transaction and would otherwise travel
    // with the connection to whoever gets it next.
    await guard
      .query("select pg_advisory_unlock(hashtext($1))", [
        `provision:${user.id}`,
      ])
      .catch(() => undefined);
    guard.release();
  }
}

/** This person's first live membership, or nothing. */
async function findMembership(
  pool: Pool,
  userId: string,
): Promise<ProvisionedWorkspace | undefined> {
  const db = drizzle(pool);
  const [existing] = await withUser(db, userId, (tx) =>
    tx
      .select({
        workspaceId: workspaces.id,
        memberId: workspaceMembers.id,
        name: workspaces.name,
        slug: workspaces.slug,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          activeOnly(workspaceMembers, eq(workspaceMembers.userId, userId)),
          activeOnly(workspaces),
        ),
      )
      .limit(1),
  );
  return existing;
}

type Tx = Parameters<
  Parameters<ReturnType<typeof drizzle>["transaction"]>[0]
>[0];

/**
 * The workspace, its first member and every default, written together.
 *
 * The slug has to be unique across the instance, and row-level security means
 * this transaction cannot see whether another workspace already holds the one
 * it wants. So it does not look: it writes, and lets the unique index answer.
 * Each attempt runs in a savepoint, because a violation would otherwise poison
 * the surrounding transaction.
 */
async function insertWorkspaceAndMember(
  tx: Tx,
  workspaceId: string,
  input: CreateWorkspaceInput & ProvisioningContext,
): Promise<ProvisionedWorkspace> {
  const founder =
    "user" in input
      ? {
          userId: input.user.id,
          name: input.user.name,
          kind: "human" as const,
          placeholderEmail: null,
        }
      : {
          // Nobody has signed in as this row yet. The address stands in as the
          // name until somebody claims it, because that is all that is known.
          userId: null,
          name: input.waitingOwner.email,
          kind: "placeholder" as const,
          placeholderEmail: input.waitingOwner.email,
        };
  const name = input.name?.trim() || defaultWorkspaceName(founder.name);
  const base = slugify(name);
  // **A newly provisioned workspace owes its owner a setup** (P6-G26). The
  // registry's default for `onboardingDone` is true, because a workspace
  // nobody marked has nothing pending and that is what every workspace older
  // than the key should read. This is the one place a workspace is born, so it
  // is the one place that can say otherwise.
  const settings = {
    ...resolveWorkspaceSettings(input),
    onboardingDone: false,
  };
  const memberSettings = resolveMemberSettings(input);
  const memberId = newId();

  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${randomSuffix()}`;
    try {
      return await tx.transaction(async (savepoint) => {
        // openokr:allow-mutation: this helper is called from the provisioning
        // operation at the top of this file and writes on the transaction that
        // operation opened, so the audit and activity rows commit with it. The
        // write is lexically outside the runOperation call, which is what the
        // marker records.
        await savepoint
          .insert(workspaces)
          .values({ id: workspaceId, name, slug, settings });

        // openokr:allow-mutation: the same transaction, and the same reason.
        // The first member is written beside the workspace or not at all.
        await savepoint.insert(workspaceMembers).values({
          id: memberId,
          workspaceId,
          userId: founder.userId,
          name: founder.name,
          placeholderEmail: founder.placeholderEmail,
          // The member's own timezone starts as the workspace's. A person in
          // another country changes it in their profile (P2-T03).
          timezone: settings.timezone,
          kind: founder.kind,
          status: "active",
          primaryChannel:
            memberSettings.primaryChannel as typeof workspaceMembers.$inferInsert.primaryChannel,
          quietHours: memberSettings.quietHours,
        });

        // The workspace is the first protected aggregate this workspace
        // owns: its own access context, plus the standing groups an Operation
        // wires up for any later aggregate. openokr:allow-mutation: same
        // reason as the two inserts above, same transaction.
        const contextId = await ensureContext(savepoint, {
          workspaceId,
          resourceType: "workspace",
          resourceId: workspaceId,
        });
        // Every active member belongs to this group "by definition" (reads.ts's
        // own words), but that is only true in practice once it actually holds
        // a binding: without one, `resolveMemberAccessLevel` has nothing to
        // find for anyone who is not the founding member, and an ordinary
        // invited member resolves to zero on the workspace's own context —
        // unable to read the overview or edit their own profile. `edit` is
        // the ceiling: it covers self-service and reading the workspace
        // aggregate, and stays below every `full`-gated admin action
        // (settings, invitations, member lifecycle, rename).
        const workspaceStandardGroupId = await ensureWorkspaceStandardGroup(
          savepoint,
          { workspaceId },
        );
        await bindGroup(savepoint, {
          workspaceId,
          groupId: workspaceStandardGroupId,
          contextId,
          level: ACCESS_LEVELS.edit,
        });
        const memberGroupId = await ensureMemberGroup(savepoint, {
          workspaceId,
          memberId,
        });
        await bindGroup(savepoint, {
          workspaceId,
          groupId: memberGroupId,
          contextId,
          level: ACCESS_LEVELS.full,
        });

        // The four roles, and the founder holding Owner (P8-G13a). Before the
        // first space and before either agent, because a role is workspace
        // state rather than a grant on anything: nothing below needs it, and
        // a workspace that failed part way through and is being repaired gets
        // its roles on the retry, which `seedBuiltinRoles` is idempotent for.
        const roleIds = await seedBuiltinRoles(savepoint, { workspaceId });
        // openokr:allow-mutation: the same transaction, same reason as the
        // member insert above.
        await savepoint
          .update(workspaceMembers)
          .set({ roleId: roleIds.owner })
          .where(
            activeOnly(workspaceMembers, eq(workspaceMembers.id, memberId)),
          );

        // The Champion, before the first space rather than after it: a space
        // binds the agent as it is created, and an agent that did not exist yet
        // would silently miss the workspace's own first space (P4-T05a).
        await seedChampionInTx(savepoint, {
          workspaceId,
          timezone: settings.timezone,
        });
        // Both agents before the first space, for the reason P4-T05a records:
        // a space binds every seeded agent as it is created, so an agent
        // created after the workspace's own space would silently have missed
        // it.
        await seedCoachInTx(savepoint, {
          workspaceId,
          timezone: settings.timezone,
        });

        // TECHNICAL-PLAN §4.14: "One space named after the workspace, with the
        // first member as its manager, who covers the coordinator's duties
        // until one is named." Named after the workspace rather than something
        // generic, and created here rather than offered as a choice, because no
        // screen may block until a setting is chosen. There is deliberately no
        // `defaultSpaceName` setting: §4.14 already answers the question, and a
        // setting would be a second answer to it.
        await createSpaceInTx(savepoint, {
          workspaceId,
          name,
          managerMemberId: memberId,
        });

        // The rhythm and the first cycle (P3-T02). §4.14's hard rule is that a
        // fresh workspace practises the full method with nothing configured, and
        // a planning tool with no time box to plan in does not. Every column on
        // `rhythm_settings` defaults to the §11 canon, so the row is the canon.
        await ensureRhythmSettingsInTx(savepoint, workspaceId);
        await ensureCurrentCycleInTx(savepoint, {
          workspaceId,
          timeZone: settings.timezone as string,
          now: new Date(),
        });

        return { workspaceId, memberId, name, slug };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
    }
  }

  throw new Error(
    `Could not find a free slug for "${name}" after ${SLUG_ATTEMPTS} attempts.`,
  );
}
