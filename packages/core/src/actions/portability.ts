/**
 * Workspace portability actions (TECHNICAL-PLAN §7.3, P6-T05a).
 *
 * **One action, and it both reads everything and records that it did.** An
 * archive is the whole workspace, so it is a write in the sense that matters:
 * §8.2 wants an audit row naming who took a copy of a company's OKR history,
 * and §7.3 wants the `export_runs` row a person comes back to. So this is a
 * write action whose `load` phase builds the archive on the Operation's own
 * transaction, and whose `execute` records the run.
 *
 * **Built on the Operation's transaction, not a second one.** Row-level
 * security is keyed on a transaction-local setting, so the archive has to be
 * read inside a transaction that has one, and opening a second inside the
 * first would be both wrong and unnecessary: `load` already runs in the
 * writing transaction, against freshly loaded rows, which is exactly where
 * `packages/core/src/operations/operation.ts` says authorisation and reading
 * belong.
 *
 * **`full`, because the archive is not a view of the workspace but the
 * workspace.** `exports.list` settled the smaller version of this argument at
 * P5-T15: bulk extraction is its own act, and `edit` was too low even for one
 * list. A file holding every objective, check-in, comment and document is an
 * admin decision.
 *
 * **The bytes come back in the result.** The same trade `exports.list` makes
 * for a small file: the action has built it, and a download route would build
 * it again to answer a question this answer already holds. The writer refuses
 * an archive over its own memory ceiling by name, so the size of that result
 * is bounded rather than hopeful.
 */
import { createHash } from "node:crypto";
import {
  activeOnly,
  exportRuns,
  withWorkspace,
  workspaceImports,
  workspaceMembers,
} from "@openokr/db";
import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { OperationError } from "../operations/operation.ts";
import {
  ArchiveError,
  MAX_ARCHIVE_BYTES,
  MIN_PASSPHRASE_LENGTH,
  readArchive,
} from "../portability/archive.ts";
import {
  type ExportWorkspaceResult,
  exportWorkspace,
} from "../portability/export.ts";
import {
  type ImportDifference,
  importWorkspace,
} from "../portability/import.ts";
import { rootKeyFingerprint } from "../secrets/key-ring.ts";
import { defineReadAction, defineWriteAction } from "./define.ts";

/** `workspace-<slug>-<date>.okr`, which is what somebody downloads. */
function archiveFilename(slug: string, at: Date): string {
  const day = at.toISOString().slice(0, 10);
  const safe = slug.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  return `workspace-${safe}-${day}.okr`;
}

