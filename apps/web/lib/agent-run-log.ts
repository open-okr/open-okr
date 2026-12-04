import { OperationError } from "@openokr/core";
import { AGENT_RUN_LOG_CODES, type AgentRunLogCode } from "@openokr/db";
import type { MessageValues } from "@openokr/ui";
import { operationMessage } from "./refusal";

type Translate = (key: string, values?: MessageValues) => string;

/** A run log line as `agents.listRuns` returns it. */
export interface RunLogLine {
  readonly message: string;
  readonly code?: string;
  readonly values?: Readonly<Record<string, string | number>>;
}

/**
 * The sentences the run executor writes itself into a value. Each is said in
 * the reader's language from its own key; the test fails when one no longer
 * occurs in `packages/agents/src/run-executor.ts`.
 */
export const RUN_LOG_SENTENCE_KEYS: ReadonlyMap<string, string> = new Map([
  [
    "No such resource, or this agent has no access to it.",
    "agents.runLog.reason.noAccess",
  ],
  [
    "no AI provider is configured for this agent's tier, and a custom agent has no deterministic form to run without one.",
    "agents.runLog.reason.noProvider",
  ],
  [
    "this workspace's AI privacy settings keep this agent's requests from reaching its provider.",
    "agents.runLog.reason.privacy",
  ],
]);

/**
 * One literal key per code. Written out rather than built from the code so
 * the catalogue coverage test sees every key in use; typed against the code
 * list, so a new code without a key fails to compile.
 */
const RUN_LOG_KEYS: Readonly<Record<AgentRunLogCode, string>> = {
  agentDisabled: "agents.runLog.agentDisabled",
  aiUnavailable: "agents.runLog.aiUnavailable",
  costCap: "agents.runLog.costCap",
  workspaceBudget: "agents.runLog.workspaceBudget",
  agentBudget: "agents.runLog.agentBudget",
  noTask: "agents.runLog.noTask",
  unknownAction: "agents.runLog.unknownAction",
  denied: "agents.runLog.denied",
  simulated: "agents.runLog.simulated",
  proposed: "agents.runLog.proposed",
  read: "agents.runLog.read",
  applied: "agents.runLog.applied",
  failed: "agents.runLog.failed",
  haltedNoSpend: "agents.runLog.haltedNoSpend",
  ruleDelivered: "agents.runLog.ruleDelivered",
  deliveredHeld: "agents.runLog.deliveredHeld",
  stalenessFlipped: "agents.runLog.stalenessFlipped",
  changesProposed: "agents.runLog.changesProposed",
  divergenceFindings: "agents.runLog.divergenceFindings",
  semanticReview: "agents.runLog.semanticReview",
};

/** A code a newer release wrote is shown by its stored sentence, not a key. */
const isKnownCode = (code: string): code is AgentRunLogCode =>
  (AGENT_RUN_LOG_CODES as readonly string[]).includes(code);

/** The values that are themselves sentences, translated where known. */
const SENTENCE_VALUES = new Set(["reason", "why", "error"]);

/**
 * A sentence value in the reader's language: the executor's own sentences by
 * their key, a domain refusal through the map every refusal screen uses, and
 * anything else as it was written.
 */
function sentence(value: string, t: Translate): string {
  const own = RUN_LOG_SENTENCE_KEYS.get(value);
  if (own !== undefined) {
    return t(own);
  }
  // The code only decides whether the access-refusal shape is replaced, which
  // is the same answer a refused save gets on any other screen.
  return operationMessage(new OperationError("forbidden", value), t);
}

/**
 * One log line for `/admin/agents` (docs/design/agent-run-log-language.md §5):
 * the code through the catalogue, or the stored English sentence for a line
 * written before codes existed or by the Coach and the Champion.
 */
export function runLogText(entry: RunLogLine, t: Translate): string {
  if (!entry.code || !isKnownCode(entry.code)) {
    return entry.message;
  }
  const values: Record<string, string | number> = {};
  let sandboxed = false;
  for (const [name, value] of Object.entries(entry.values ?? {})) {
    if (name === "sandbox") {
      // Set by a sandbox run on a line it would have written; not a hole.
      sandboxed = true;
      continue;
    }
    values[name] =
      SENTENCE_VALUES.has(name) && typeof value === "string"
        ? sentence(value, t)
        : value;
  }
  const line = t(RUN_LOG_KEYS[entry.code], values);
  return sandboxed ? t("agents.runLog.sandboxed", { line }) : line;
}
