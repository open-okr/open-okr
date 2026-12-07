/**
 * Load an archive into a workspace (TECHNICAL-PLAN SS7.3, P6-T05b).
 *
 * **Deterministic remap.** Every uuid in the archive is meaningless in the
 * receiving instance. The import assigns a fresh uuid for each one and
 * rewrites every column and every rich text mention that references it. The
 * map is built once and used everywhere, so two references to the same
 * archived id always land on the same new id.
 *
 * **Members are the exception.** A person with the same email address in
 * both instances is the same person, and their existing member id is reused.
 * Nothing is merged on a name, because two people can share one.
 *
 * **Dry run and real run share every line up to the insert.** A single
 * boolean gate decides whether rows are written. The difference report is
 * the same object in both modes, so the dry run cannot predict something
 * the real run does not do.
 */
import { randomUUID } from "node:crypto";
import { enqueueOutbox, type WorkspaceTx } from "@openokr/db";
import { sql } from "drizzle-orm";
import { generateStorageKey } from "../blobs/provisioning.ts";
import { EMBED_TOPIC, isEmbeddableSubject } from "../embeddings/subjects.ts";
import {
  type AddressKind,
  freshShortId,
  isShortId,
  SHORT_ID_TABLES,
} from "../ids/short.ts";
import {
  ensureKpiAccessBindingsInTx,
  type KpiAccessRepair,
} from "../kpis/access.ts";
import { richTextFromPlainText } from "../rich-text/from-text.ts";
import { RICH_TEXT_SCHEMA_VERSION } from "../rich-text/schema.ts";
import { INDEX_TOPIC } from "../search/subjects.ts";
import type { ReadArchiveResult } from "./archive.ts";
import { EXPORTED_TABLES, isDeferred } from "./policy.ts";

// ── Types ─────────────────────────────────────────────────────────────────

/** What the storage port looks like from here: somewhere to write bytes. */
interface ImportBlobStorage {
  put(key: string, body: Buffer): Promise<unknown>;
}

export interface ImportWorkspaceOptions {
  readonly tx: WorkspaceTx<Record<string, never>>;
  readonly workspaceId: string;
  readonly archive: ReadArchiveResult;
  readonly storage?: ImportBlobStorage;
  readonly dryRun: boolean;
  /** The member running the import, for blob ownership. */
  readonly actorMemberId: string;
}

interface MergedMember {
  readonly email: string;
  readonly name: string;
  readonly archivedId: string;
  readonly existingId: string;
}

export interface ImportDifference {
  readonly created: Record<string, number>;
  readonly merged: readonly MergedMember[];
  readonly skipped: Record<string, number>;
  readonly blobs: number;
  /**
   * Columns an archive from an earlier release carries that this release no
   * longer has, by table. Left out of each row rather than failing it
   * (docs/design/guided-inputs.md §4.7, change 13).
   */
  readonly leftOut: Record<string, string[]>;
  /**
   * Agent proposals the import leaves behind on purpose: the run that made
   * each one does not travel. The Coach and the Champion propose again on
   * their next run, against the moved rows (docs/design/ids-across-a-move.md).
   */
  readonly proposalsLeftBehind: number;
  /**
   * KPIs brought up to the 0.10.0 access model on the way in
   * (docs/design/kpi-access.md §4.1.3, plan 0.11.0 K12). An archive from
   * 0.9.x holds space KPIs with no access context, and spaceless KPI contexts
   * with no standard or owner binding. Both zero for a 0.10.0 archive. A dry
   * run counts the contexts it would create from the archive itself; its
   * binding count is the archive's own view and can differ from the real run.
   */
  readonly kpiAccess: KpiAccessRepair;
}

// ── UUID detection ────────────────────────────────────────────────────────

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

// ── Rich text rewriting ───────────────────────────────────────────────────

/**
 * Columns that hold rich text and need uuid rewriting. Identified by
 * having a companion `*_version` column in the schema, which
 * `portability-policy.test.ts` checks against the database, so a rich text
 * column added to an exported table without a line here fails the build.
 */
