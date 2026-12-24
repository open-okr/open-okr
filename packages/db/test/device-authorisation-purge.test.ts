import { createHash, randomUUID } from "node:crypto";
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

/**
 * The device logins' purge policy (docs/design/agent-stdio.md §7, migration
 * 0182), against the real application role.
 */

const digest = (text: string): string =>
  createHash("sha256").update(text).digest("hex");

/** A row expired two hours ago, written past the policies. */
async function insertExpired(): Promise<void> {
  const wb = await workerDb();
  await wb.admin.query(
    `insert into device_authorisations
       (id, device_code_hash, user_code_hash, client_name, requested_scopes,
        expires_at)
     values ($1, $2, $3, 'okr', '{read}', now() - interval '2 hours')`,
    [randomUUID(), digest("device"), digest("user")],
  );
}

async function inTransaction(key: boolean, statement: string) {
  const wb = await workerDb();
  const client = await wb.appPool.connect();
  try {
    await client.query("begin");
    if (key) {
      await client.query(
        "select set_config('app.device_authorisation_purge', 'on', true)",
      );
    }
    const result = await client.query(statement);
    await client.query("commit");
    return result.rowCount ?? 0;
  } finally {
    client.release();
  }
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await insertExpired();
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("the device login purge key", () => {
  it("removes nothing without the key", async () => {
    expect(
      await inTransaction(false, "delete from device_authorisations"),
    ).toBe(0);
  });

  it("reads nothing with the key", async () => {
    expect(
      await inTransaction(true, "select id from device_authorisations"),
    ).toBe(0);
  });

  it("removes a spent row with the key", async () => {
    expect(await inTransaction(true, "delete from device_authorisations")).toBe(
      1,
    );
  });
});
