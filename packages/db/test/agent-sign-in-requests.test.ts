import { createHash, randomUUID } from "node:crypto";
import { workerDb } from "@openokr/test-support/db";
import type pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

/**
 * The agent sign-in request record (docs/design/agent-sign-up.md §3, §17 S2,
 * migration 0178), against the real application role.
 */

const digest = (text: string): string =>
  createHash("sha256").update(text).digest("hex");

const LINK = digest("link secret");
const HOLDER = digest("holder secret");
const OTHER = digest("somebody else's secret");

async function insertRequest(
  client: pg.PoolClient,
  linkHash: string,
  holderHash: string,
  expiresIn = "15 minutes",
): Promise<string> {
  const id = randomUUID();
  await client.query(
    `insert into agent_sign_in_requests
       (id, purpose, origin, link_hash, holder_hash, email_hmac,
        details_ciphertext, details_data_key, details_key_id, number,
        client_name, requested_scopes, expires_at)
     values ($1, 'sign_in', 'mcp', $2, $3, 'hmac', 'c', 'k', 'id', 47,
             'Test agent', '{read,write}', now() + $4::interval)`,
    [id, linkHash, holderHash, expiresIn],
  );
  return id;
}

async function inTransaction<T>(
  pool: pg.Pool,
  setting: string | null,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    if (setting !== null) {
      await client.query(
        "select set_config('app.agent_request_hash', $1, true)",
        [setting],
      );
    }
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("agent_sign_in_requests", () => {
  it("has row-level security enabled and forced", async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select relrowsecurity, relforcerowsecurity from pg_class
        where relname = 'agent_sign_in_requests'`,
    );
    expect(rows[0]).toEqual({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
  });

  it("given a connection naming one row's link digest, shows that row only", async () => {
    const wb = await workerDb();
    const mine = await inTransaction(wb.appPool, LINK, (client) =>
      insertRequest(client, LINK, HOLDER),
    );
    await inTransaction(wb.appPool, OTHER, (client) =>
      insertRequest(client, OTHER, digest("their holder")),
    );

    const byLink = await inTransaction(wb.appPool, LINK, async (client) => {
      const { rows } = await client.query<{ id: string }>(
        "select id from agent_sign_in_requests",
      );
      return rows.map((row) => row.id);
    });
    expect(byLink).toEqual([mine]);

    const byHolder = await inTransaction(wb.appPool, HOLDER, async (client) => {
      const { rows } = await client.query<{ id: string }>(
        "select id from agent_sign_in_requests",
      );
      return rows.map((row) => row.id);
    });
    expect(byHolder).toEqual([mine]);
  });

  it("given no setting, shows nothing", async () => {
    const wb = await workerDb();
    await inTransaction(wb.appPool, LINK, (client) =>
      insertRequest(client, LINK, HOLDER),
    );
    const seen = await inTransaction(wb.appPool, null, async (client) => {
      const { rows } = await client.query(
        "select id from agent_sign_in_requests",
      );
      return rows.length;
    });
    expect(seen).toBe(0);
  });

  it("given a connection with no setting, refuses an insert", async () => {
    const wb = await workerDb();
    await expect(
      inTransaction(wb.appPool, null, (client) =>
        insertRequest(client, LINK, HOLDER),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("given a connection naming another secret, refuses an insert of a row it does not hold", async () => {
    const wb = await workerDb();
    await expect(
      inTransaction(wb.appPool, OTHER, (client) =>
        insertRequest(client, LINK, HOLDER),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("refuses a number outside 10 to 99", async () => {
    const wb = await workerDb();
    await expect(
      inTransaction(wb.appPool, LINK, async (client) => {
        const id = await insertRequest(client, LINK, HOLDER);
        await client.query(
          "update agent_sign_in_requests set number = 9 where id = $1",
          [id],
        );
      }),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("the purge key", () => {
  async function purge(pool: pg.Pool, key: boolean): Promise<number> {
    const client = await pool.connect();
    try {
      await client.query("begin");
      if (key) {
        await client.query(
          "select set_config('app.agent_request_purge', 'on', true)",
        );
      }
      const result = await client.query("delete from agent_sign_in_requests");
      await client.query("commit");
      return result.rowCount ?? 0;
    } finally {
      client.release();
    }
  }

  it("deletes a request expired more than an hour ago and leaves a live one", async () => {
    const wb = await workerDb();
    const old = digest("old link");
    await inTransaction(wb.appPool, old, (client) =>
      insertRequest(client, old, digest("old holder"), "-2 hours"),
    );
    await inTransaction(wb.appPool, LINK, (client) =>
      insertRequest(client, LINK, HOLDER),
    );
    expect(await purge(wb.appPool, true)).toBe(1);
    const left = await wb.admin.query<{ link_hash: string }>(
      "select link_hash from agent_sign_in_requests",
    );
    expect(left.rows.map((row) => row.link_hash)).toEqual([LINK]);
  });

  it("leaves a request expired less than an hour ago", async () => {
    const wb = await workerDb();
    await inTransaction(wb.appPool, LINK, (client) =>
      insertRequest(client, LINK, HOLDER, "-30 minutes"),
    );
    expect(await purge(wb.appPool, true)).toBe(0);
  });

  it("deletes nothing without the key", async () => {
    const wb = await workerDb();
    const old = digest("old link");
    await inTransaction(wb.appPool, old, (client) =>
      insertRequest(client, old, digest("old holder"), "-2 hours"),
    );
    expect(await purge(wb.appPool, false)).toBe(0);
  });

  it("reads nothing with the key", async () => {
    const wb = await workerDb();
    const old = digest("old link");
    await inTransaction(wb.appPool, old, (client) =>
      insertRequest(client, old, digest("old holder"), "-2 hours"),
    );
    const client = await wb.appPool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('app.agent_request_purge', 'on', true)",
      );
      const { rows } = await client.query(
        "select id from agent_sign_in_requests",
      );
      await client.query("commit");
      expect(rows).toEqual([]);
    } finally {
      client.release();
    }
  });
});

describe("mcp_sessions binding", () => {
  // A check constraint is evaluated before the foreign keys, so ids that point
  // at nothing are enough to see which rule refuses.
  async function insertSession(
    admin: pg.Pool,
    grantId: string | null,
    apiTokenId: string | null,
  ): Promise<void> {
    await admin.query(
      `insert into mcp_sessions
         (id, workspace_id, grant_id, api_token_id, session_hash, protocol_version)
       values ($1, $2, $3, $4, $5, '2025-06-18')`,
      [randomUUID(), randomUUID(), grantId, apiTokenId, digest(randomUUID())],
    );
  }

  it("refuses a session bound to both a grant and a token", async () => {
    const wb = await workerDb();
    await expect(
      insertSession(wb.admin, randomUUID(), randomUUID()),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "mcp_sessions_one_binding",
    });
  });

  it("refuses a session bound to neither", async () => {
    const wb = await workerDb();
    await expect(insertSession(wb.admin, null, null)).rejects.toMatchObject({
      code: "23514",
      constraint: "mcp_sessions_one_binding",
    });
  });
});

describe("api_tokens.unused_expiry_days", () => {
  it("is nullable with no default, so every existing token keeps its meaning", async () => {
    const wb = await workerDb();
    const { rows } = await wb.admin.query<{
      is_nullable: string;
      column_default: string | null;
    }>(
      `select is_nullable, column_default from information_schema.columns
        where table_name = 'api_tokens' and column_name = 'unused_expiry_days'`,
    );
    expect(rows).toEqual([{ is_nullable: "YES", column_default: null }]);
  });
});