export const RICH_TEXT_COLUMNS: ReadonlySet<string> = new Set([
  "workspace_members.bio",
  "goals.description",
  "comments.body",
  "documents.body",
  "document_versions.body",
  "tasks.description",
  "initiatives.description",
  "kpis.description",
  "kpi_trees.description",
  "review_narratives.body",
  "goal_retrospectives.body",
  "check_ins.narrative",
  // The cycle's planning prose: the annual frame and phases 2 and 5.
  "annual_frames.mission",
  "annual_frames.vision",
  "annual_frames.strategy",
  "annual_frames.open_issues",
  "annual_frames.not_doing",
  "cycle_baseline_health.stable",
  "cycle_baseline_health.declining",
  "cycle_baseline_health.business_as_usual",
  "cycle_capacity_notes.cuts",
  // Guided inputs change 11a: the monthly review's prose as documents.
  "okr_sessions.shifts_document",
  "decisions.text_document",
  // Change 11b: the quarterly review's prose.
  "management_answers.body_document",
  // Change 12: the quarterly revalidation's two notes.
  "cycle_revalidations.change_note_document",
  "cycle_revalidations.focus_note_document",
]);

/**
 * Columns that hold a map of rich text documents, one per key: the
 * facilitator's private stage notes since guided-inputs change 11b, and what
 * an agreed annual frame's revised fields held before. The walk above
 * reaches a document's nodes, not the documents inside a map, and leaves a
 * value that is not a document, such as the strategies list, as it is.
 */
export const RICH_TEXT_MAP_COLUMNS: ReadonlySet<string> = new Set([
  "okr_sessions.notes",
  "annual_frame_revisions.before",
]);

/**
 * A one-dimensional Postgres array literal, `{"a","b"}`, for an array column.
 * Every element is quoted, so a comma, a brace or the word NULL inside one
 * stays text, and a null element is written as NULL.
 */
export function postgresArrayLiteral(values: readonly unknown[]): string {
  const elements = values.map((value) =>
    value === null || value === undefined
      ? "NULL"
      : `"${String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`,
  );
  return `{${elements.join(",")}}`;
}

/**
 * Prose an earlier release stored as plain text, beside the document a later
 * one writes (guided-inputs changes 11 and 12). An archive from 0.2 has the
 * plain text alone, and one from 0.3 may have both; 0.4 has no plain column.
 */
const PLAIN_PROSE: readonly {
  readonly table: string;
  readonly plain: string;
  readonly document: string;
}[] = [
  { table: "okr_sessions", plain: "shifts", document: "shifts_document" },
  { table: "decisions", plain: "text", document: "text_document" },
  { table: "management_answers", plain: "body", document: "body_document" },
  { table: "digests", plain: "note", document: "note_document" },
  {
    table: "cycle_revalidations",
    plain: "change_note",
    document: "change_note_document",
  },
  {
    table: "cycle_revalidations",
    plain: "focus_note",
    document: "focus_note_document",
  },
];

/**
 * A row from an archive as this release's table takes it.
 *
 * Plain prose with no document beside it becomes one, by the same rule the
 * data changes used, so prose from an older archive is not lost when its
 * plain column is gone; a stage note stored as a string does too. Then any
 * column the table no longer has is left out and recorded, rather than
 * failing the whole row's insert.
 */
function toTargetShape(
  table: string,
  row: Record<string, unknown>,
  targetColumns: ReadonlySet<string>,
  leftOut: Record<string, string[]>,
): Record<string, unknown> {
  const shaped = { ...row };
  for (const prose of PLAIN_PROSE) {
    if (prose.table !== table || !targetColumns.has(prose.document)) {
      continue;
    }
    const plain = shaped[prose.plain];
    const document = shaped[prose.document];
    if (
      (document === null || document === undefined) &&
      typeof plain === "string" &&
      plain.trim() !== ""
    ) {
      shaped[prose.document] = richTextFromPlainText(plain);
      shaped[`${prose.document}_version`] = RICH_TEXT_SCHEMA_VERSION;
    }
  }
  if (
    table === "okr_sessions" &&
    typeof shaped.notes === "object" &&
    shaped.notes !== null
  ) {
    const notes: Record<string, unknown> = {};
    for (const [stage, note] of Object.entries(
      shaped.notes as Record<string, unknown>,
    )) {
      if (typeof note !== "string") {
        notes[stage] = note;
      } else if (note.trim() !== "") {
        notes[stage] = richTextFromPlainText(note);
      }
    }
    shaped.notes = notes;
  }
  for (const column of Object.keys(shaped)) {
    if (!targetColumns.has(column)) {
      delete shaped[column];
      const list = leftOut[table] ?? [];
      if (!list.includes(column)) {
        list.push(column);
        leftOut[table] = list;
      }
    }
  }
  return shaped;
}

function isRichTextColumn(table: string, column: string): boolean {
  return RICH_TEXT_COLUMNS.has(`${table}.${column}`);
}