export const exportArchive = defineWriteAction({
  name: "workspace.exportArchive",
  summary:
    "Exports the whole workspace as a versioned, checksummed, encrypted archive. Audited.",
  input: z.object({
    /**
     * Whether to carry the bytes of every file, not only the rows.
     *
     * True is the answer for a migration and false is the answer for somebody
     * checking what an archive contains, because the rows are a few megabytes
     * and the files can be most of the workspace.
     */
    includeFiles: z.boolean().default(true),
    /**
     * What the archive is sealed under (completeness review H-18). Any
     * instance given it can open the archive; none can without it. Never
     * stored: the person exporting keeps it with the file.
     */
    passphrase: z.string().min(MIN_PASSPHRASE_LENGTH).max(1024),
  }),
  output: z.object({
    runId: z.uuid(),
    filename: z.string(),
    /** The archive itself, base64. */
    archiveBase64: z.string(),
    bytes: z.number().int(),
    /** SHA-256 of the file, hex. What a person checks the download against. */
    digest: z.string(),
    /** Rows per table, as the manifest records them. */
    counts: z.record(z.string(), z.number().int()),
    blobs: z.object({
      count: z.number().int(),
      bytes: z.number().int(),
    }),
    /** Files whose bytes could not be read, named rather than dropped. */
    missingFiles: z.array(z.object({ id: z.string(), filename: z.string() })),
  }),
  access: ACCESS_LEVELS.full,
  operation: (context, input) => {
    /** Filled by `load` and read by `execute`, in that order, one transaction. */
    let built: ExportWorkspaceResult | undefined;

    return {
      requires: ACCESS_LEVELS.full,
      async load({ tx, workspaceId }) {
        const ring = context.ring;
        try {
          built = await exportWorkspace({
            tx,
            workspaceId,
            passphrase: input.passphrase,
            // The key's fingerprint names the instance without naming
            // anything about it: not a hostname, not a secret, and stable
            // across restarts. The archive no longer needs the key itself.
            instance: ring
              ? rootKeyFingerprint(ring.current.key.toString("base64"))
              : "unkeyed",
            ...(input.includeFiles && context.storage
              ? { storage: context.storage }
              : {}),
          });
        } catch (error) {
          if (error instanceof ArchiveError) {
            throw new OperationError("forbidden", error.message);
          }
          throw error;
        }
        return undefined;
      },

      async execute({ tx, workspaceId, actor }) {
        if (!built) {
          throw new OperationError(
            "forbidden",
            "The archive was not built, so there is nothing to record.",
          );
        }
        if (!actor.memberId) {
          throw new OperationError(
            "forbidden",
            "An export belongs to the member who asked for it.",
          );
        }

        const filename = archiveFilename(
          built.manifest.workspace.slug,
          new Date(built.manifest.createdAt),
        );

        // openokr:allow-mutation: the calling Operation's own transaction.
        const [run] = await tx
          .insert(exportRuns)
          .values({
            workspaceId,
            kind: "archive",
            // `list` is not nullable and an archive is not a list, so it
            // carries the kind again rather than a list name that would read
            // as one.
            list: "archive",
            // Not a spreadsheet. The column's enum is `csv` or `xlsx`, so this
            // says `csv` and the filename says what it really is, which is the
            // shape §4's own row description accepts for an archive joining a
            // list's lifecycle.
            format: "csv",
            requestedById: actor.memberId,
            // Ready, not queued: it is built and it is in this answer. A
            // queued row would tell somebody to come back for a file nothing
            // is going to write.
            state: "ready",
            rowCount: Object.values(built.manifest.counts).reduce(
              (sum, count) => sum + count,
              0,
            ),
            filename,
            finishedAt: new Date(),
          })
          .returning({ id: exportRuns.id });
        const runId = (run as { id: string }).id;

        return {
          result: {
            runId,
            filename,
            archiveBase64: built.bytes.toString("base64"),
            bytes: built.bytes.byteLength,
            digest: built.digest,
            counts: built.manifest.counts,
            blobs: built.manifest.blobs,
            missingFiles: built.missingBlobs.map((blob) => ({
              id: blob.id,
              filename: blob.filename,
            })),
          },
          activity: {
            kind: "export.taken",
            subjectType: "workspace",
            subjectId: workspaceId,
            payload: {
              list: "archive",
              format: "archive",
              rowCount: Object.values(built.manifest.counts).reduce(
                (sum, count) => sum + count,
                0,
              ),
            },
          },
          audit: {
            action: "workspace.exportArchive",
            targetType: "workspace",
            targetId: workspaceId,
            payload: {
              runId,
              filename,
              digest: built.digest,
              bytes: built.bytes.byteLength,
              files: built.manifest.blobs.count,
              missingFiles: built.missingBlobs.length,
              limit: MAX_ARCHIVE_BYTES,
            },
          },
        };
      },
    };
  },
});

// ── Import ────────────────────────────────────────────────────────────────

const mergedMemberSchema = z.object({
  email: z.string(),
  name: z.string(),
  archivedId: z.string(),
  existingId: z.string(),
});

