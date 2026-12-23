/**
 * Which reason a nudge's inbox item carries (agents.md §17, 0.12.0 H4).
 *
 * The delivered path and the held path both ask here, so they cannot disagree.
 * The reason follows the rule's family, not the rule: one chip for each family
 * would add filters for rows that are rare. The rule key on the nudge row still
 * says which trigger fired.
 */
import type { NotificationReason } from "@openokr/db";

export function inboxReasonFor(ruleKey: string): NotificationReason {
  if (ruleKey.startsWith("checkin.")) return "check_in";
  // The reviewer's own obligation, which `review` already means.
  if (ruleKey.startsWith("ack.")) return "review";
  if (ruleKey.startsWith("session.")) return "session";
  return "reminder";
}