/**
 * Walks a rich text document tree and remaps uuids in mention and
 * attachment nodes. Returns a new tree (no mutation).
 */
function remapRichText(
  doc: unknown,
  keyMap: ReadonlyMap<string, string>,
): unknown {
  if (doc === null || doc === undefined) return doc;
  if (typeof doc !== "object") return doc;
  if (Array.isArray(doc)) {
    return doc.map((item) => remapRichText(item, keyMap));
  }

  const node = doc as Record<string, unknown>;
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(node)) {
    if (key === "attrs" && typeof value === "object" && value !== null) {
      const attrs = { ...(value as Record<string, unknown>) };
      // Mention: remap attrs.id (member uuid)
      if (node.type === "mention" && isUuid(attrs.id)) {
        attrs.id = keyMap.get(attrs.id as string) ?? (attrs.id as string);
      }
      // Attachment: remap attrs.blobId
      if (node.type === "attachment" && isUuid(attrs.blobId)) {
        attrs.blobId =
          keyMap.get(attrs.blobId as string) ?? (attrs.blobId as string);
      }
      result[key] = attrs;
    } else if (key === "content" && Array.isArray(value)) {
      result[key] = value.map((child) => remapRichText(child, keyMap));
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Every id of a moved row, rewritten wherever it sits inside a JSON value
 * (docs/design/ids-across-a-move.md).
 *
 * A proposal's payload is the input of the action it proposes, an activity's
 * payload names what it was about, and a check-in snapshot names its key
 * results; each kept the source workspace's ids. A string that is a uuid the
 * key map holds is that row, because two random uuids do not collide, so it
 * is replaced; every other string, number and key is copied as it is. A uuid
 * the archive does not carry is not in the key map and is left alone.
 */
function remapIdsInJson(
  value: unknown,
  keyMap: ReadonlyMap<string, string>,
): unknown {
  if (typeof value === "string") {
    return isUuid(value) ? (keyMap.get(value) ?? value) : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => remapIdsInJson(item, keyMap));
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        remapIdsInJson(item, keyMap),
      ]),
    );
  }
  return value;
}

// ── Key remap builder ─────────────────────────────────────────────────────

interface KeyMapContext {
  readonly tx: WorkspaceTx<Record<string, never>>;
  readonly workspaceId: string;
  readonly archive: ReadArchiveResult;
}

/**
 * Builds the deterministic uuid remap.
 *
 * 1. The archived workspace id maps to the target workspace id.
 * 2. Members are matched by email against the target workspace.
 * 3. Everything else gets a fresh uuid.
 */
