/**
 * `workspace.setupChecklist`: what is left to set up, and which tool does each
 * step (plan 0.12.0 T1).
 *
 * **It reads what exists and stores nothing.** There is no "skipped" state and
 * no progress row to drift out of date: an item is done when the thing it asks
 * for is in the workspace, and a step somebody chose not to take reads as not
 * done until it is taken. The wizard's own choices are found where the product
 * already records them, in the audit trail (a rename, a rhythm change) and in
 * the rows themselves (objectives, key results, check-ins, people).
 *
 * **Booleans only.** The answer says whether the workspace holds an objective,
 * never which one, so a member who cannot see a goal learns nothing about it.
 * That is why a `view` level is enough.
 *
 * **No coaching sentence is written here.** Each hint says which tool to use
 * and in what order. Judgement about an objective's wording stays with
 * `goals.checkDraft`, which cites its rule keys from `packages/method`.
 */
import { activeOnly, withContext, workspaceMembers } from "@openokr/db";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { readBillingSummary } from "../billing/service.ts";
import { OperationError } from "../operations/operation.ts";
import { defineReadAction } from "./define.ts";

export const SETUP_ITEM_KEYS = [
  "workspace",
  "rhythm",
  "cycle",
  "objective",
  "keyResult",
  "checkIn",
  "person",
  "plan",
] as const;
export type SetupItemKey = (typeof SETUP_ITEM_KEYS)[number];

interface SetupItemSpec {
  readonly label: string;
  /** Tools that do the step. Every name is checked against the catalogue in a test. */
  readonly tools: readonly string[];
  readonly hint: string;
}

/**
 * The words and the tools of each step, in the order an owner meets them.
 *
 * A tool named here that is not in the default toolsets fails
 * `packages/core/test/setup-checklist.test.ts`, so this list cannot send an
 * agent to a tool it was never shown.
 */
export const SETUP_ITEMS: Readonly<Record<SetupItemKey, SetupItemSpec>> = {
  workspace: {
    label: "Workspace name and time zone",
    tools: ["workspace.rename", "settings.updateWorkspaceGeneral"],
    hint: "Ask the person what the workspace is called and which time zone it keeps, then call workspace.rename and settings.updateWorkspaceGeneral.",
  },
  rhythm: {
    label: "Check-in rhythm",
    tools: ["rhythm.update"],
    hint: "Ask how often the team checks in, then call rhythm.update.",
  },
  cycle: {
    label: "Current cycle",
    tools: ["cycles.current"],
    hint: "A cycle is made with the workspace. If none holds today, ask the owner to create one in the Cycles screen.",
  },
  objective: {
    label: "First objective written by a person",
    tools: [
      "goals.checkDraft",
      "goals.create",
      "workspace.applyStartingTemplate",
    ],
    hint: "Check the draft with goals.checkDraft, then call goals.create. A starting template is the alternative: workspace.applyStartingTemplate.",
  },
  keyResult: {
    label: "First key result",
    tools: ["goals.addKeyResult"],
    hint: "Call goals.addKeyResult on the objective, with a baseline and a target.",
  },
  checkIn: {
    label: "First check-in",
    tools: ["goals.startCheckIn", "goals.publishCheckIn"],
    hint: "Start a check-in on the objective with goals.startCheckIn, then publish it with goals.publishCheckIn.",
  },
  person: {
    label: "A second person",
    tools: ["invitations.createPersonalLink"],
    hint: "Ask for the person's email address, then call invitations.createPersonalLink and hand over the link.",
  },
  plan: {
    label: "Plan",
    tools: [],
    hint: "Choose the plan on the billing screen. Nothing is paid by a tool call.",
  },
};

const itemSchema = z.object({
  key: z.enum(SETUP_ITEM_KEYS),
  label: z.string(),
  done: z.boolean(),
  tools: z.array(z.string()),
  hint: z.string(),
});

const outputSchema = z.object({
  allDone: z.boolean(),
  /** The first item not done, or null when every item is. */
  next: z.enum(SETUP_ITEM_KEYS).nullable(),
  items: z.array(itemSchema),
});

export type SetupChecklist = z.infer<typeof outputSchema>;

