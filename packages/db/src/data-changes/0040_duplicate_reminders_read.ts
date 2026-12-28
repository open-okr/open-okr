/**
 * Marks the older duplicate reminders already in the inbox as read
 * (plan 0.12.0 Q12, docs/design/agents.md §16, approved by Agung on 23
 * December 2026).
 *
 * Among unread items made by a nudge, the newest for each recipient, subject
 * and rule family stays unread and the older ones get `read_at`. The family is
 * the part of the rule key before the first dot, so a newer check-in reminder
 * cannot hide an unanswered quality question (Q12-Q1 a). Subject and family
 * come from the nudge, because items written before migration 0074 have no
 * subject of their own.
 *
 * A snoozed item is neither changed nor counted as the newest: the person asked
 * to see it again. A snooze that has run out is an ordinary unread item. No row
 * is deleted, `nudges.acted_at` is not set and no activity is written, because
 * nobody acted.
 *
 * One workspace at a time inside its own tenant setting, as 0038 does.
 * Idempotent: each group has one unread item left, so a second run changes 0
 * rows.
 */
import type {
  DataChangeBatchResult,
  DataChangeClient,
  DataChangeScript,
} from "../data-change.ts";

const BATCH_SIZE = 100;

/** One update for one workspace, inside its tenant setting. */
async function sweepWorkspace(
  client: DataChangeClient,
  workspaceId: string,
): Promise<number> {
  const { rows } = await client.query<{ id: string }>(
    `with ranked as (
       select n.id,
              row_number() over (
                partition by n.recipient_member_id, u.subject_type,
                             u.subject_id, split_part(u.rule_key, '.', 1)
                order by n.created_at desc, n.id desc
              ) as place
         from notifications n
         join nudges u
           on u.id = n.nudge_id
          and u.workspace_id = n.workspace_id
        where n.workspace_id = $1
          and n.read_at is null
          and n.deleted_at is null
          and (n.snoozed_until is null or n.snoozed_until <= now())
     )
     update notifications n
        set read_at = now(), updated_at = now()
       from ranked r
      where n.id = r.id
        and n.workspace_id = $1
        and r.place > 1
     returning n.id`,
    [workspaceId],
  );
  return rows.length;
}

export const duplicateRemindersRead: DataChangeScript = {
  name: "0040_duplicate_reminders_read",
  summary:
    "Marks older unread reminders about the same thing as read, keeping the newest one unread.",
  expects: [
    { table: "notifications", column: "nudge_id", dataType: "uuid" },
    {
      table: "notifications",
      column: "recipient_member_id",
      dataType: "uuid",
    },
    {
      table: "notifications",
      column: "read_at",
      dataType: "timestamp with time zone",
    },
    {
      table: "notifications",
      column: "snoozed_until",
      dataType: "timestamp with time zone",
    },
    { table: "nudges", column: "rule_key", dataType: "text" },
    { table: "nudges", column: "subject_type", dataType: "text" },
    { table: "nudges", column: "subject_id", dataType: "uuid" },
  ],
  async runBatch(
    client: DataChangeClient,
    cursor: string | null,
  ): Promise<DataChangeBatchResult> {
    // The scheduler's read-only scan lists tenants without a role that
    // bypasses the floor (migration 0099). Local to this batch.
    await client.query("select set_config('app.system_scan', 'on', true)");
    const { rows: batch } = await client.query<{ id: string }>(
      `select id from workspaces
        where deleted_at is null
          and ($1::uuid is null or id > $1::uuid)
        order by id
        limit $2`,
      [cursor, BATCH_SIZE],
    );
    await client.query("select set_config('app.system_scan', '', true)");

    let changed = 0;
    for (const { id: workspaceId } of batch) {
      await client.query("select set_config('app.workspace_id', $1, true)", [
        workspaceId,
      ]);
      changed += await sweepWorkspace(client, workspaceId);
    }
    await client.query("select set_config('app.workspace_id', '', true)");

    const last = batch.at(-1);
    return {
      done: batch.length < BATCH_SIZE,
      cursor: last?.id ?? undefined,
      rowsChanged: changed,
    };
  },
};