async function buildKeyMap(ctx: KeyMapContext): Promise<{
  keyMap: Map<string, string>;
  merged: MergedMember[];
}> {
  const keyMap = new Map<string, string>();
  const merged: MergedMember[] = [];

  // Map the workspace id
  const archivedWorkspaceId = ctx.archive.manifest.workspace.id;
  keyMap.set(archivedWorkspaceId, ctx.workspaceId);

  // Collect all member rows from the archive
  const memberRows = ctx.archive.records.filter(
    (r) => r.r === "row" && r.t === "workspace_members",
  );

  // Load existing members in the target workspace for email matching
  const existingMembers = await ctx.tx.execute<{
    id: string;
    placeholder_email: string | null;
    user_id: string | null;
  }>(sql`
    select wm.id, wm.placeholder_email, wm.user_id
    from workspace_members wm
    where wm.workspace_id = ${ctx.workspaceId}
      and wm.deleted_at is null
  `);

  // Build a lookup: email -> existing member id.
  // Two sources: placeholder_email on the member row, and the user's email
  // for members that have signed in.
  const emailToMemberId = new Map<string, string>();
  for (const existing of existingMembers.rows) {
    if (existing.placeholder_email) {
      emailToMemberId.set(
        existing.placeholder_email.toLowerCase(),
        existing.id,
      );
    }
    if (existing.user_id) {
      const emailRow = await ctx.tx.execute<{ email: string }>(
        sql`select lower(email) as email from users where id = ${existing.user_id}`,
      );
      if (emailRow.rows[0]) {
        emailToMemberId.set(emailRow.rows[0].email, existing.id);
      }
    }
  }

  // Map members: match by email or assign fresh id
  for (const record of memberRows) {
    if (record.r !== "row") continue;
    const archivedId = String(record.d.id);
    const email = String(
      record.d.placeholder_email ?? record.d.email ?? "",
    ).toLowerCase();
    const name = String(record.d.name ?? "");

    if (email && emailToMemberId.has(email)) {
      const existingId = emailToMemberId.get(email) as string;
      keyMap.set(archivedId, existingId);
      merged.push({ email, name, archivedId, existingId });
    } else {
      keyMap.set(archivedId, randomUUID());
    }
  }

  // **A built-in role maps onto the target's own** (P8-G13a). The target
  // workspace was provisioned with its four roles, and the archive carries
  // four with the same `builtin_key`, which the unique index refuses. Left
  // alone, the role insert is skipped and every member row pointing at it
  // then fails its foreign key and is skipped too: a move that silently
  // carried nobody across, which is how this was found.
  //
  // Matched by `builtin_key` rather than by name, because a workspace may
  // rename Admin and still mean Admin. A role an administrator added carries
  // no key, collides with nothing and imports as itself.
  const archivedRoles = ctx.archive.records.filter(
    (r) => r.r === "row" && r.t === "workspace_roles" && r.d.builtin_key,
  );
  if (archivedRoles.length > 0) {
    const existingRoles = await ctx.tx.execute<{
      id: string;
      builtin_key: string | null;
    }>(sql`
      select id, builtin_key from workspace_roles
       where workspace_id = ${ctx.workspaceId}
         and deleted_at is null
         and builtin_key is not null
    `);
    const byKey = new Map(
      existingRoles.rows.map((row) => [row.builtin_key as string, row.id]),
    );
    for (const record of archivedRoles) {
      if (record.r !== "row") continue;
      const existingId = byKey.get(String(record.d.builtin_key));
      if (existingId) {
        keyMap.set(String(record.d.id), existingId);
      }
    }
  }

  await mapExistingAccessGroups(ctx, keyMap, merged);

  // Collect every other uuid in the archive and assign fresh ids
  for (const record of ctx.archive.records) {
    if (record.r !== "row") continue;
    for (const [column, value] of Object.entries(record.d)) {
      if (isUuid(value) && !keyMap.has(value)) {
        // The workspace_id column always maps to the target
        if (column === "workspace_id") {
          keyMap.set(value, ctx.workspaceId);
        } else {
          keyMap.set(value, randomUUID());
        }
      }
    }
  }

  // Also map blob ids from blob records
  for (const record of ctx.archive.records) {
    if (record.r !== "blob") continue;
    if (isUuid(record.id) && !keyMap.has(record.id)) {
      keyMap.set(record.id, randomUUID());
    }
  }

  return { keyMap, merged };
}

/**
 * **The archive's `workspace_standard` group, and a matched member's own
 * `member` group, map onto the ones the target already has.** Each is one
 * per workspace or one per member under a unique index (migration 0009), so
 * the archived row collides and is skipped. Left alone, every binding naming
 * it then failed its foreign key: a goal, a space or a task the source shared
 * with everyone arrived shared with nobody, and a person matched by email
 * lost every goal they champion. Mapping the id puts each binding on the
 * group that means the same thing here, so the archive's own grants land and
 * nothing beyond them.
 *
 * A space's `space_standard` group needs nothing: its space arrives with a
 * fresh id, so it collides with nothing. No code writes an `anonymous` group,
 * so there is none to collide with.
 */
async function mapExistingAccessGroups(
  ctx: KeyMapContext,
  keyMap: Map<string, string>,
  merged: readonly MergedMember[],
): Promise<void> {
  const archivedGroups = ctx.archive.records.flatMap((record) =>
    record.r === "row" &&
    record.t === "access_groups" &&
    record.d.deleted_at == null &&
    (record.d.kind === "workspace_standard" || record.d.kind === "member")
      ? [record.d as Record<string, unknown>]
      : [],
  );
  if (archivedGroups.length === 0) return;

  const matchedMembers = new Set(merged.map((member) => member.existingId));
  const existing = await ctx.tx.execute<{
    id: string;
    kind: string;
    member_id: string | null;
  }>(sql`
    select id, kind, member_id from access_groups
     where workspace_id = ${ctx.workspaceId}
       and deleted_at is null
       and kind in ('workspace_standard', 'member')
  `);
  const standard = existing.rows.find(
    (row) => row.kind === "workspace_standard",
  )?.id;
  const memberGroup = new Map(
    existing.rows
      .filter((row) => row.kind === "member" && row.member_id)
      .map((row) => [row.member_id as string, row.id]),
  );

  for (const group of archivedGroups) {
    const archivedId = String(group.id);
    if (group.kind === "workspace_standard") {
      if (standard) keyMap.set(archivedId, standard);
      continue;
    }
    // Only a member matched by email can already have a group here. Anybody
    // else arrives as a new member, whose group arrives with them.
    const targetMember = keyMap.get(String(group.member_id));
    if (!targetMember || !matchedMembers.has(targetMember)) continue;
    const targetGroup = memberGroup.get(targetMember);
    if (targetGroup) keyMap.set(archivedId, targetGroup);
  }
}