/** Audit actions that mean the owner chose a name or a time zone. */
const WORKSPACE_ACTIONS = [
  "workspace.rename",
  "settings.update_workspace_general",
] as const;

export const setupChecklist = defineReadAction({
  name: "workspace.setupChecklist",
  summary:
    "What is left to set up in this workspace, each step with the tool that does it. Reads what exists and stores nothing. Call it first in a new workspace.",
  input: z.object({}),
  output: outputSchema,
  access: ACCESS_LEVELS.view,
  async handler(context): Promise<SetupChecklist> {
    const userId = context.actor.userId;
    if (!userId) {
      throw new OperationError(
        "not_found",
        "No such workspace, or you are not a member of it.",
      );
    }
    const db = drizzle(context.pool);
    const done = await withContext(
      db,
      { workspaceId: context.workspaceId, userId },
      async (tx) => {
        const [member] = await tx
          .select({ status: workspaceMembers.status })
          .from(workspaceMembers)
          .where(
            activeOnly(
              workspaceMembers,
              and(
                eq(workspaceMembers.workspaceId, context.workspaceId),
                eq(workspaceMembers.userId, userId),
              ),
            ),
          )
          .limit(1);
        if (member?.status !== "active") {
          throw new OperationError(
            "not_found",
            "No such workspace, or you are not a member of it.",
          );
        }
        const workspaceId = context.workspaceId;
        // One round trip. Each column is an existence test, and every table is
        // filtered on the workspace explicitly because row-level security is
        // the floor and not the predicate.
        const result = await tx.execute(sql`
          select
            exists (
              select 1 from audit_events
              where workspace_id = ${workspaceId}
                and action in (${sql.join(
                  WORKSPACE_ACTIONS.map((action) => sql`${action}`),
                  sql`, `,
                )})
            ) as workspace,
            exists (
              select 1 from audit_events
              where workspace_id = ${workspaceId} and action = 'rhythm.update'
            ) as rhythm,
            exists (
              select 1 from cycles
              where workspace_id = ${workspaceId} and deleted_at is null
                and starts_on <= current_date and ends_on >= current_date
            ) as cycle,
            exists (
              select 1 from goals
              where workspace_id = ${workspaceId} and deleted_at is null
                and ai_generated = false
            ) as objective,
            exists (
              select 1 from key_results kr
              join goals g on g.id = kr.goal_id
              where kr.workspace_id = ${workspaceId}
                and kr.deleted_at is null and g.deleted_at is null
                and g.ai_generated = false
            ) as key_result,
            exists (
              select 1 from check_ins
              where workspace_id = ${workspaceId} and state = 'published'
            ) as check_in,
            (
              (
                select count(*) from workspace_members
                where workspace_id = ${workspaceId} and deleted_at is null
                  and kind = 'human' and status in ('active', 'invited')
              ) > 1
              or exists (
                select 1 from invite_links
                where workspace_id = ${workspaceId} and deleted_at is null
                  and revoked_at is null
              )
            ) as person
        `);
        const row = result.rows[0] as Record<string, boolean>;
        return {
          workspace: row.workspace === true,
          rhythm: row.rhythm === true,
          cycle: row.cycle === true,
          objective: row.objective === true,
          keyResult: row.key_result === true,
          checkIn: row.check_in === true,
          person: row.person === true,
        };
      },
    );

    const states: Partial<Record<SetupItemKey, boolean>> = { ...done };
    // The plan only exists where there is a billing provider, which is a cloud.
    // A self-hosted instance has nothing to choose, so it has no such item.
    if (context.billing) {
      const summary = await readBillingSummary(
        context.pool,
        context.workspaceId,
        context.billing,
      );
      states.plan = summary.hasLiveSubscription;
    }

    const items = SETUP_ITEM_KEYS.filter(
      (key) => states[key] !== undefined,
    ).map((key) => ({
      key,
      label: SETUP_ITEMS[key].label,
      done: states[key] === true,
      tools: [...SETUP_ITEMS[key].tools],
      hint: SETUP_ITEMS[key].hint,
    }));
    const next = items.find((item) => !item.done)?.key ?? null;
    return { allDone: next === null, next, items };
  },
});
