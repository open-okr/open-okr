/**
 * The most-seen sentences the domain refuses with, and the catalogue key that
 * says each in the reader's language.
 *
 * The domain throws these as English literals at hundreds of sites and the
 * REST bodies keep them as they are, so the screens translate by exact
 * sentence instead of every site changing. A message not listed here is shown
 * as written. `error-messages.test.ts` fails when a sentence no longer
 * occurs in `packages/core`, so a renamed message cannot fall back silently.
 */
export const ERROR_MESSAGE_KEYS: ReadonlyMap<string, string> = new Map([
  ["No such workspace.", "error.noSuchWorkspace"],
  ["No such member.", "error.noSuchMember"],
  ["No such key result.", "error.noSuchKeyResult"],
  ["No such session.", "error.noSuchSession"],
  ["No such cycle.", "error.noSuchCycle"],
  ["No such goal.", "error.noSuchGoal"],
  ["No such space.", "error.noSuchSpace"],
  ["No such KPI.", "error.noSuchKpi"],
  ["No such document.", "error.noSuchDocument"],
  ["No such dependency.", "error.noSuchDependency"],
  ["No such task.", "error.noSuchTask"],
  ["No such agent.", "error.noSuchAgent"],
  ["No such notification.", "error.noSuchNotification"],
  ["No such initiative.", "error.noSuchInitiative"],
  ["No such file.", "error.noSuchFile"],
  ["No such check-in.", "error.noSuchCheckIn"],
  ["No such role.", "error.noSuchRole"],
  ["No such page.", "error.noSuchPage"],
  ["No such conversation.", "error.noSuchConversation"],
  [
    "No such space, or you do not have access to it.",
    "error.noSuchSpaceOrNoAccess",
  ],
  [
    "No such KPI, or you do not have access to it.",
    "error.noSuchKpiOrNoAccess",
  ],
  [
    "No such task, or you do not have access to it.",
    "error.noSuchTaskOrNoAccess",
  ],
  [
    "No such initiative, or you do not have access to it.",
    "error.noSuchInitiativeOrNoAccess",
  ],
  [
    "No such workspace, or you are not a member of it.",
    "error.noSuchWorkspaceOrNotMember",
  ],
  ["That did not save.", "error.thatDidNotSave"],
  ["A system actor cannot do this.", "error.systemActorCannot"],
  ["That would make the alignment circular.", "error.alignmentCircular"],
  ["That proposal has already been decided.", "error.proposalAlreadyDecided"],
  ["This cycle is already closed.", "error.cycleAlreadyClosed"],
  [
    "This space would have no manager. Appoint another one first.",
    "error.spaceWouldHaveNoManager",
  ],
  ["The end of the range is before its start.", "error.rangeEndBeforeStart"],
  [
    "No such single sign-on connection in this workspace.",
    "error.noSuchSsoConnection",
  ],
  ["No member to update.", "error.noMemberToUpdate"],
  ["No such objective.", "error.noSuchObjective"],
  ["No such custom model.", "error.noSuchCustomModel"],
  ["There is no such run.", "error.noSuchRun"],
  ["There is no such goal.", "error.noSuchGoalThere"],
  ["No such webhook.", "error.noSuchWebhook"],
  ["No such subject.", "error.noSuchSubject"],
  ["No such setting.", "error.noSuchSetting"],
  ["No such proposal.", "error.noSuchProposal"],
  ["No such note.", "error.noSuchNote"],
  ["No such finding.", "error.noSuchFinding"],
  ["No such blocker.", "error.noSuchBlocker"],
  ["No such account.", "error.noSuchAccount"],
  ["No such KPI value.", "error.noSuchKpiValue"],
  [
    "No such blob, or you do not have access to it.",
    "error.noSuchBlobOrNoAccess",
  ],
  ["That objective is not in this review.", "error.objectiveNotInReview"],
  [
    "The watch threshold cannot sit above the healthy threshold. Both bands are read from below.",
    "error.watchAboveHealthy",
  ],
  [
    "The publication deadline falls on or after the cycle starts. Publish before day one.",
    "error.publicationDeadlineAfterStart",
  ],
  ["That member is not in this space.", "error.memberNotInSpace"],
  ["No digest exists for this session yet.", "error.noDigestYet"],
  [
    "This cycle is closed. Its record does not change after the archive.",
    "error.cycleClosedRecordFixed",
  ],
  ["This goal is already closed.", "error.goalAlreadyClosed"],
  ["This goal is not closed.", "error.goalNotClosed"],
  ["This cycle is not closing.", "error.cycleNotClosing"],
  ["This cycle is already published.", "error.cycleAlreadyPublished"],
  ["This cycle is already closing.", "error.cycleAlreadyClosing"],
  ["You are not in this space.", "error.notInSpace"],
  [
    "You are this space's only manager. Appoint another one first.",
    "error.onlyManagerOfSpace",
  ],
  ["The Coach is turned off.", "error.coachOff"],
  ["This agent is turned off.", "error.agentOff"],
  ["This file has no preview.", "error.fileNoPreview"],
  ["This check-in can no longer be edited.", "error.checkInNotEditable"],
  ["Your role does not grant enough access on KPIs.", "error.roleNotEnoughKpi"],
  ["You can only remove your own reaction.", "error.ownReactionOnly"],
  ["This objective is already in that space.", "error.objectiveAlreadyInSpace"],
  [
    "This KPI is calculated from a formula, so its values cannot be typed in.",
    "error.kpiFormulaNoTyping",
  ],
  [
    "This KPI is calculated from a formula, so its values cannot be removed.",
    "error.kpiFormulaNoRemoval",
  ],
  [
    "Your email domain is not trusted by this workspace.",
    "error.domainNotTrusted",
  ],
  [
    "This invitation was issued to a different email address.",
    "error.invitationDifferentEmail",
  ],
  [
    "Your email domain is not allowed to use this invitation.",
    "error.invitationDomainNotAllowed",
  ],
  [
    "This webhook is off. Turn it on before sending anything again.",
    "error.webhookOff",
  ],
  [
    "Agents cannot be granted individual KPI shares.",
    "error.agentsNoKpiShares",
  ],
]);