// ── Row remapping ─────────────────────────────────────────────────────────

function remapRow(
  table: string,
  row: Record<string, unknown>,
  keyMap: ReadonlyMap<string, string>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [column, value] of Object.entries(row)) {
    // Null out deferred columns (written in a second pass)
    if (isDeferred(table, column)) {
      result[column] = null;
      continue;
    }

    // Null out foreign keys to excluded tables. The `users` table is
    // instance-level and not in the archive, so a member's user_id must
    // be null until somebody claims the membership by registering. Same
    // shape as the FlowyTeam importer's placeholder members.
    if (table === "workspace_members" && column === "user_id") {
      result[column] = null;
      continue;
    }

    // Remap uuid values through the key map
    if (isUuid(value)) {
      result[column] = keyMap.get(value) ?? value;
      continue;
    }

    // Rewrite rich text columns
    if (isRichTextColumn(table, column) && value !== null) {
      // The walk below reaches an entity link's id too, which this does not.
      result[column] = remapIdsInJson(remapRichText(value, keyMap), keyMap);
      continue;
    }
    if (
      RICH_TEXT_MAP_COLUMNS.has(`${table}.${column}`) &&
      typeof value === "object" &&
      value !== null
    ) {
      // A note still stored as text, from before the backfill, has no node
      // to rewrite and passes through as it is.
      result[column] = remapIdsInJson(
        Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, doc]) => [
            key,
            remapRichText(doc, keyMap),
          ]),
        ),
        keyMap,
      );
      continue;
    }

    result[column] = remapIdsInJson(value, keyMap);
  }

  return result;
}

// ── Short identifiers ─────────────────────────────────────────────────────

/** The kind of thing each table with a short identifier holds. */
const SHORT_ID_KIND_OF: ReadonlyMap<string, AddressKind> = new Map(
  Object.entries(SHORT_ID_TABLES).map(([kind, table]) => [
    table,
    kind as AddressKind,
  ]),
);

/**
 * The short identifier a moved row arrives with (docs/design/short-ids.md S8).
 *
 * **Kept where it can be**, so a link somebody shared before the move still
 * opens the same thing after it. A fresh one where it cannot: the target
 * workspace already gives that address to something else, which the unique
 * index would otherwise refuse and the insert below would count as skipped,
 * losing the row over its address. A fresh one too where the archive has
 * none, because it came from a release before 0.7.0, or has something that is
 * not a short identifier at all: an archive is a file anybody could edit.
 */
async function arrivingShortId(
  tx: WorkspaceTx<Record<string, never>>,
  workspaceId: string,
  kind: AddressKind,
  archived: unknown,
): Promise<string> {
  if (typeof archived === "string" && isShortId(archived)) {
    const taken = await tx.execute(
      sql`select 1 from ${sql.identifier(SHORT_ID_TABLES[kind])}
           where workspace_id = ${workspaceId}
             and short_id = ${archived}
           limit 1`,
    );
    if (taken.rows.length === 0) {
      return archived;
    }
  }
  return freshShortId(tx, kind, workspaceId);
}

// ── The import ────────────────────────────────────────────────────────────

/**
 * The tables whose rows the search index holds, by the entity type the index
 * worker reads them as (completeness review M-31).
 *
 * An import writes rows straight into these tables rather than through the
 * Operation pipeline's per-write enqueue, and `policy.ts` says the index is
 * "rebuilt after load". Nothing rebuilt it, so a workspace moved between
 * instances arrived with every goal, document and comment present and search
 * returning nothing. The embedding index had the same gap.
 */
const INDEXED_TABLES: Readonly<Record<string, string>> = {
  goals: "goal",
  key_results: "key_result",
  kpis: "kpi",
  initiatives: "initiative",
  tasks: "task",
  documents: "document",
  comments: "comment",
  check_ins: "check_in",
  okr_sessions: "session",
};