const importDifferenceSchema = z.object({
  created: z.record(z.string(), z.number().int()),
  merged: z.array(mergedMemberSchema),
  skipped: z.record(z.string(), z.number().int()),
  blobs: z.number().int(),
  /**
   * Columns an earlier release's archive carries that this one dropped, by
   * table, left out of each row. Empty for a report stored before 0.4.
   */
  leftOut: z.record(z.string(), z.array(z.string())).default({}),
  /**
   * Agent proposals left behind on purpose: the run that made each one does
   * not travel. Zero for a report stored before this field existed.
   */
  proposalsLeftBehind: z.number().int().default(0),
  /**
   * KPIs given their own access context and bindings on the way in, because
   * the archive came from a release before 0.10.0 (kpi-access.md §4.1.3).
   * Zero for a report stored before this field existed.
   */
  kpiAccess: z
    .object({
      contextsCreated: z.number().int(),
      bindingsAdded: z.number().int(),
    })
    .default({ contextsCreated: 0, bindingsAdded: 0 }),
});

/**
 * Imports a workspace archive (TECHNICAL-PLAN SS7.3, P6-T05b).
 *
 * **Dry run by default.** The difference report names what would be created
 * and what would merge, before anything is written. The real run produces the
 * same report through the same code path, so the two cannot disagree.
 *
 * **Idempotent.** A re-import of the same archive (identified by its SHA-256
 * digest) returns the stored report from the first run.
 */
/** How many archive runs the Backups screen lists (backups-screen.md U3). */
const ARCHIVE_HISTORY_LIMIT = 50;

/**
 * Every archive taken of this workspace, newest first (docs/design/
 * backups-screen.md U3, plan 0.7.0 U3).
 *
 * **Every administrator's, not only the reader's.** Somebody taking the whole
 * workspace is something the others should be able to see without searching
 * the audit log. `full`, the level the archive itself needs. The file is not
 * kept, so this is a record of what was taken, never a way to take it again.
 */
export const listArchives = defineReadAction({
  name: "workspace.listArchives",
  summary:
    "Every archive taken of this workspace, newest first: who took it, when, the file's name and the rows it held. The files themselves are not kept.",
  input: z.object({}),
  output: z.object({
    archives: z.array(
      z.object({
        id: z.uuid(),
        takenAt: z.string(),
        takenByName: z.string().nullable(),
        filename: z.string(),
        rows: z.number().int().nullable(),
      }),
    ),
  }),
  access: ACCESS_LEVELS.full,
  async handler(context) {
    return withWorkspace(
      drizzle(context.pool),
      context.workspaceId,
      async (tx) => {
        const rows = await tx
          .select({
            id: exportRuns.id,
            takenAt: exportRuns.createdAt,
            takenByName: workspaceMembers.name,
            filename: exportRuns.filename,
            rows: exportRuns.rowCount,
          })
          // openokr:allow-raw-read: `full` on the workspace was granted above,
          // and an archive run belongs to the workspace rather than to any one
          // protected aggregate.
          .from(exportRuns)
          .leftJoin(
            workspaceMembers,
            eq(workspaceMembers.id, exportRuns.requestedById),
          )
          .where(
            activeOnly(
              exportRuns,
              and(
                eq(exportRuns.workspaceId, context.workspaceId),
                eq(exportRuns.kind, "archive"),
              ),
            ),
          )
          .orderBy(desc(exportRuns.createdAt))
          .limit(ARCHIVE_HISTORY_LIMIT);
        return {
          archives: rows.map((row) => ({
            id: row.id,
            takenAt: row.takenAt.toISOString(),
            takenByName: row.takenByName,
            filename: row.filename,
            rows: row.rows,
          })),
        };
      },
    );
  },
});

