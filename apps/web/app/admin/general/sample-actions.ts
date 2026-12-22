"use server";

import { callAction, OperationError } from "@openokr/core";
import { revalidatePath } from "next/cache";
import { getPool } from "../../../lib/pool";
import { requireWorkspace } from "../../../lib/workspace";
import type {
  SampleCounts,
  SamplePreview,
  SamplePreviewState,
  SampleRealCounts,
  SampleRemoveState,
} from "./sample-state";

/**
 * The sample company card's two calls (docs/design/sample-data-removal.md S12,
 * S13). Both go through the registry as the signed-in person, with no channel,
 * which is the only way either action answers. A refusal comes back as a kind
 * for the card to put in words; an unexpected error is thrown, as everywhere.
 */

async function actor() {
  const { session, workspace } = await requireWorkspace();
  return {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };
}

export async function previewSampleRemoval(): Promise<SamplePreviewState> {
  try {
    const plan = await callAction(
      await actor(),
      "workspace.sampleRemovalPreview",
      {},
    );
    return plan.loadIds.length === 0
      ? { kind: "empty" }
      : { kind: "ready", preview: plan };
  } catch (error) {
    if (error instanceof OperationError) {
      return { kind: error.code === "forbidden" ? "forbidden" : "failed" };
    }
    throw error;
  }
}

export async function removeSampleCompany(expected: {
  readonly removed: SampleCounts;
  readonly realRowsRemoved: SampleRealCounts;
}): Promise<SampleRemoveState> {
  try {
    const plan: SamplePreview = await callAction(
      await actor(),
      "workspace.removeSample",
      { expected },
    );
    // The whole tree: goals, people and spaces left every screen at once.
    revalidatePath("/", "layout");
    return { kind: "removed", preview: plan };
  } catch (error) {
    if (!(error instanceof OperationError)) {
      throw error;
    }
    if (error.code === "forbidden") {
      return { kind: "forbidden" };
    }
    if (error.code === "not_found") {
      return { kind: "empty" };
    }
    const blocked = error.details?.blockedBy;
    if (Array.isArray(blocked)) {
      return {
        kind: "blocked",
        names: blocked.map((member: { name?: unknown }) =>
          String(member.name ?? ""),
        ),
      };
    }
    return { kind: "changed" };
  }
}