export async function importWorkspace(
  options: ImportWorkspaceOptions,
): Promise<ImportDifference> {
  const { tx, workspaceId, archive, dryRun } = options;

  // Build the key map
  const { keyMap, merged } = await buildKeyMap({
    tx,
    workspaceId,
    archive,
  });

  const created: Record<string, number> = {};
  const skipped: Record<string, number> = {};
  const leftOut: Record<string, string[]> = {};
  let proposalsLeftBehind = 0;
  // Rows this run actually wrote, per indexed table, for the enqueue at the end.
  const written = new Map<string, string[]>();
  const deferredUpdates: {
    table: string;
    id: string;
    column: string;
    value: string;
  }[] = [];

  // Group archive rows by table
  const rowsByTable = new Map<string, Record<string, unknown>[]>();
  for (const record of archive.records) {
    if (record.r !== "row") continue;
    const existing = rowsByTable.get(record.t) ?? [];
    existing.push(record.d);
    rowsByTable.set(record.t, existing);
  }

  // Insert in topological order
  for (const table of EXPORTED_TABLES) {
    const rows = rowsByTable.get(table);
    if (!rows || rows.length === 0) continue;

    // The table's columns as this release has them, asked of the database
    // rather than listed: an array column takes an array literal, and a
    // column an older archive carries that this release dropped is left out.
    const columnTypes = (
      await tx.execute<{ column_name: string; data_type: string }>(
        sql`select column_name, data_type from information_schema.columns
             where table_schema = 'public' and table_name = ${table}`,
      )
    ).rows;
    const targetColumns = new Set(columnTypes.map((row) => row.column_name));
    const arrayColumns = new Set(
      columnTypes
        .filter((row) => row.data_type === "ARRAY")
        .map((row) => row.column_name),
    );

    let tableCreated = 0;
    let tableSkipped = 0;

    for (const raw of rows) {
      // An agent's proposal names its run, which the archive does not carry,
      // and the origin check will not let the import empty it. Left behind
      // and counted, rather than failing the insert and counting as skipped.
      if (table === "proposed_changes" && raw.run_id) {
        proposalsLeftBehind += 1;
        continue;
      }
      const remapped = toTargetShape(
        table,
        remapRow(table, raw, keyMap),
        targetColumns,
        leftOut,
      );
      const remappedId = String(remapped.id);

      const shortIdKind = SHORT_ID_KIND_OF.get(table);
      if (shortIdKind && targetColumns.has("short_id")) {
        remapped.short_id = await arrivingShortId(
          tx,
          workspaceId,
          shortIdKind,
          remapped.short_id,
        );
      }

      // Collect deferred column values for the second pass
      for (const [column, value] of Object.entries(raw)) {
        if (isDeferred(table, column) && isUuid(value)) {
          const mapped = keyMap.get(value);
          if (mapped) {
            deferredUpdates.push({
              table,
              id: remappedId,
              column,
              value: mapped,
            });
          }
        }
      }

      // Skip rows that already exist in the target: merged members, and
      // any row whose remapped id is already present (re-import or
      // provisioning-created rows like the workspace's own access_context).
      const isMergedMember =
        table === "workspace_members" &&
        merged.some((m) => m.existingId === remappedId);

      if (isMergedMember) {
        tableSkipped++;
        continue;
      }

      if (dryRun) {
        // Dry-run counts everything non-merged as created. The real run
        // uses ON CONFLICT DO NOTHING which may skip rows that collide on
        // a unique constraint other than the primary key (e.g. an
        // access_context already provisioned for the workspace). The
        // difference is small and the dry-run report says "at most".
        tableCreated++;
        continue;
      }

      // Serialise array/object values as strings before interpolation.
      // Drizzle's sql template tag treats JS arrays as SQL tuples `(a, b)`.
      // A `jsonb` column, `session_dates` and `levels` among them, takes the
      // value as JSON. A Postgres array column takes an array literal: sent
      // as JSON it refused the insert, and the row was counted as skipped,
      // which lost every revision of an agreed annual frame and a
      // workspace's own AI models in a move.
      const columns = Object.keys(remapped);
      const values = columns.map((column) => {
        const v = remapped[column];
        if (Array.isArray(v) && arrayColumns.has(column)) {
          return postgresArrayLiteral(v);
        }
        return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
      });

      const columnList = columns
        .map((c) => sql.identifier(c))
        .reduce(
          (acc, col, i) => (i === 0 ? sql`${col}` : sql`${acc}, ${col}`),
          sql``,
        );
      const valueList = values.reduce(
        (acc, val, i) => (i === 0 ? sql`${val}` : sql`${acc}, ${val}`),
        sql``,
      );

      // Each insert is wrapped in a savepoint so a foreign-key violation
      // (e.g. a binding referencing a group that was skipped by ON
      // CONFLICT) does not abort the whole transaction. Postgres requires
      // a ROLLBACK TO SAVEPOINT after any error inside a transaction.
      const sp = `sp_${table}_${tableCreated + tableSkipped}`;
      await tx.execute(sql.raw(`SAVEPOINT ${sp}`));
      try {
        // openokr:allow-mutation: the calling Operation's own transaction.
        const result = await tx.execute(
          sql`INSERT INTO ${sql.identifier(table)} (${columnList}) VALUES (${valueList}) ON CONFLICT DO NOTHING`,
        );
        await tx.execute(sql.raw(`RELEASE SAVEPOINT ${sp}`));
        if ((result.rowCount ?? 0) > 0) {
          tableCreated++;
          if (table in INDEXED_TABLES) {
            const ids = written.get(table) ?? [];
            ids.push(remappedId);
            written.set(table, ids);
          }
        } else {
          tableSkipped++;
        }
      } catch {
        await tx.execute(sql.raw(`ROLLBACK TO SAVEPOINT ${sp}`));
        tableSkipped++;
      }
    }

    if (tableCreated > 0) created[table] = tableCreated;
    if (tableSkipped > 0) skipped[table] = tableSkipped;
  }

  // Second pass: deferred columns
  let kpiAccess: KpiAccessRepair = dryRun
    ? predictKpiAccessRepair(archive)
    : { contextsCreated: 0, bindingsAdded: 0 };
  if (!dryRun) {
    for (const update of deferredUpdates) {
      // Only update rows we actually inserted (skip merged members)
      const exists = await tx.execute<{ n: string }>(
        sql`select count(*)::text as n from ${sql.identifier(update.table)} where id = ${update.id}`,
      );
      if (Number(exists.rows[0]?.n) === 0) continue;

      // openokr:allow-mutation: the calling Operation's own transaction.
      await tx.execute(
        sql`update ${sql.identifier(update.table)} set ${sql.identifier(update.column)} = ${update.value} where id = ${update.id}`,
      );
    }

    // Every KPI that arrived gets its own access context and the standard and
    // owner bindings, before the index rebuild is queued so the worker
    // resolves the new context (kpi-access.md §4.1.3).
    kpiAccess = await repairImportedKpiAccess(
      tx,
      workspaceId,
      written.get("kpis") ?? [],
    );

    // Rebuild the search and embedding projections for what arrived, through
    // the outbox in this same transaction, which is the only way a write may
    // cause a side effect. After the deferred pass, so the index worker reads
    // each row with its parent pointers already set.
    for (const [table, ids] of written) {
      const entityType = INDEXED_TABLES[table] as string;
      for (const entityId of ids) {
        const payload = { workspaceId, entityType, entityId };
        await enqueueOutbox(tx, {
          topic: INDEX_TOPIC,
          payload,
          idempotencyKey: `${INDEX_TOPIC}:${entityType}:${entityId}:import:${randomUUID()}`,
        });
        if (isEmbeddableSubject(entityType)) {
          await enqueueOutbox(tx, {
            topic: EMBED_TOPIC,
            payload,
            idempotencyKey: `${EMBED_TOPIC}:${entityType}:${entityId}:import:${randomUUID()}`,
          });
        }
      }
    }
  }

  // Blob re-upload
  let blobCount = 0;
  const blobRecords = archive.records.filter((r) => r.r === "blob");
  for (const record of blobRecords) {
    if (record.r !== "blob") continue;
    blobCount++;

    if (dryRun || !options.storage) continue;

    const archivedBlobId = record.id;
    const remappedBlobId = keyMap.get(archivedBlobId) ?? archivedBlobId;
    const bytes = Buffer.from(record.b, "base64");

    // The row the import just wrote. Its bytes go under a fresh key in this
    // workspace's own prefix: the archived key named the old workspace, and
    // reusing it would put two workspaces' files under one name.
    const blobRow = await tx.execute<{ filename: string }>(
      sql`select filename from blobs where id = ${remappedBlobId}`,
    );
    const row = blobRow.rows[0];
    if (!row) continue;

    const storageKey = generateStorageKey(workspaceId, row.filename);
    await options.storage.put(storageKey, bytes);
    // The thumbnail key goes too (completeness review M-24). It named an
    // object under the old workspace's prefix, the archive carries the file
    // and not the preview made of it, and a restored image showing its type
    // icon is better than one pointing across a tenant boundary.
    // openokr:allow-mutation: the calling Operation's own transaction.
    await tx.execute(
      sql`update blobs set storage_key = ${storageKey}, thumbnail_key = null where id = ${remappedBlobId}`,
    );
  }

  return {
    created,
    merged,
    skipped,
    blobs: blobCount,
    leftOut,
    proposalsLeftBehind,
    kpiAccess,
  };
}

