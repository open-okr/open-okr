import { NOTIFICATION_REASONS } from "@openokr/db";
import { TRIGGER_CATALOGUE } from "@openokr/method";
import { describe, expect, it } from "vitest";
import { inboxReasonFor } from "../src/nudges/inbox-reason.ts";

/**
 * Which chip a nudge's inbox item carries (agents.md §17, 0.12.0 H4).
 */
describe("the inbox reason of a rule", () => {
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
