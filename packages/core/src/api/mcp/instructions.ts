/**
 * The `instructions` string a client receives at `initialize` (plan 0.12.0 T1).
 *
 * **Generated from the tools the connection is offered.** A sentence that names
 * a tool is written only when the tool is in the list, so a connection that
 * chose other toolsets, or a catalogue that renamed an action, never reads a
 * step it cannot take. The instructions carry no coaching and no threshold:
 * judgement about an objective stays with `goals.checkDraft`, which cites its
 * rule keys from `packages/method`.
 */
import type { McpTool } from "./catalogue.ts";

/** The sentence that opens a session, and the tool it names. */
const STEPS: readonly { readonly tool: string; readonly line: string }[] = [
  {
    tool: "workspace.setupChecklist",
    line: "In a new or unfamiliar workspace, call workspace.setupChecklist first. It lists what is left to set up and the tool that does each step.",
  },
  {
    tool: "goals.checkDraft",
    line: "Check a draft with goals.checkDraft before you create an objective with goals.create.",
  },
];

/** Always true, and names no tool. */
const ALWAYS = [
  "Never ask the person for a password. Sign-in and approval happen on the product's own pages.",
  "A tool the person may not use answers with a refusal. Read it to the person instead of retrying.",
];

export function agentInstructions(
  offered: readonly Pick<McpTool, "name">[],
): string {
  const names = new Set(offered.map((tool) => tool.name));
  return [
    ...STEPS.filter((step) => names.has(step.tool)).map((step) => step.line),
    ...ALWAYS,
  ].join("\n");
}

/** The tool names the instructions can mention, for the test that checks them. */
export const INSTRUCTION_TOOLS: readonly string[] = STEPS.map(
  (step) => step.tool,
);