/**
 * K12 steps 1 to 5 over the KPIs this run wrote. Steps 1 to 3 are
 * `ensureKpiAccessBindingsInTx`. Step 5 moves every imported activity about
 * one of these KPIs onto the KPI's context. An archive's activity sits on
 * none (0.9.x) or on the source's workspace context (what 0.10.x wrote for a
 * KPI with no context). The source's workspace context is not carried: the
 * target keeps its own, so the remap leaves that id pointing at no row and a
 * "workspace context" test cannot match it. Any context other than the
 * KPI's own is therefore moved. A KPI activity written since 0.10.0 is on the
 * KPI's context already, and the remap keeps it there.
 */
async function repairImportedKpiAccess(
  tx: WorkspaceTx<Record<string, never>>,
  workspaceId: string,
  kpiIds: readonly string[],
): Promise<KpiAccessRepair> {
  let contextsCreated = 0;
  let bindingsAdded = 0;
  if (kpiIds.length === 0) {
    return { contextsCreated, bindingsAdded };
  }
  const live = await tx.execute<{ id: string }>(
    sql`select id from kpis
         where workspace_id = ${workspaceId}
           and deleted_at is null
           and id = any(${postgresArrayLiteral(kpiIds)}::uuid[])`,
  );
  for (const { id: kpiId } of live.rows) {
    const repair = await ensureKpiAccessBindingsInTx(tx, {
      workspaceId,
      kpiId,
    });
    contextsCreated += repair.contextsCreated;
    bindingsAdded += repair.bindingsAdded;
  }
  // openokr:allow-mutation: the calling Operation's own transaction.
  await tx.execute(
    sql`update activities a
           set context_id = c.id
          from access_contexts c
         where c.workspace_id = a.workspace_id
           and c.resource_type = 'kpi'
           and c.resource_id = a.subject_id
           and c.deleted_at is null
           and a.workspace_id = ${workspaceId}
           and a.subject_type = 'kpi'
           and a.subject_id = any(${postgresArrayLiteral(kpiIds)}::uuid[])
           and a.context_id is distinct from c.id`,
  );
  return { contextsCreated, bindingsAdded };
}

