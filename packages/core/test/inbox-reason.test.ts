import { NOTIFICATION_REASONS, REASON_OF_RULE } from "@openokr/db";
import { TRIGGER_CATALOGUE } from "@openokr/method";
import { workerDb } from "@openokr/test-support/db";
import { afterAll, describe, expect, it } from "vitest";
import { inboxReasonFor } from "../src/nudges/inbox-reason.ts";

/**
 * Which chip a nudge's inbox item carries (agents.md §17, 0.12.0 H4).
 */
describe("the inbox reason of a rule", () => {
  afterAll(async () => {
    await (await workerDb()).close();
  });

  it("is the one data change 0041 gives the items already written", async () => {
    const wb = await workerDb();
    const keys = TRIGGER_CATALOGUE.map((one) => one.key);
    const { rows } = await wb.admin.query<{ rule_key: string; reason: string }>(
      `select u.rule_key, ${REASON_OF_RULE} as reason
         from unnest($1::text[]) as u(rule_key)`,
      [keys],
    );
    expect(rows).toHaveLength(keys.length);
    for (const row of rows) {
      expect(row.reason, row.rule_key).toBe(inboxReasonFor(row.rule_key));
    }
  });

  it("is one the table allows, for every rule in the catalogue", () => {
    for (const { key } of TRIGGER_CATALOGUE) {
      expect(NOTIFICATION_REASONS, key).toContain(inboxReasonFor(key));
    }
  });

  it.each([
    ["checkin.due", "check_in"],
    ["ack.overdue", "review"],
    ["session.open", "session"],
    ["blocker.escalated", "reminder"],
    ["kpi.watch", "reminder"],
  ])("reads %s as %s", (ruleKey, reason) => {
    expect(inboxReasonFor(ruleKey)).toBe(reason);
  });
});
