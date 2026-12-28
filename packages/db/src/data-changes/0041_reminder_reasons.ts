/**
 * Gives the reminders already in the inbox the reason of their own rule
 * (plan 0.12.0 H4, docs/design/agents.md §17.5, approved by Agung on 23
 * December 2026).
 *
 * Every nudge used to write `check_in`, whose chip read "Reminder". The chip
 * now says "Check-in", so an old KPI reminder would claim to be one. The
 * families are the ones `inboxReasonFor` in packages/core maps, repeated here
 * because this package cannot import that one. Core's inbox-reason test runs
 * both over every rule and fails when they disagree.
 *
 * Only `reason` moves. Read, unread and snoozed stay as they are, nothing is
 * deleted, and an item with no nudge behind it is not looked at.
 *
 * One workspace at a time inside its own tenant setting, as 0040 does.
 * Idempotent: a corrected item no longer says `check_in`.
 */
import type {
  DataChangeBatchResult,
  DataChangeClient,
  DataChangeScript,
} from "../data-change.ts";

const BATCH_SIZE = 100;

/** The reason of a nudge aliased `u`, in SQL. */
export const REASON_OF_RULE = `case split_part(u.rule_key, '.', 1)
          when 'checkin' then 'check_in'
          when 'ack' then 'review'
          when 'session' then 'session'
          else 'reminder'
        end`;

/** One update for one workspace, inside its tenant setting. */
async function correctWorkspace(
  client: DataChangeClient,
  workspaceId: string,
): Promise<number> {
  const { rows } = await client.query<{ id: string }>(
    `update notifications n
        set reason = ${REASON_OF_RULE}, updated_at = now()
       from nudges u
      where u.id = n.nudge_id
        and u.workspace_id = n.workspace_id
        and n.workspace_id = $1
        and n.reason = 'check_in'
        and u.rule_key not like 'checkin.%'
     returning n.id`,
    [workspaceId],
  );
  return rows.length;
}

export const reminderReasons: DataChangeScript = {
  name: "0041_reminder_reasons",
  summary:
    "Files the reminders already in the inbox under the kind of rule that made them.",
  expects: [
    { table: "notifications", column: "nudge_id", dataType: "uuid" },
    { table: "notifications", column: "reason", dataType: "text" },
    { table: "nudges", column: "rule_key", dataType: "text" },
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
      changed += await correctWorkspace(client, workspaceId);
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