/**
 * What `repairImportedKpiAccess` would do, read from the archive alone, for a
 * dry run that writes nothing. The context count is exact. The binding count
 * reads the archive's own groups and bindings.
 */
function predictKpiAccessRepair(archive: ReadArchiveResult): KpiAccessRepair {
  const rows = (table: string) =>
    archive.records.flatMap((record) =>
      record.r === "row" && record.t === table
        ? [record.d as Record<string, unknown>]
        : [],
    );
  const live = (row: Record<string, unknown>) => row.deleted_at == null;
  const contextOf = new Map<string, string>();
  for (const row of rows("access_contexts")) {
    if (live(row) && row.resource_type === "kpi") {
      contextOf.set(String(row.resource_id), String(row.id));
    }
  }
  const standardGroups = new Set<string>();
  for (const row of rows("access_groups")) {
    if (live(row) && row.kind === "workspace_standard") {
      standardGroups.add(String(row.id));
    }
  }
  const humans = new Set<string>();
  for (const row of rows("workspace_members")) {
    if (live(row) && row.kind !== "agent") {
      humans.add(String(row.id));
    }
  }
  const standardOn = new Set<string>();
  const ownerOn = new Set<string>();
  for (const row of rows("access_bindings")) {
    if (!live(row)) continue;
    const context = String(row.context_id);
    if (row.tag == null && standardGroups.has(String(row.group_id))) {
      standardOn.add(context);
    }
    if (row.tag === "owner") {
      ownerOn.add(context);
    }
  }

  let contextsCreated = 0;
  let bindingsAdded = 0;
  for (const kpi of rows("kpis")) {
    if (!live(kpi)) continue;
    const owner = kpi.owner_member_id ? String(kpi.owner_member_id) : null;
    const context = contextOf.get(String(kpi.id));
    if (!context) {
      contextsCreated += 1;
      bindingsAdded += 1 + (owner ? 1 : 0);
      continue;
    }
    if (!standardOn.has(context)) bindingsAdded += 1;
    if (owner && humans.has(owner) && !ownerOn.has(context)) bindingsAdded += 1;
  }
  return { contextsCreated, bindingsAdded };
}
