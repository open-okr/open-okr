/**
 * Removing finished agent sign-in requests (docs/design/agent-sign-up.md
 * §3.2, plan 0.12.0 S2).
 *
 * A request holds an encrypted address and nothing reads it once it is spent,
 * refused, cancelled or expired, so the row is deleted rather than kept. The
 * instance audit chain keeps the history.
 *
 * **Through its own key, and the database decides which rows.** Migration
 * 0178's `agent_request_purge` policy admits DELETE only under
 * `app.agent_request_purge`, and only for a row finished more than an hour
 * ago. The statement below names no row on purpose: a bare `delete` with no
 * WHERE and no RETURNING reads nothing, so the SELECT policies stay out of it
 * and the purge policy alone chooses what goes. A live request cannot be
 * removed by this function whatever it is changed to say.
 *
 * Outside the Operation pipeline, like the sign-in counters' purge: there is
 * no workspace and no actor, and removing a finished request changes nothing
 * a person can see.
 */
import type { Pool } from "pg";

/** Deletes every request finished more than an hour ago. Returns how many. */
export async function purgeFinishedAgentSignInRequests(
  pool: Pool,
): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('app.agent_request_purge', 'on', true)",
    );
    // openokr:allow-mutation: retention of finished requests outside the
    // pipeline (agent-sign-up.md §3.2). The policy picks the rows.
    const result = await client.query("delete from agent_sign_in_requests");
    await client.query("commit");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
