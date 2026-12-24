/**
 * Removing spent device logins (docs/design/agent-stdio.md §7, plan 0.12.0 W6).
 *
 * A request lives ten minutes and anybody can start one, so a spent row is
 * deleted rather than kept. The tokens it minted and the approval's audit
 * event live elsewhere and stay.
 *
 * **The database decides which rows.** Migration 0182's
 * `device_authorisation_purge` policy admits DELETE only under
 * `app.device_authorisation_purge`, and only for a row consumed, denied or
 * expired more than an hour ago. The statement names no row on purpose: with no
 * WHERE and no RETURNING it reads nothing, so the read policy stays out of it.
 *
 * Outside the Operation pipeline, as the agent sign-in requests' purge is:
 * there is no workspace and no actor.
 */
import type { Pool } from "pg";

/** Deletes every login spent more than an hour ago. Returns how many. */
export async function purgeSpentDeviceAuthorisations(
  pool: Pool,
): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('app.device_authorisation_purge', 'on', true)",
    );
    // openokr:allow-mutation: retention of spent device logins outside the
    // pipeline (agent-stdio.md §7). The policy picks the rows.
    const result = await client.query("delete from device_authorisations");
    await client.query("commit");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
