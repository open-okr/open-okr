/**
 * Removing the sample company: the preview and the removal
 * (docs/design/sample-data-removal.md S9 to S12).
 *
 * Both are an administrator's, signed in, in the browser. Deleting a
 * company's worth of rows is not something a token or an agent should start,
 * so neither is on the agent surface and both refuse any channel.
 */
import { withContext } from "@openokr/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import {
  applySampleRemoval,
  planSampleRemoval,
  type SampleRemovalPlan,
} from "../demo/sample-removal.ts";
import { OperationError, type OperationTx } from "../operations/operation.ts";
import { recomputeAlignmentFor } from "./alignment.ts";
import { refuseUnlessSignedIn } from "./api-tokens.ts";
import { defineReadAction, defineWriteAction } from "./define.ts";

const count = z.number().int().min(0);

const removedCounts = z.object({
  members: count,
  spaces: count,
  cycles: count,
  goals: count,
  keyResults: count,
  checkIns: count,
  comments: count,
  kpiCategories: count,
  kpiTrees: count,
  kpis: count,
  kpiReadings: count,
  sessions: count,
  workflowItems: count,
});

const realCounts = z.object({
  keyResults: count,
  checkIns: count,
  comments: count,
  kpiReadings: count,
});

const samplePlan = z.object({
  loadIds: z.array(z.uuid()),
  removed: removedCounts,
  realRowsRemoved: realCounts,
  pointersCleared: z.object({
    parentLinks: count,
    owners: count,
    reviewers: count,
    managers: count,
    facilitators: count,
  }),
  keptContainers: z.array(
    z.object({
      type: z.enum(["space", "cycle", "kpi_category", "kpi_tree"]),
      id: z.uuid(),
      name: z.string(),
    }),
  ),
  blockedBy: z.array(z.object({ id: z.uuid(), name: z.string() })),
  frameKept: z.boolean(),
});

const SIGNED_IN_ONLY =
  "The sample company is removed from Settings, General, by an administrator signed in. A token or an agent cannot remove it.";

/** The counts a confirmation carries back, compared field by field (S12). */
function sameCounts(
  plan: SampleRemovalPlan,
  expected: {
    removed: z.infer<typeof removedCounts>;
    realRowsRemoved: z.infer<typeof realCounts>;
  },
): boolean {
  const differs = <T extends object>(now: T, then: T): boolean =>
    (Object.keys(now) as (keyof T)[]).some((key) => now[key] !== then[key]);
  return !(
    differs(plan.removed, expected.removed) ||
    differs(plan.realRowsRemoved, expected.realRowsRemoved)
  );
}

export const sampleRemovalPreview = defineReadAction({
  name: "workspace.sampleRemovalPreview",
  summary:
    "What removing the sample company would remove, keep and change, counted per kind. Empty when there is no sample to remove.",
  input: z.object({}),
  output: samplePlan,
  access: ACCESS_LEVELS.full,
  agentSurface: false,
  async handler(context) {
    refuseUnlessSignedIn(context, SIGNED_IN_ONLY);
    const userId = context.actor.userId;
    if (!userId) {
      throw new OperationError("forbidden", SIGNED_IN_ONLY);
    }
    return withContext(
      drizzle(context.pool),
      { workspaceId: context.workspaceId, userId },
      (tx) => planSampleRemoval(tx as OperationTx, context.workspaceId),
    );
  },
});

export const removeSample = defineWriteAction({
  name: "workspace.removeSample",
  summary:
    "Removes the sample company the setup wizard loaded: its people, spaces, goals, KPIs and sessions, in one step. Real goals are kept.",
  input: z.object({
    /** The preview's counts. A change since the preview refuses (S12). */
    expected: z.object({
      removed: removedCounts,
      realRowsRemoved: realCounts,
    }),
  }),
  output: samplePlan,
  access: ACCESS_LEVELS.full,
  safety: "destructive",
  agentSurface: false,
  operation: (context, input) => {
    refuseUnlessSignedIn(context, SIGNED_IN_ONLY);
    return {
      async execute({ tx, workspaceId, actor }) {
        if (!actor.memberId) {
          throw new OperationError("forbidden", SIGNED_IN_ONLY);
        }
        // Freshly loaded inside the transaction, so what is checked is what
        // is removed.
        const plan = await planSampleRemoval(tx, workspaceId);
        if (plan.loadIds.length === 0) {
          throw new OperationError(
            "not_found",
            "There is no sample company to remove.",
          );
        }
        if (plan.blockedBy.length > 0) {
          throw new OperationError(
            "conflict",
            `Not removed: ${plan.blockedBy
              .map((member) => member.name)
              .join(
                ", ",
              )} from the sample company can sign in, so they are real people now. Suspend or erase them first.`,
            { blockedBy: plan.blockedBy },
          );
        }
        if (!sameCounts(plan, input.expected)) {
          throw new OperationError(
            "conflict",
            "The sample company changed since you opened the preview. Open it again to see what would be removed.",
            { removed: plan.removed, realRowsRemoved: plan.realRowsRemoved },
          );
        }

        const touched = await applySampleRemoval(
          tx,
          workspaceId,
          actor.memberId,
        );
        await recomputeAlignmentFor(tx, workspaceId, touched);

        return {
          result: plan,
          activity: {
            kind: "workspace.sample_removed",
            subjectType: "workspace",
            subjectId: workspaceId,
            payload: {
              goals: plan.removed.goals,
              members: plan.removed.members,
            },
          },
          audit: {
            action: "workspace.sampleRemoved",
            targetType: "workspace",
            targetId: workspaceId,
            // Counts and ids only, no titles (S11). The ledger keeps every id.
            payload: {
              loadId: plan.loadIds[0],
              loadIds: plan.loadIds,
              removed: plan.removed,
              realRowsRemoved: plan.realRowsRemoved,
              pointersCleared: plan.pointersCleared,
              keptContainers: plan.keptContainers.map((kept) => kept.id),
            },
          },
        };
      },
    };
  },
});
