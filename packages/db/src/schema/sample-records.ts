import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { newId } from "../id.ts";
import { workspaces } from "./workspaces.ts";

/**
 * The kinds of root the sample company builder records
 * (docs/design/sample-data-removal.md S2). Children go with their root, so
 * they are never listed here. Migration 0180's check names the same list.
 */
export const SAMPLE_SUBJECT_TYPES = [
  "member",
  "space",
  "cycle",
  "goal",
  "kpi_category",
  "kpi_tree",
  "kpi",
  "session",
  "workflow_issue",
  "workflow_priority",
] as const;
export type SampleSubjectType = (typeof SAMPLE_SUBJECT_TYPES)[number];

/**
 * The sample ledger (migration 0180, design S1). A row is sample when this
 * table names it, and nothing else decides that.
 */
export const sampleRecords = pgTable("sample_records", {
  id: uuid("id").primaryKey().$defaultFn(newId),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** One load of the sample. A second load after a removal is a new one. */
  loadId: uuid("load_id").notNull(),
  subjectType: text("subject_type", { enum: SAMPLE_SUBJECT_TYPES }).notNull(),
  /** A row in the table `subjectType` names. No foreign key: nine tables. */
  subjectId: uuid("subject_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  /** Set by `workspace.removeSample` when the root was soft-deleted. */
  removedAt: timestamp("removed_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export type SampleRecord = typeof sampleRecords.$inferSelect;
