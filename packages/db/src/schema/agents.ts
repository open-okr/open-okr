import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { newId } from "../id.ts";
import { AI_PROVIDER_KINDS } from "./ai.ts";
import { MODEL_TIERS } from "./ai-models.ts";
import { aiThreads } from "./ai-threads.ts";
import { workspaceMembers, workspaces } from "./workspaces.ts";

/**
 * The agent runtime (AI-NATIVE-PLAN.md §6.5, §7, P2-T17). See migration
 * 0018 for why `agent_runs` and `proposed_changes` carry no `deleted_at`.
 */
export const AGENT_KINDS = ["coach", "champion", "custom"] as const;
/**
 * When an agent runs.
 *
 * `hourly` arrived at P4-T05a with the Champion's nudge queue. The daily and
 * weekly cadences AI-NATIVE-PLAN.md §6.2 also names land with P4-T05b, which
 * is the task that has something to run on them.
 */
export const AGENT_SCHEDULES = [
  "manual",
  "continuous",
  "nightly",
  "hourly",
  "daily",
  "weekly",
] as const;
export const AGENT_AUTONOMIES = [
  "sandbox",
  "propose",
  "scoped_direct",
] as const;

export type AgentKind = (typeof AGENT_KINDS)[number];
export type AgentSchedule = (typeof AGENT_SCHEDULES)[number];
export type AgentAutonomy = (typeof AGENT_AUTONOMIES)[number];

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().$defaultFn(newId),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  memberId: uuid("member_id")
    .notNull()
    .references(() => workspaceMembers.id),
  name: text("name").notNull(),
  kind: text("kind", { enum: AGENT_KINDS }).notNull().default("custom"),
  persona: text("persona").notNull().default(""),
  planningInstructions: text("planning_instructions").notNull().default(""),
  executionInstructions: text("execution_instructions").notNull().default(""),
  provider: text("provider", { enum: AI_PROVIDER_KINDS }),
  tier: text("tier", { enum: MODEL_TIERS }),
  schedule: text("schedule", { enum: AGENT_SCHEDULES })
    .notNull()
    .default("manual"),
  autonomy: text("autonomy", { enum: AGENT_AUTONOMIES })
    .notNull()
    .default("propose"),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export type Agent = typeof agents.$inferSelect;

export const AGENT_RUN_STATUSES = [
  "planning",
  "running",
  "completed",
  "failed",
  "cancelled",
] as const;
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

/** One decomposed unit of work. Planning writes the whole array once;
 * execution only ever advances `currentTaskIndex` through it. */
export interface AgentTask {
  readonly action: string;
  readonly input: Record<string, unknown>;
  readonly subjectType?: string;
  readonly subjectId?: string;
}

/**
 * What a run's log line says, as a code the screen renders in the reader's
 * language (`agents.runLog.<code>`, docs/design/agent-run-log-language.md).
 */
export const AGENT_RUN_LOG_CODES = [
  "agentDisabled",
  "aiUnavailable",
  "costCap",
  "workspaceBudget",
  "agentBudget",
  "noTask",
  "unknownAction",
  "denied",
  "simulated",
  "proposed",
  "read",
  "applied",
  "failed",
  // The Coach's and the Champion's own lines (0.11.0 F6).
  "haltedNoSpend",
  "ruleDelivered",
  "deliveredHeld",
  "stalenessFlipped",
  "changesProposed",
  "divergenceFindings",
  "semanticReview",
] as const;
export type AgentRunLogCode = (typeof AGENT_RUN_LOG_CODES)[number];

export interface AgentRunLogEntry {
  readonly at: string;
  readonly taskIndex: number;
  readonly kind: "denied" | "simulated" | "proposed" | "applied" | "error";
  /** English, always written: the audit trail and API clients read it. */
  readonly message: string;
  /**
   * Absent on entries written before 0.10.1, and on the Coach's and the
   * Champion's lines written before 0.11.0; a reader then shows `message`. Additive inside
   * `jsonb`, so no migration and a previous release ignores both.
   */
  readonly code?: AgentRunLogCode;
  readonly values?: Readonly<Record<string, string | number>>;
}

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().$defaultFn(newId),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  trigger: text("trigger").notNull(),
  status: text("status", { enum: AGENT_RUN_STATUSES })
    .notNull()
    .default("planning"),
  tasks: jsonb("tasks").notNull().default([]).$type<readonly AgentTask[]>(),
  currentTaskIndex: integer("current_task_index").notNull().default(0),
  log: jsonb("log").notNull().default([]).$type<readonly AgentRunLogEntry[]>(),
  cost: numeric("cost", { precision: 12, scale: 6 }).notNull().default("0"),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type AgentRun = typeof agentRuns.$inferSelect;

export const PROPOSED_CHANGE_STATUSES = [
  "pending",
  "applied",
  "dismissed",
] as const;
export type ProposedChangeStatus = (typeof PROPOSED_CHANGE_STATUSES)[number];

export const proposedChanges = pgTable("proposed_changes", {
  id: uuid("id").primaryKey().$defaultFn(newId),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /**
   * The agent run that produced it, or null for a copilot proposal
   * (P4-T14b-a).
   *
   * A proposal names its origin, a run or a thread, exactly one, and the table's
   * own check constraint enforces that. Inventing an agent run for a question
   * somebody typed would put a run in the run log that nobody scheduled.
   */
  runId: uuid("run_id").references(() => agentRuns.id, {
    onDelete: "cascade",
  }),
  /** The copilot conversation it was proposed in, or null for an agent run. */
  threadId: uuid("thread_id").references(() => aiThreads.id, {
    onDelete: "cascade",
  }),
  action: text("action").notNull(),
  payload: jsonb("payload").notNull().default({}),
  subjectType: text("subject_type"),
  subjectId: uuid("subject_id"),
  status: text("status", { enum: PROPOSED_CHANGE_STATUSES })
    .notNull()
    .default("pending"),
  /**
   * Whether a model wrote this proposal's content (P4-T05c-a).
   *
   * `run_id` already says a proposal came from an agent. This answers the
   * different question a reviewer actually has: who chose the words. METHOD.md
   * §6.5's recovery draft is a template and works with the provider off, so not
   * every agent proposal is AI-generated, and describing one as though it were
   * would overstate what the product did.
   */
  aiGenerated: boolean("ai_generated").notNull().default(false),
  decidedByMemberId: uuid("decided_by_member_id").references(
    () => workspaceMembers.id,
  ),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  /**
   * What applying it returned, as the action's own result.
   *
   * Undo needs it. Reversing a creation means naming the thing that was created,
   * and the applied action's result is the only place that identifier exists.
   */
  result: jsonb("result").$type<Record<string, unknown>>(),
  /**
   * When the member reversed an applied proposal.
   *
   * Not a status. It was applied, and then it was undone, and both are true.
   */
  undoneAt: timestamp("undone_at", { withTimezone: true }),
  /**
   * How to put an applied edit back (plan 0.9.0 L4a): `{ action, payload,
   * expect }`. Read just before the edit's own transaction, because the
   * action returns only an id. `expect` holds the values the edit left, which
   * undo checks first so it never overwrites a later change. Null for a
   * create, whose reverse comes from its result, and before it is applied.
   */
  reversePayload: jsonb("reverse_payload"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type ProposedChange = typeof proposedChanges.$inferSelect;