export const importArchive = defineWriteAction({
  name: "workspace.importArchive",
  summary:
    "Imports a workspace from an encrypted archive, with a dry-run mode that predicts the real import.",
  input: z.object({
    archiveBase64: z.string(),
    dryRun: z.boolean().default(true),
    /** The passphrase the archive was exported with. A version 1 archive needs none. */
    passphrase: z.string().max(1024).optional(),
  }),
  output: z.object({
    importId: z.uuid(),
    difference: importDifferenceSchema,
    alreadyImported: z.boolean(),
  }),
  access: ACCESS_LEVELS.full,
  operation: (context, input) => {
    let difference: ImportDifference | undefined;
    let archiveDigest = "";
    let manifest: unknown = {};
    let existingImportId: string | undefined;

    return {
      requires: ACCESS_LEVELS.full,
      async load({ tx, workspaceId, actor }) {
        const archiveBytes = Buffer.from(input.archiveBase64, "base64");
        archiveDigest = createHash("sha256").update(archiveBytes).digest("hex");

        // Idempotency: check if this archive was already imported
        if (!input.dryRun) {
          const existing = await tx
            .select({
              id: workspaceImports.id,
              report: workspaceImports.report,
            })
            .from(workspaceImports)
            .where(
              activeOnly(
                workspaceImports,
                eq(workspaceImports.archiveDigest, archiveDigest),
                eq(workspaceImports.mode, "real"),
              ),
            )
            .limit(1);
          if (existing.length > 0 && existing[0]) {
            difference = existing[0].report as ImportDifference;
            manifest = {};
            existingImportId = existing[0].id;
            return undefined;
          }
        }

        let archive: ReturnType<typeof readArchive> | undefined;
        try {
          archive = readArchive(archiveBytes, {
            ...(input.passphrase ? { passphrase: input.passphrase } : {}),
            ...(context.ring ? { ring: context.ring } : {}),
          });
        } catch (error) {
          if (error instanceof ArchiveError) {
            throw new OperationError("forbidden", error.message);
          }
          throw error;
        }

        manifest = archive.manifest;

        if (!actor.memberId) {
          throw new OperationError(
            "forbidden",
            "An import belongs to the member who asked for it.",
          );
        }

        // Every file's bytes are written back when the host gives a storage
        // port that can write (completeness review H-18). Nothing passed one,
        // so files arrived as rows with no bytes behind them.
        const storage = context.storage;
        difference = await importWorkspace({
          tx,
          workspaceId,
          archive,
          dryRun: input.dryRun,
          actorMemberId: actor.memberId,
          ...(storage?.put
            ? { storage: { put: storage.put.bind(storage) } }
            : {}),
        });

        return undefined;
      },

      async execute({ tx, workspaceId }) {
        if (!difference) {
          throw new OperationError(
            "forbidden",
            "The import did not produce a result.",
          );
        }

        // Already imported: return the stored report, no new row.
        if (existingImportId) {
          return {
            result: {
              importId: existingImportId,
              difference,
              alreadyImported: true,
            },
            activity: {
              kind: "import.archive",
              subjectType: "workspace",
              subjectId: workspaceId,
              payload: {
                mode: "real",
                digest: archiveDigest,
                alreadyImported: true,
              },
            },
            audit: {
              action: "workspace.importArchive",
              targetType: "workspace",
              targetId: workspaceId,
              payload: {
                importId: existingImportId,
                mode: "real",
                digest: archiveDigest,
                alreadyImported: true,
              },
            },
          };
        }

        // openokr:allow-mutation: the calling Operation's own transaction.
        const [row] = await tx
          .insert(workspaceImports)
          .values({
            workspaceId,
            archiveDigest,
            manifest,
            mode: input.dryRun ? "dry_run" : "real",
            status: "done",
            report: difference,
            finishedAt: new Date(),
          })
          .returning({ id: workspaceImports.id });

        const importId = (row as { id: string }).id;

        return {
          result: {
            importId,
            difference,
            alreadyImported: false,
          },
          activity: {
            kind: "import.archive",
            subjectType: "workspace",
            subjectId: workspaceId,
            payload: {
              mode: input.dryRun ? "dry_run" : "real",
              digest: archiveDigest,
            },
          },
          audit: {
            action: "workspace.importArchive",
            targetType: "workspace",
            targetId: workspaceId,
            payload: {
              importId,
              mode: input.dryRun ? "dry_run" : "real",
              digest: archiveDigest,
              created: Object.values(difference.created).reduce(
                (sum, n) => sum + n,
                0,
              ),
              merged: difference.merged.length,
            },
          },
        };
      },
    };
  },
});