/**
 * Sentences that carry values, so an exact match cannot hold them: the AI
 * budget refusals from `packages/core/src/ai/budgets.ts`. Each pattern names
 * its holes in order. `metric` and `period` are the words `cost`, `tokens`,
 * `calls`, `day` and `month`, said from their own keys; every other value is
 * shown as written. `error-messages.test.ts` builds a sentence for each and
 * fails when the English catalogue value stops equal to it.
 */
interface SentencePattern {
  readonly pattern: RegExp;
  readonly key: string;
  readonly holes: readonly string[];
}

export const ERROR_MESSAGE_PATTERNS: readonly SentencePattern[] = [
  {
    pattern: /^"(.+)" is turned off for this workspace\.$/,
    key: "error.budget.featureOff",
    holes: ["feature"],
  },
  {
    pattern: /^This workspace has reached its AI budget \((.+) of (.+)\)\.$/,
    key: "error.budget.workspaceReached",
    holes: ["current", "limit"],
  },
  {
    pattern: /^You have reached your own AI budget \((.+) of (.+)\)\.$/,
    key: "error.budget.userReached",
    holes: ["current", "limit"],
  },
  {
    pattern: /^This agent has reached its own AI budget \((.+) of (.+)\)\.$/,
    key: "error.budget.agentReached",
    holes: ["current", "limit"],
  },
  {
    pattern:
      /^This workspace's (cost|tokens|calls) budget is at (.+) of (.+) for the current (day|month)\.$/,
    key: "error.budget.workspaceMetric",
    holes: ["metric", "current", "limit", "period"],
  },
  {
    pattern:
      /^This agent's (cost|tokens|calls) budget is at (.+) of (.+) for the current (day|month)\.$/,
    key: "error.budget.agentMetric",
    holes: ["metric", "current", "limit", "period"],
  },
];

const BUDGET_WORD_KEYS: Readonly<Record<string, string>> = {
  cost: "error.budget.metric.cost",
  tokens: "error.budget.metric.tokens",
  calls: "error.budget.metric.calls",
  day: "error.budget.period.day",
  month: "error.budget.period.month",
};

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/** A sentence with values, in the reader's language, or null when it matches none. */
function translatePattern(message: string, t: Translate): string | null {
  for (const { pattern, key, holes } of ERROR_MESSAGE_PATTERNS) {
    const match = pattern.exec(message);
    if (!match) {
      continue;
    }
    const values: Record<string, string> = {};
    holes.forEach((hole, index) => {
      const found = match[index + 1] ?? "";
      const wordKey =
        hole === "metric" || hole === "period"
          ? BUDGET_WORD_KEYS[found]
          : undefined;
      values[hole] = wordKey === undefined ? found : t(wordKey);
    });
    return t(key, values);
  }
  return null;
}

/**
 * Translates an error's sentence by exact match, then by the patterns above,
 * for the screens that hold a caught `Error` rather than an `OperationError`:
 * a client component sees a server action's failure as a plain `Error`
 * carrying the same message. Any other sentence is shown as it was written.
 * Imports nothing from the domain, so a client component may use it.
 */
export function translateErrorMessage(
  message: string,
  t: Translate | undefined,
): string {
  if (!t) {
    return message;
  }
  if (/\bneeds a higher access level than you hold\.$/.test(message)) {
    return t("refusal.forbidden");
  }
  const key = ERROR_MESSAGE_KEYS.get(message);
  return key === undefined ? (translatePattern(message, t) ?? message) : t(key);
}
