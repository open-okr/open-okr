import {
  activeOnly,
  type WorkspaceTx,
  withContext,
  workspaceMembers,
  workspaces,
} from "@openokr/db";
import {
  isShippedLocale,
  LOCALES,
  type LocaleCode,
  languageName,
} from "@openokr/formats";
import { eq, ne, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { ActionCallContext } from "../actions/define.ts";
import { resolveInstanceDefaultLanguage } from "./workspace-defaults.ts";

export type MemberLanguage = LocaleCode;
export { LOCALES, type LocaleCode, languageName };

const memberIdShape = z.uuid();

/**
 * The signed-in interface and the copilot use the same language preference.
 *
 * The order is the member, then the workspace, then the instance, then
 * English. Until 0.11.0 F2 this called `people.readMember` and
 * `workspace.overview`, five statements on every call, and `review.inbox`,
 * `notifications.list` and every server-rendered page paid them. The member's
 * own language and the workspace's now come back in one statement, and the
 * instance setting is read only when neither is a shipped locale.
 *
 * What the two actions decided is kept. The member's language is anyone's
 * not removed and not suspended, the same rows `people.readMember` answered
 * for. The workspace's counts only when the caller is an active member of it,
 * which is where `workspace.overview` refused everybody else.
 */
export async function resolveMemberLanguage(
  context: Pick<ActionCallContext, "pool" | "workspaceId" | "actor">,
  memberId = context.actor.memberId,
): Promise<LocaleCode> {
  let stored: StoredLanguages | undefined;
  try {
    stored = await withContext(
      drizzle(context.pool),
      {
        workspaceId: context.workspaceId,
        userId: context.actor.userId ?? "",
      },
      (tx) =>
        readStoredLanguages(
          tx,
          context.workspaceId,
          context.actor.userId,
          memberId,
        ),
    );
  } catch {
    // Unreadable: the instance's answer, as for a reader nobody knows.
  }
  if (isShippedLocale(stored?.member)) return stored.member;
  if (isShippedLocale(stored?.workspace)) return stored.workspace;

  try {
    const instance = await resolveInstanceDefaultLanguage(context.pool);
    if (isShippedLocale(instance)) {
      return instance;
    }
  } catch {
    // instance setting unreadable
  }

  return "en";
}

interface StoredLanguages {
  readonly member: string | null;
  readonly workspace: unknown;
}

/** The member's and the workspace's stored languages, in one statement. */
async function readStoredLanguages(
  tx: WorkspaceTx,
  workspaceId: string,
  userId: string | undefined,
  memberId: string | undefined,
): Promise<StoredLanguages> {
  const caller = alias(workspaceMembers, "caller");
  const reader = alias(workspaceMembers, "reader");
  const callerMatch: SQL = userId ? eq(caller.userId, userId) : sql`false`;
  // A malformed id reads no member, as the action's input schema refused it.
  const readerMatch: SQL =
    memberId === undefined
      ? eq(reader.id, caller.id)
      : memberIdShape.safeParse(memberId).success
        ? eq(reader.id, memberId)
        : sql`false`;
  const [row] = await tx
    .select({
      member: reader.language,
      callerId: caller.id,
      settings: workspaces.settings,
    })
    // openokr:allow-raw-read: only the workspace's language setting is read,
    // and only when the caller joins below as one of its active members.
    .from(workspaces)
    .leftJoin(
      caller,
      activeOnly(
        caller,
        eq(caller.workspaceId, workspaces.id),
        callerMatch,
        eq(caller.status, "active"),
      ),
    )
    .leftJoin(
      reader,
      activeOnly(
        reader,
        eq(reader.workspaceId, workspaces.id),
        readerMatch,
        ne(reader.status, "suspended"),
      ),
    )
    .where(activeOnly(workspaces, eq(workspaces.id, workspaceId)))
    .limit(1);
  if (!row) {
    return { member: null, workspace: undefined };
  }
  return {
    member: row.member,
    workspace: row.callerId
      ? (row.settings as { readonly language?: unknown } | null)?.language
      : undefined,
  };
}

/** A drafting sweep already runs under its workspace's transaction. */
export async function resolveDraftLanguageInTx(
  tx: WorkspaceTx,
  workspaceId: string,
  recipientMemberId?: string | null,
): Promise<LocaleCode> {
  if (recipientMemberId) {
    const [recipient] = await tx
      .select({ language: workspaceMembers.language })
      .from(workspaceMembers)
      .where(
        activeOnly(
          workspaceMembers,
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.id, recipientMemberId),
          eq(workspaceMembers.status, "active"),
        ),
      )
      .limit(1);
    if (isShippedLocale(recipient?.language)) return recipient.language;
  }

  const [workspace] = await tx
    .select({ settings: workspaces.settings })
    // openokr:allow-raw-read: the sweep reads its own workspace's language, a
    // setting the access getter does not return.
    .from(workspaces)
    .where(activeOnly(workspaces, eq(workspaces.id, workspaceId)))
    .limit(1);
  const language = (
    workspace?.settings as { readonly language?: unknown } | null
  )?.language;
  if (isShippedLocale(language)) return language;
  const instance = await resolveInstanceDefaultLanguage(tx);
  return isShippedLocale(instance) ? instance : "en";
}
