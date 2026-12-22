/**
 * `workspace.applyStartingTemplate`: the welcome wizard's template step as a
 * registry action, so REST, the command line and an agent can do what the
 * wizard does (plan 0.12.0 T3).
 *
 * **Declared by hand rather than through `defineWriteAction`, for the reason
 * `imports.runTable` is.** A template is many Operations (a cycle, a space, a
 * KPI, every objective and key result), each with its own audit, activity and
 * outbox rows, written by `callAction`. Wrapping them in a further Operation
 * would hold one transaction across all of them and gain nothing. Nothing here
 * writes a row directly, and `runsThroughPipeline` records that.
 *
 * Idempotent by the applier's own check: a workspace that already holds goals
 * is answered with `alreadySeeded` and nothing is written.
 */
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { STARTING_TEMPLATE_KEYS } from "../templates/catalogue.ts";
import { type ActionCallContext, requireDeclaredAccess } from "./define.ts";

const applyTemplateInput = z.object({
  template: z
    .enum(STARTING_TEMPLATE_KEYS)
    .describe(
      "Which starting template to apply: none, starter, company-onboarding or product-team. A workspace that already holds goals is left as it is.",
    ),
});

const applyTemplateOutput = z.object({
  applied: z.enum(STARTING_TEMPLATE_KEYS),
  alreadySeeded: z.boolean(),
  objectivesCreated: z.number().int(),
  keyResultsCreated: z.number().int(),
  kpisCreated: z.number().int(),
  spacesCreated: z.number().int(),
  weeklySessionId: z.string().nullable(),
});

export const applyStartingTemplate = {
  name: "workspace.applyStartingTemplate" as const,
  summary:
    "Fill an empty workspace with one of the starting templates. A workspace that already holds goals is left as it is.",
  input: applyTemplateInput,
  output: applyTemplateOutput,
  // `full`, like `workspace.finishOnboarding`: it decides what every member
  // sees first.
  access: ACCESS_LEVELS.full,
  safety: "write" as const,
  runsThroughPipeline: true,
  async handler(
    context: ActionCallContext,
    rawInput: unknown,
  ): Promise<z.infer<typeof applyTemplateOutput>> {
    const input = applyTemplateInput.parse(rawInput);
    await requireDeclaredAccess(
      context,
      ACCESS_LEVELS.full,
      "workspace.applyStartingTemplate",
    );
    // Imported where it is used: the applier calls the registry by name, the
    // registry imports this file, and a static import would close that circle.
    const { applyTemplate } = await import("../templates/apply.ts");
    const result = await applyTemplate({
      pool: context.pool,
      workspaceId: context.workspaceId,
      adminUserId: context.actor.userId ?? "",
      template: input.template,
      ...(context.channel ? { channel: context.channel } : {}),
      ...(context.scopes ? { scopes: context.scopes } : {}),
    });
    return { ...result };
  },
};
