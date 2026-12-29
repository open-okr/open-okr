/**
 * The due engine: what the product should say today, and to whom (P4-T04a).
 *
 * AI-NATIVE-PLAN.md §6.3. This is the half of the nudge machinery that decides;
 * P4-T04b decides what to swallow and P4-T04c decides how far to escalate.
 * Splitting it that way keeps this function answerable to one question, which
 * is the question a facilitator would ask: what is overdue right now.
 *
 * **Every rule key is checked against the catalogue before a row is written.**
 * CLAUDE.md's hard rule is that a message citing a rule the package does not
 * define fails the build; `isTriggerKey` is where that becomes true at run time
 * as well, and the refusal is loud rather than a silent skip.
 *
 * **The ladder is not here.** `escalation` in `packages/method` computes which
 * step fires and which roles it reaches, golden-master tested with no clock and
 * no rows. This resolves a role to a member and writes the row. A scheduler that
 * carried its own copy of the day numbers is how a threshold in §11 stops being
 * the threshold.
 */
import {
  activeOnly,
  checkIns,
  cycles,
  goals,
  keyResults,
  type NudgeKind,
  type NudgeSubjectType,
  notificationSettings,
  nudgeRules,
  nudges,
  proposedChanges,
  rhythmSettings,
  spaceMembers,
  type WorkspaceTx,
  workspaceMembers,
} from "@openokr/db";
import {
  acknowledgementEscalation,
  CEILING_CARRIER,
  type EscalationRole,
  escalation,
  isHoliday,
  isTriggerKey,
  type ResolvedThresholds,
  type SuppressionReason,
  suppressionFor,
  type TriggerKey,
  trigger,
} from "@openokr/method";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { getAccessScoped } from "../access/reads.ts";
import type { AgentDrafter, DraftedCheckIn } from "../agents/drafter.ts";
import {
  type AgentScope,
  agentSeesCheckIn,
  agentSeesGoal,
} from "../agents/scope.ts";
import { spaceHolidaysInTx } from "../cadence/holidays.ts";
import { daysPastDue } from "../cadence/service.ts";
import {
  goalStillOpen,
  isLatestPublishedOnGoal,
  withinAcknowledgementWindow,
} from "../check-ins/acknowledgement-owed.ts";
import { formatLocalDate, localDateIn } from "../cycles/generation.ts";
import { readRhythmRow } from "../cycles/service.ts";
import { OperationError } from "../operations/errors.ts";
import { practiceFromRow } from "../practice/settings.ts";
import { resolveDraftLanguageInTx } from "../settings/member-language.ts";
import { resolveCoordinator } from "../spaces/roles.ts";
import { releaseHeldInTx } from "./held.ts";

import { canReceiveNudge } from "./recipients.ts";
/**
 * A change the agent would make, offered rather than made (P4-T05c-a).
 *
 * `action` and `payload` are exactly what `proposals.apply` and
 * `proposals.bulkApply` will call, so a proposal is a deferred action call and
 * nothing more. That is what keeps
 * "propose by default" honest: there is no second write path an agent could
 * take, only an action a human runs later under their own name.
 */
export interface NudgeProposal {
  /** A key in the action registry. Applying it calls that action verbatim. */
  readonly action: string;
  readonly payload: Record<string, unknown>;
  /** True only where a model wrote the content. §6.5's template is not AI. */
  readonly aiGenerated: boolean;
}

export interface DueNudge {
  readonly ruleKey: TriggerKey;
  readonly kind: NudgeKind;
  readonly subjectType: NudgeSubjectType;
  readonly subjectId: string;
  readonly recipientMemberId: string;
  readonly channel: string;
  readonly escalationStep: number;
  /**
   * Whether §6.3 lets this one through quiet hours and past the ceiling.
   *
   * True once the ladder has widened past the champion. Steps 0 to 2 are the
   * champion's own reminders and none of them earns waking somebody up.
   */
  readonly urgent: boolean;
  /**
   * The change this nudge offers, when it offers one.
   *
   * Absent on almost every nudge: a reminder to do something yourself carries
   * no draft. Present, it is written as a `proposed_changes` row and the nudge
   * links to it, so the recipient sees one thing to act on rather than two rows
   * to correlate.
   */
  readonly proposal?: NudgeProposal;
  /**
   * Set on the blocker nudge sent to the highest rung the ladder has reached
   * (completeness review H-10). The run that records the nudge stamps the
   * blocker's `escalated_to_id`, which is what puts it in that person's review
   * inbox as "Escalated to you". Read-only here; the stamp happens where the
   * nudge is written, so a sandboxed run discards it with everything else.
   */
  readonly escalatesBlocker?: boolean;
  /**
   * Set on a check-in nudge about a goal whose space is on holiday today
   * (METHOD.md §7.4, P9-T19b-a). Recorded and not sent, with the reason
   * `holiday`, so the silence is answerable.
   */
  readonly onHoliday?: boolean;
  /**
   * Set on a nudge to somebody on leave that their delegate does not take
   * over (METHOD.md §7.4, P9-T19b-b). Recorded and not sent, with the reason
   * `leave`.
   */
  readonly onLeave?: boolean;
}

/**
 * The rule key each ladder step carries.
 *
 * Step 0 is the day-before reminder and step 1 is the due day itself, both of
 * which are still "this is yours to do". From step 2 the goal is overdue and the
 * ladder widens, so the key changes: a reviewer being brought in has not missed
 * a check-in, and telling them they have would be wrong.
 */
const RULE_FOR_STEP: Record<number, string> = {
  0: "checkin.due_soon",
  1: "checkin.due",
  2: "checkin.overdue",
  3: "checkin.stale",
  4: "checkin.overdue",
  5: "checkin.overdue",
};

/**
 * Which member holds a role for a goal.
 *
 * Exported since P4-T05b, because the blocker ladder resolves the same four
 * roles against the same goal columns. A second copy of "the coordinator falls
 * back to the manager, and the sponsor lives on the cycle" is how two ladders
 * end up escalating to different people from the same row.
 *
 * The champion and the reviewer are columns. The coordinator and the sponsor are
 * space roles, and where a space has no coordinator the role resolves to the
 * space manager (TECHNICAL-PLAN §4.2). A role nobody holds resolves to nothing
 * rather than to somebody arbitrary: escalating to a person who was never given
 * the job is worse than not escalating.
 */
export async function memberForRole(
  tx: WorkspaceTx,
  goal: {
    readonly championId: string | null;
    readonly reviewerId: string | null;
    readonly spaceId: string | null;
    readonly cycleId: string | null;
  },
  role: EscalationRole,
): Promise<string | null> {
  if (role === "champion") {
    return goal.championId;
  }
  if (role === "reviewer") {
    return goal.reviewerId;
  }
  // A peer is chosen against the clock and the nudge history, which this
  // resolver has neither of: `peerFor` below. The blocker ladder never asks one.
  if (role === "peer") {
    return null;
  }
  if (!goal.spaceId) {
    return null;
  }
  // A holder who cannot receive is skipped before the role is resolved, so the
  // coordinator falls back to the manager.
  const holders = await tx
    .select({
      memberId: spaceMembers.memberId,
      role: spaceMembers.role,
    })
    .from(spaceMembers)
    .innerJoin(workspaceMembers, eq(workspaceMembers.id, spaceMembers.memberId))
    .where(
      and(
        activeOnly(spaceMembers, eq(spaceMembers.spaceId, goal.spaceId)),
        activeOnly(workspaceMembers, canReceiveNudge()),
      ),
    )
    .orderBy(asc(spaceMembers.createdAt));

  if (role === "coordinator") {
    // §4.2's manager fallback lives in `resolveCoordinator` and is not repeated
    // here. It is one sentence of the method and easy to get subtly wrong in a
    // second place.
    return resolveCoordinator(holders) ?? null;
  }
  // §11's ladder ends at the sponsor, and a space has no sponsor: the cycle
  // does. A goal outside a cycle has none, and the ladder stops there rather
  // than escalating to somebody who was never given the job.
  if (!goal.cycleId) {
    return null;
  }
  const [cycle] = await tx
    .select({ sponsorId: cycles.sponsorId })
    .from(cycles)
    .where(activeOnly(cycles, eq(cycles.id, goal.cycleId)))
    .limit(1);
  if (!cycle?.sponsorId) {
    return null;
  }
  // Checked here so a blocker is never recorded as escalated to somebody the
  // nudge is then dropped for.
  const [sponsor] = await tx
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        and(eq(workspaceMembers.id, cycle.sponsorId), canReceiveNudge()),
      ),
    )
    .limit(1);
  return sponsor?.id ?? null;
}

/**
 * The one peer asked about a late goal (METHOD.md §2.5, OKRGoal UX review
 * backlog 15), or nobody.
 *
 * A member of the goal's space who champions another open goal in the same
 * cycle, has none of their own overdue, can read this goal, and is not its
 * champion, its reviewer or the space's coordinator. Of those, the one asked
 * least recently, then by member id, so the same person is not asked every
 * week while somebody else never is. Nobody qualifying skips the step.
 */
async function peerFor(
  tx: WorkspaceTx,
  input: { readonly workspaceId: string; readonly now: Date },
  goal: {
    readonly id: string;
    readonly championId: string | null;
    readonly reviewerId: string | null;
    readonly spaceId: string | null;
    readonly cycleId: string | null;
  },
): Promise<string | null> {
  if (!goal.spaceId || !goal.cycleId) {
    return null;
  }
  const holders = await tx
    .select({ memberId: spaceMembers.memberId, role: spaceMembers.role })
    .from(spaceMembers)
    .innerJoin(workspaceMembers, eq(workspaceMembers.id, spaceMembers.memberId))
    .where(
      and(
        activeOnly(spaceMembers, eq(spaceMembers.spaceId, goal.spaceId)),
        canReceiveNudge(),
      ),
    )
    .orderBy(asc(spaceMembers.createdAt));
  const coordinator = resolveCoordinator(holders) ?? null;
  const excluded = new Set(
    [goal.championId, goal.reviewerId, coordinator].filter(
      (id): id is string => id !== null,
    ),
  );
  const candidates = [
    ...new Set(
      holders
        .map((holder) => holder.memberId)
        .filter((id) => !excluded.has(id)),
    ),
  ];
  if (candidates.length === 0) {
    return null;
  }

  const championed = await tx
    .select({
      championId: goals.championId,
      cycleId: goals.cycleId,
      nextCheckInAt: goals.nextCheckInAt,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        inArray(goals.championId, candidates),
        isNull(goals.closedAt),
        ne(goals.id, goal.id),
      ),
    );
  const inCycle = new Set<string>();
  const behind = new Set<string>();
  for (const row of championed) {
    if (!row.championId) {
      continue;
    }
    if (row.cycleId === goal.cycleId) {
      inCycle.add(row.championId);
    }
    if (row.nextCheckInAt && new Date(row.nextCheckInAt) < input.now) {
      behind.add(row.championId);
    }
  }
  const eligible = candidates.filter(
    (id) => inCycle.has(id) && !behind.has(id),
  );
  if (eligible.length === 0) {
    return null;
  }

  const asked = await tx
    .select({
      memberId: nudges.recipientMemberId,
      last: sql<Date | null>`max(${nudges.createdAt})`,
    })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        eq(nudges.workspaceId, input.workspaceId),
        eq(nudges.ruleKey, "checkin.peer"),
        inArray(nudges.recipientMemberId, eligible),
      ),
    )
    .groupBy(nudges.recipientMemberId);
  const lastAsked = new Map(
    asked.map((row) => [row.memberId, row.last ? new Date(row.last) : null]),
  );
  const ordered = [...eligible].sort((a, b) => {
    const at = lastAsked.get(a)?.getTime() ?? 0;
    const bt = lastAsked.get(b)?.getTime() ?? 0;
    return at === bt ? a.localeCompare(b) : at - bt;
  });

  for (const memberId of ordered) {
    try {
      await getAccessScoped(tx as never, {
        workspaceId: input.workspaceId,
        memberId,
        resourceType: "goal",
        resourceId: goal.id,
        requires: ACCESS_LEVELS.view as never,
      });
      return memberId;
    } catch (error) {
      if (error instanceof OperationError && error.code === "not_found") {
        continue;
      }
      throw error;
    }
  }
  return null;
}

/**
 * Every check-in nudge due in this workspace as of `today`.
 *
 * `now` is passed in rather than read from a clock. A due engine that read the
 * clock could not be tested across a fortnight of a missed check-in without
 * waiting a fortnight, and that fortnight is what the acceptance criterion asks
 * about. The timezone is the workspace's, because a due date is a local date.
 */
export async function dueCheckInNudges(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    /** Passed in, never read from a clock: see the note above. */
    readonly now: Date;
    readonly timeZone: string;
    readonly thresholds: ResolvedThresholds;
    /**
     * Language for the champion's own reminder, when the host has a provider
     * (P4-T05c-b). Absent is the normal case: the ladder, the escalation and
     * the nudge are unchanged, and only the drafted check-in is missing.
     */
    readonly drafter?: AgentDrafter;
    /**
     * The agent this reads as, when it is an agent's run (completeness review
     * H-04). Absent reads everything, which is what a person's own run does.
     */
    readonly scope?: AgentScope;
  },
): Promise<readonly DueNudge[]> {
  const grace = input.thresholds["cadence.stalenessGraceDays"];

  const rows = await tx
    .select({
      id: goals.id,
      title: goals.title,
      health: goals.health,
      nextCheckInAt: goals.nextCheckInAt,
      championId: goals.championId,
      reviewerId: goals.reviewerId,
      spaceId: goals.spaceId,
      cycleId: goals.cycleId,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        isNotNull(goals.nextCheckInAt),
        // A closed goal owes nobody a check-in. Nudging on one is the fastest
        // way to teach a champion to ignore the product.
        isNull(goals.closedAt),
        input.scope ? agentSeesGoal(input.scope) : undefined,
      ),
    );
  // Where reviewers are off (METHOD.md §2.5, P9-T04), no ladder names one: a
  // goal's existing reviewer stays on it and is simply not brought in.
  const { practice } = practiceFromRow(
    await readRhythmRow(tx, input.workspaceId),
  );
  const reviewersOff = practice.reviewer === "off";
  // The ladder stops at the coordinator unless the workspace puts the sponsor
  // in it (§11, §12, P9-T19a-c-a).
  const sponsorInLadders = practice["escalation.sponsorInLadders"] === "on";
  // Sideways before up, where the workspace chooses it (§12.1, OKRGoal UX
  // review backlog 15). Off by default.
  const peerStep = practice["escalation.peerStep"] === "on";

  // A space on holiday today is nudged about nothing (§7.4, P9-T19b-a). Read
  // once per space, because a sweep visits every goal in it.
  const today = formatLocalDate(localDateIn(input.now, input.timeZone));
  const holidayToday = new Map<string, boolean>();
  const onHoliday = async (spaceId: string | null): Promise<boolean> => {
    if (!spaceId) {
      return false;
    }
    const known = holidayToday.get(spaceId);
    if (known !== undefined) {
      return known;
    }
    const answer = isHoliday(
      today,
      await spaceHolidaysInTx(tx, input.workspaceId, spaceId),
    );
    holidayToday.set(spaceId, answer);
    return answer;
  };

  // Who a step can reach at all, so an empty rung is not called an escalation.
  const receivers = await nudgeRecipientIds(tx, input.workspaceId);

  const due: DueNudge[] = [];
  for (const row of rows) {
    const goal = reviewersOff ? { ...row, reviewerId: null } : row;
    if (!goal.nextCheckInAt) {
      continue;
    }
    const past = daysPastDue(goal.nextCheckInAt, input.now, input.timeZone);
    if (past === null) {
      continue;
    }
    const step = escalation(
      past,
      grace,
      input.thresholds,
      sponsorInLadders,
      peerStep,
    );
    if (step.step === null) {
      continue;
    }
    // Resolved once: the step and the recipients ask about the same roles.
    const holders = new Map<EscalationRole, string | null>();
    const holderOf = async (role: EscalationRole): Promise<string | null> => {
      if (!holders.has(role)) {
        holders.set(
          role,
          role === "peer"
            ? await peerFor(tx, input, goal)
            : await memberForRole(tx, goal, role),
        );
      }
      return holders.get(role) ?? null;
    };

    // Steps up to 2 are the owner's own. A higher one counts only when it
    // reaches somebody no lower one did: a step is exempt from deduplication,
    // so an empty one reminds the owner again and calls it an escalation.
    // The rungs are read off `escalation` day by day, so no day or target is
    // restated here.
    const ladder = input.thresholds["cadence.checkInLadderDays"];
    const lastRung = Math.min(
      past,
      Math.max(grace + 1, ladder.coordinator, ladder.sponsor),
    );
    const reached = new Set([goal.championId]);
    let toldStep = Math.min(step.step, 2);
    for (let day = 1; day <= lastRung; day += 1) {
      const rung = escalation(
        day,
        grace,
        input.thresholds,
        sponsorInLadders,
        peerStep,
      );
      if (rung.step === null || rung.step < 3) {
        continue;
      }
      for (const role of rung.targets) {
        const memberId = await holderOf(role);
        if (memberId && receivers.has(memberId) && !reached.has(memberId)) {
          reached.add(memberId);
          toldStep = rung.step;
        }
      }
    }
    const ruleKey = RULE_FOR_STEP[toldStep];
    if (!ruleKey || !isTriggerKey(ruleKey)) {
      // Loud rather than skipped. A rule key nothing defines is a defect in the
      // catalogue or in this map, and swallowing it would ship a nudge nobody
      // can trace back to a rule.
      throw new OperationError(
        "forbidden",
        `Escalation step ${toldStep} has no rule key the catalogue defines.`,
      );
    }

    // Drafted once per goal, not once per recipient: the escalation may reach
    // four people and they are all looking at one check-in. Only the champion's
    // own nudge carries it, because they are the one who can publish it.
    const holiday = await onHoliday(goal.spaceId);
    // Nothing is drafted for a space on holiday: the nudge it would ride on
    // is recorded and not sent.
    //
    // **Look before drafting** (plan 0.12.0 Q2). An objective stays overdue
    // until somebody publishes, so this runs every hour for the same due
    // date. A draft already made for it, in any state, means no model call:
    // a pending one is reused and a dismissed one is the person's answer.
    //
    // Nor for a champion who cannot receive it. The draft rides on their nudge
    // alone and leaves no row without one, so it was asked for again every hour.
    const wantsDraft =
      input.drafter !== undefined &&
      past > 0 &&
      !holiday &&
      goal.championId !== null &&
      receivers.has(goal.championId);
    const existingDraft = wantsDraft
      ? await existingDraftFor(
          tx,
          input.workspaceId,
          goal.id,
          new Date(goal.nextCheckInAt),
        )
      : null;
    const drafted =
      wantsDraft && !existingDraft
        ? await draftFor(tx, input, goal, past)
        : null;

    for (const role of step.targets) {
      const memberId = await holderOf(role);
      if (!memberId) {
        continue;
      }
      due.push({
        // The peer's message is its own rule (§11): an offer of help, not
        // the champion's reminder repeated to somebody else.
        ruleKey: role === "peer" ? "checkin.peer" : ruleKey,
        // Every check-in trigger is the Champion's, which is §6.4's own split
        // rather than a guess: its first table is the rhythm and its second is
        // quality, and `trigger()` carries the owner for exactly this.
        kind: trigger(ruleKey)?.owner === "coach" ? "quality" : "rhythm",
        subjectType: "goal",
        subjectId: goal.id,
        recipientMemberId: memberId,
        // The member's own channel is resolved at delivery (P4-T04b), because
        // that is where the per-rule override and the quiet hours live. In-app
        // is the floor: it is the one channel a member cannot switch off,
        // because the review inbox is an obligation rather than a message.
        channel: "in_app",
        escalationStep: toldStep,
        // Urgency is a property of **this recipient**, not of the step.
        //
        // A champion at step 5 is still the champion being reminded about their
        // own goal, and their daily reminder does not earn a quiet hour or a
        // pass through the weekly ceiling. The reviewer, coordinator and sponsor
        // are the escalation: somebody other than the owner of the work is
        // being told, and that is the part §6.3 says gets through.
        //
        // Deriving it from the step instead let a month of daily reminders sail
        // past a ceiling written to stop exactly that, which is what the
        // simulated month found.
        // A peer is offered a hand, not escalated to, so their quiet hours and
        // their weekly ceiling hold.
        // An owner who also holds a higher role is still the owner.
        urgent: role !== "peer" && memberId !== goal.championId,
        ...(holiday ? { onHoliday: true } : {}),
        // A pending draft for this due date rides on the nudge as it is, and
        // `recordProposalInTx` links it rather than writing a second one.
        ...(existingDraft?.status === "pending" && role === "champion"
          ? {
              proposal: {
                action: existingDraft.action,
                payload: existingDraft.payload,
                aiGenerated: existingDraft.aiGenerated,
              },
            }
          : {}),
        ...(drafted && role === "champion"
          ? {
              proposal: {
                action: "goals.publishDraftedCheckIn",
                payload: {
                  goalId: goal.id,
                  status: drafted.status,
                  confidence: drafted.confidence,
                  narrative: drafted.narrative,
                  values: [],
                },
                // A model wrote these words, and the review queue says so.
                aiGenerated: true,
              } as const,
            }
          : {}),
      });
    }
  }
  return weekOf(due);
}

/**
 * The week's check-ins as one message (OKRGoal UX review, backlog 8).
 *
 * A champion with two or more goals reaching their due date today hears once,
 * under `checkin.week`, about themselves, and the message opens the check-in
 * walker that holds them all. Their `checkin.due` rows for today are what it
 * replaces, so nobody is told the same thing twice. One goal due keeps its own
 * reminder, which already is that message. A drafted check-in that rode on a
 * replaced reminder is dropped with it: the walker composes each one.
 */
function weekOf(due: readonly DueNudge[]): DueNudge[] {
  const dueToday = new Map<string, number>();
  for (const nudge of due) {
    if (nudge.ruleKey === "checkin.due") {
      dueToday.set(
        nudge.recipientMemberId,
        (dueToday.get(nudge.recipientMemberId) ?? 0) + 1,
      );
    }
  }
  const out: DueNudge[] = [];
  const told = new Set<string>();
  for (const nudge of due) {
    if (
      nudge.ruleKey !== "checkin.due" ||
      (dueToday.get(nudge.recipientMemberId) ?? 0) < 2
    ) {
      out.push(nudge);
      continue;
    }
    if (told.has(nudge.recipientMemberId)) {
      continue;
    }
    told.add(nudge.recipientMemberId);
    const { proposal: _dropped, ...rest } = nudge;
    out.push({
      ...rest,
      ruleKey: "checkin.week",
      subjectType: "member",
      subjectId: nudge.recipientMemberId,
    });
  }
  return out;
}

/**
 * The drafted check-in already made for this objective's current due date.
 *
 * A proposal made while the objective is overdue is created after its due
 * moment, and a later due date starts after that proposal, so "created at or
 * after `nextCheckInAt`" tells one due date from the next without a new
 * column. Any status counts: pending is reused, dismissed or applied is a
 * decision about this due date.
 */
async function existingDraftFor(
  tx: WorkspaceTx,
  workspaceId: string,
  goalId: string,
  dueAt: Date,
): Promise<{
  readonly status: string;
  readonly action: string;
  readonly payload: Record<string, unknown>;
  readonly aiGenerated: boolean;
} | null> {
  const [row] = await tx
    .select({
      status: proposedChanges.status,
      action: proposedChanges.action,
      payload: proposedChanges.payload,
      aiGenerated: proposedChanges.aiGenerated,
    })
    .from(proposedChanges)
    .where(
      and(
        eq(proposedChanges.workspaceId, workspaceId),
        eq(proposedChanges.action, "goals.publishDraftedCheckIn"),
        eq(proposedChanges.subjectType, "goal"),
        eq(proposedChanges.subjectId, goalId),
        gte(proposedChanges.createdAt, dueAt),
      ),
    )
    // A pending one wins over an older decided one for the same due date.
    .orderBy(sql`(${proposedChanges.status} = 'pending') desc`)
    .limit(1);
  return row
    ? {
        status: row.status,
        action: row.action,
        payload: row.payload as Record<string, unknown>,
        aiGenerated: row.aiGenerated,
      }
    : null;
}

/**
 * One drafted check-in for a goal, or nothing.
 *
 * **Never throws.** A provider that is off, a budget that is spent or output
 * the schema refused twice all arrive here as null, and the nudge goes out
 * without a draft. A run that fell over because a model was having a bad
 * minute would take the whole rhythm with it, and the rhythm is the part that
 * has to work.
 *
 * `values: []` on the proposal, deliberately. A model may write a narrative and
 * read a status; it may not invent the numbers. Whoever applies the proposal
 * fills the values in the composer, which is where the key results and their
 * units are in front of them.
 */
async function draftFor(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly drafter?: AgentDrafter;
  },
  goal: {
    readonly id: string;
    readonly title: string;
    readonly health: string;
    readonly championId: string | null;
  },
  daysOverdue: number,
): Promise<DraftedCheckIn | null> {
  if (!input.drafter) {
    return null;
  }
  const rows = await tx
    .select({ title: keyResults.title, progressPct: keyResults.progressPct })
    .from(keyResults)
    .where(activeOnly(keyResults, eq(keyResults.goalId, goal.id)));

  try {
    return (
      (await input.drafter.draftCheckIn?.({
        locale: await resolveDraftLanguageInTx(
          tx,
          input.workspaceId,
          goal.championId,
        ),
        goalTitle: goal.title,
        daysOverdue,
        // `pending` is not a previous status, it is the absence of one, and
        // telling a model the goal was "pending" invites it to write about a
        // state nobody reported.
        previousStatus: goal.health === "pending" ? null : goal.health,
        keyResults: rows.map((row) => ({
          title: row.title,
          progressPct: Number(row.progressPct),
        })),
      })) ?? null
    );
  } catch {
    return null;
  }
}

/**
 * Write the rows, returning what was written.
 *
 * A suppressed nudge is a row with a reason and no `sent_at`, not an absence.
 * Four of the five reasons are decisions the product made, and one that drops
 * them silently cannot answer "why did nobody hear about this".
 */
export async function recordNudgesInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly due: readonly {
      readonly nudge: DueNudge;
      readonly suppressedReason: SuppressionReason | null;
      /**
       * When this one may be delivered (P5-T01b-b).
       *
       * Defaults to `at`. Later than `at` inside the member’s own quiet
       * hours, which AI-NATIVE-PLAN §5.4 says queues to the next open window
       * rather than dropping the message.
       */
      readonly deliverAt?: Date;
    }[];
    readonly at: Date;
    /** For the deduplication window, which also bounds held rows. */
    readonly thresholds: ResolvedThresholds;
    /**
     * The agent run these proposals belong to (P4-T05c-a).
     *
     * `proposed_changes.run_id` is not null, so without a run there is nothing
     * for a proposal to hang off and any proposal on a due nudge is skipped.
     * That is the correct behaviour rather than a gap: `nudges.run`, the hourly
     * queue an administrator can call by hand, is not an agent run and must not
     * invent one to look like it proposed something.
     */
    readonly runId?: string;
  },
): Promise<
  readonly {
    readonly id: string;
    readonly sent: boolean;
  }[]
> {
  const written: {
    id: string;
    sent: boolean;
  }[] = [];
  const heldFor = new Map<string, string[]>();
  for (const { nudge, suppressedReason, deliverAt } of input.due) {
    if (!isTriggerKey(nudge.ruleKey)) {
      throw new OperationError(
        "forbidden",
        `\`${nudge.ruleKey}\` is not a rule the method package defines.`,
      );
    }

    // The proposal is written first, so the nudge can carry its id in the same
    // insert rather than being updated a moment later. Both are on this
    // transaction, so they commit together or not at all.
    //
    // A suppressed nudge still gets its proposal. The suppression decided that
    // **the message** was noise, not that the change was unwanted, and the
    // review queue is an obligation rather than a message: P3-T08's rule that
    // a snooze never hides a review-inbox obligation is the same rule seen
    // from here.
    const proposalId =
      nudge.proposal && input.runId
        ? await recordProposalInTx(tx, {
            workspaceId: input.workspaceId,
            runId: input.runId,
            nudge,
            proposal: nudge.proposal,
          })
        : null;
    // Held once in the window, or a member past the ceiling gains a row and an
    // inbox item every hour. The proposal above is written either way: holding
    // the message does not withdraw the change it offers.
    if (
      suppressedReason !== null &&
      (await alreadyHeld(tx, {
        workspaceId: input.workspaceId,
        nudge,
        reason: suppressedReason,
        at: input.at,
        windowHours: input.thresholds["cadence.nudgeDeduplicationHours"],
      }))
    ) {
      continue;
    }
    // openokr:allow-mutation: runs on the transaction the calling Operation
    // opened, so the nudge rows and that Operation's audit row commit together.
    const [row] = await tx
      .insert(nudges)
      .values({
        workspaceId: input.workspaceId,
        ruleKey: nudge.ruleKey,
        kind: nudge.kind,
        subjectType: nudge.subjectType,
        subjectId: nudge.subjectId,
        recipientMemberId: nudge.recipientMemberId,
        channel: nudge.channel,
        escalationStep: nudge.escalationStep,
        scheduledFor: deliverAt ?? input.at,
        // Never stamped here (P5-T01b-b). A recorded nudge is owed to somebody
        // and not yet delivered; `deliverDueNudges` is what routes it, writes
        // the inbox row and stamps `sent_at`. Writing it here would have said
        // a message was sent before anything decided where it was going.
        //
        // A suppressed nudge is a row with a reason and no `sent_at`. Both
        // halves matter: the row is what makes the silence answerable.
        sentAt: null,
        suppressedReason,
        proposalId,
      })
      .returning({ id: nudges.id });
    if (row) {
      written.push({
        id: row.id,
        sent: suppressedReason === null,
      });
      if (suppressedReason === "ceiling") {
        const held = heldFor.get(nudge.recipientMemberId) ?? [];
        held.push(row.id);
        heldFor.set(nudge.recipientMemberId, held);
      }
      // The summary is what carries held messages into the inbox. With it held
      // for dormancy they go in now, so the inbox still fills.
      if (suppressedReason === "dormant") {
        await releaseHeldInTx(tx, {
          workspaceId: input.workspaceId,
          memberId: nudge.recipientMemberId,
          now: input.at,
        });
      }
    }
  }

  // §11: what the ceiling holds waits for the member's next summary. One who
  // turned the summary off has no next one, so it goes in their inbox now.
  if (heldFor.size > 0) {
    const summaryOff = await tx
      .select({ memberId: notificationSettings.memberId })
      .from(notificationSettings)
      .where(
        activeOnly(
          notificationSettings,
          and(
            inArray(notificationSettings.memberId, [...heldFor.keys()]),
            eq(notificationSettings.dailySummary, false),
          ),
        ),
      );
    for (const { memberId } of summaryOff) {
      await releaseHeldInTx(tx, {
        workspaceId: input.workspaceId,
        memberId,
        now: input.at,
        nudgeIds: heldFor.get(memberId) ?? [],
      });
    }
  }
  return written;
}

/**
 * Whether this silence is already on record: the same rule, subject, recipient
 * and reason inside the deduplication window, at this escalation step or a
 * higher one. A step that rises is new and gets its own row.
 */
async function alreadyHeld(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly nudge: DueNudge;
    readonly reason: SuppressionReason;
    readonly at: Date;
    readonly windowHours: number;
  },
): Promise<boolean> {
  const [row] = await tx
    .select({ id: nudges.id })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        and(
          eq(nudges.workspaceId, input.workspaceId),
          eq(nudges.ruleKey, input.nudge.ruleKey),
          eq(nudges.subjectType, input.nudge.subjectType),
          eq(nudges.subjectId, input.nudge.subjectId),
          eq(nudges.recipientMemberId, input.nudge.recipientMemberId),
          eq(nudges.suppressedReason, input.reason),
          gte(nudges.escalationStep, input.nudge.escalationStep),
          // `scheduledFor` rather than `createdAt`: it carries the run's clock.
          gt(
            nudges.scheduledFor,
            new Date(input.at.getTime() - input.windowHours * 3_600_000),
          ),
        ),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Writes one proposal, unless an identical one is already waiting.
 *
 * **One pending proposal per subject per action.** A run happens every hour and
 * the condition that raised it holds until somebody acts, so an unguarded
 * insert would grow the review queue by one row an hour for a KPI nobody has
 * got to yet. The deduplication window does that job for nudges; this is the
 * same idea for the queue, and it has to be a distinct check because a proposal
 * has no `scheduled_for` to compare.
 *
 * Only `pending` blocks a new one. A proposal somebody dismissed was a decision
 * about that proposal, and a KPI still unhealthy a week later is entitled to be
 * offered again rather than silently never mentioned.
 */
async function recordProposalInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly runId: string;
    readonly nudge: DueNudge;
    readonly proposal: NudgeProposal;
  },
): Promise<string | null> {
  const [existing] = await tx
    .select({ id: proposedChanges.id })
    .from(proposedChanges)
    .where(
      and(
        eq(proposedChanges.workspaceId, input.workspaceId),
        eq(proposedChanges.status, "pending"),
        eq(proposedChanges.action, input.proposal.action),
        eq(proposedChanges.subjectType, input.nudge.subjectType),
        eq(proposedChanges.subjectId, input.nudge.subjectId),
      ),
    )
    .limit(1);
  if (existing) {
    // Linked to the one already waiting rather than skipped, so today's nudge
    // still points at something the recipient can act on.
    return existing.id;
  }

  // openokr:allow-mutation: the calling Operation's own transaction, so the
  // proposal, the nudge that carries it and the audit row commit together.
  const [row] = await tx
    .insert(proposedChanges)
    .values({
      workspaceId: input.workspaceId,
      runId: input.runId,
      action: input.proposal.action,
      payload: input.proposal.payload,
      subjectType: input.nudge.subjectType,
      subjectId: input.nudge.subjectId,
      aiGenerated: input.proposal.aiGenerated,
    })
    .returning({ id: proposedChanges.id });
  return row?.id ?? null;
}

/** The members who can receive a nudge (`canReceiveNudge`). */
export async function nudgeRecipientIds(
  tx: WorkspaceTx,
  workspaceId: string,
): Promise<ReadonlySet<string>> {
  const rows = await tx
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        and(eq(workspaceMembers.workspaceId, workspaceId), canReceiveNudge()),
      ),
    );
  return new Set(rows.map((row) => row.id));
}

export interface SuppressionContext {
  readonly workspaceQuietMode: boolean;
  /** Only the rules this workspace has changed, by key. */
  readonly rules: ReadonlyMap<
    string,
    { readonly enabled: boolean; readonly quietModeExempt: boolean }
  >;
  /** Each member's timezone and quiet window. */
  readonly members: ReadonlyMap<
    string,
    {
      readonly timeZone: string;
      readonly quietHours: {
        readonly start: string;
        readonly end: string;
      } | null;
    }
  >;
  /** How many nudges each member has already had in the last seven days. */
  /**
   * Messages each member has this week, counted on as a run decides, so one
   * run cannot send a member past the ceiling on its own.
   */
  readonly sentThisWeek: Map<string, number>;
}

/**
 * Everything the suppression decision needs, loaded once for the whole run.
 *
 * Per nudge would be four queries times the number of goals, and the answer for
 * a member does not change between two nudges in the same run.
 */
export async function loadSuppressionContext(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly now: Date;
    readonly workspaceTimeZone: string;
  },
): Promise<SuppressionContext> {
  const [settings] = await tx
    .select({ quietMode: rhythmSettings.quietMode })
    .from(rhythmSettings)
    .where(eq(rhythmSettings.workspaceId, input.workspaceId))
    .limit(1);

  const ruleRows = await tx
    .select({
      ruleKey: nudgeRules.ruleKey,
      enabled: nudgeRules.enabled,
      quietModeExempt: nudgeRules.quietModeExempt,
    })
    .from(nudgeRules)
    .where(
      activeOnly(nudgeRules, eq(nudgeRules.workspaceId, input.workspaceId)),
    );

  const memberRows = await tx
    .select({
      id: workspaceMembers.id,
      timezone: workspaceMembers.timezone,
      quietHours: workspaceMembers.quietHours,
    })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        eq(workspaceMembers.workspaceId, input.workspaceId),
      ),
    );

  const weekAgo = new Date(input.now.getTime() - 7 * 86_400_000);
  // Every message this week that goes out: sent, or waiting out the member's
  // quiet hours, which goes out all the same in the morning. Counting only
  // what had been sent let a night's hourly runs each queue another.
  const weekRows = await tx
    .select({ memberId: nudges.recipientMemberId, sent: count(nudges.id) })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        and(
          eq(nudges.workspaceId, input.workspaceId),
          isNull(nudges.suppressedReason),
          gte(nudges.scheduledFor, weekAgo),
          // The daily digest carries what the ceiling holds back, so it is
          // not counted against it (§11, P9-T19a-c-b).
          ne(nudges.ruleKey, CEILING_CARRIER),
        ),
      ),
    )
    .groupBy(nudges.recipientMemberId);

  return {
    workspaceQuietMode: settings?.quietMode ?? false,
    rules: new Map(
      ruleRows.map((row) => [
        row.ruleKey,
        { enabled: row.enabled, quietModeExempt: row.quietModeExempt },
      ]),
    ),
    members: new Map(
      memberRows.map((row) => [
        row.id,
        {
          // A member with no timezone of their own follows the workspace's,
          // which is the §4.14 default rather than a guess.
          timeZone: row.timezone ?? input.workspaceTimeZone,
          quietHours: row.quietHours ?? null,
        },
      ]),
    ),
    sentThisWeek: new Map(weekRows.map((row) => [row.memberId, row.sent])),
  };
}

/** The most recent nudge this member already has about this subject. */
async function previousFor(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly nudge: DueNudge;
    readonly now: Date;
  },
): Promise<{ hoursAgo: number; escalationStep: number } | null> {
  const [row] = await tx
    .select({
      scheduledFor: nudges.scheduledFor,
      escalationStep: nudges.escalationStep,
    })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        and(
          eq(nudges.workspaceId, input.workspaceId),
          eq(nudges.recipientMemberId, input.nudge.recipientMemberId),
          eq(nudges.subjectType, input.nudge.subjectType),
          eq(nudges.subjectId, input.nudge.subjectId),
          // Only what is said counts: sent, or deferred past quiet hours and
          // going out in the morning. A nudge the product suppressed was never
          // heard, so treating it as a previous message would silence the
          // next one for a day on the strength of nothing.
          isNull(nudges.suppressedReason),
        ),
      ),
    )
    .orderBy(desc(nudges.scheduledFor))
    .limit(1);
  if (!row) {
    return null;
  }
  return {
    hoursAgo: (input.now.getTime() - row.scheduledFor.getTime()) / 3_600_000,
    escalationStep: row.escalationStep,
  };
}

/**
 * How far away this member's snooze on this subject reaches, in hours.
 *
 * **`nudges.snooze` wrote this column and nothing read it** (found at
 * P7-T04). The action stamps `snoozed_until` on every nudge row for the
 * member and subject, and `decideSuppression` passed a hard-coded null to the
 * suppression rules, so a member who snoozed a subject kept being nudged
 * about it. The rule itself was already written and golden-mastered in
 * `packages/method`; it had no caller.
 *
 * Null when nothing is snoozed or the snooze has run out. Negative values are
 * not returned: a snooze that expired is not a snooze.
 */
async function snoozeHoursAway(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly nudge: DueNudge;
    readonly now: Date;
  },
): Promise<number | null> {
  const [row] = await tx
    .select({ snoozedUntil: nudges.snoozedUntil })
    .from(nudges)
    .where(
      activeOnly(
        nudges,
        and(
          eq(nudges.workspaceId, input.workspaceId),
          eq(nudges.recipientMemberId, input.nudge.recipientMemberId),
          eq(nudges.subjectType, input.nudge.subjectType),
          eq(nudges.subjectId, input.nudge.subjectId),
          isNotNull(nudges.snoozedUntil),
          gt(nudges.snoozedUntil, input.now),
        ),
      ),
    )
    .orderBy(desc(nudges.snoozedUntil))
    .limit(1);
  if (!row?.snoozedUntil) {
    return null;
  }
  return (row.snoozedUntil.getTime() - input.now.getTime()) / 3_600_000;
}

/** The member's local hour and minute, for the quiet-hours check. */
const localTimeIn = (now: Date, timeZone: string) => {
  // machine use: extracting time parts
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { hour: value("hour") % 24, minute: value("minute") };
};

/**
 * The suppression decision for one due nudge, with its reason.
 *
 * Returns null to send. The reason is what the row carries, so the volume
 * dashboard can say which decision cost a workspace its messages.
 */
export async function decideSuppression(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly nudge: DueNudge;
    readonly now: Date;
    readonly context: SuppressionContext;
    readonly thresholds: ResolvedThresholds;
    /** Whether the recipient has stopped (`dormantMembersInTx`). */
    readonly dormant?: boolean;
  },
): Promise<SuppressionReason | null> {
  const rule = input.context.rules.get(input.nudge.ruleKey);
  const member = input.context.members.get(input.nudge.recipientMemberId);
  const previous = await previousFor(tx, {
    workspaceId: input.workspaceId,
    nudge: input.nudge,
    now: input.now,
  });

  const reason = suppressionFor(
    {
      ruleKey: input.nudge.ruleKey,
      escalationStep: input.nudge.escalationStep,
      urgent: input.nudge.urgent,
      // No row means the canon default, which is enabled. §4.14: nothing has to
      // be configured before the product works.
      ruleEnabled: rule?.enabled ?? true,
      quietModeExempt: rule?.quietModeExempt ?? false,
      workspaceQuietMode: input.context.workspaceQuietMode,
      previous,
      localTime: localTimeIn(input.now, member?.timeZone ?? "UTC"),
      quietHours: member?.quietHours ?? null,
      // The member's own snooze on this subject. It silences what the product
      // says and never the obligation itself: the review inbox and the goal's
      // own overdue state are unaffected, which `nudge-safety.test.ts` asserts
      // in the same test.
      snoozedUntilHoursAway: await snoozeHoursAway(tx, {
        workspaceId: input.workspaceId,
        nudge: input.nudge,
        now: input.now,
      }),
      sentThisWeek:
        input.context.sentThisWeek.get(input.nudge.recipientMemberId) ?? 0,
      onHoliday: input.nudge.onHoliday ?? false,
      onLeave: input.nudge.onLeave ?? false,
      dormant: input.dormant ?? false,
    },
    input.thresholds,
  );
  // What this run lets through counts toward the ceiling for the rest of it,
  // as it will for the next run once recorded. The summary carries what the
  // ceiling holds, so it is not counted against it.
  if (reason === null && input.nudge.ruleKey !== CEILING_CARRIER) {
    const member = input.nudge.recipientMemberId;
    input.context.sentThisWeek.set(
      member,
      (input.context.sentThisWeek.get(member) ?? 0) + 1,
    );
  }
  return reason;
}

/**
 * Every acknowledgement nudge due in this workspace (P4-T04c).
 *
 * §11: the reviewer is asked one day after publication and the coordinator is
 * brought in at three. A published check-in nobody acknowledged is a loop left
 * open, and the person who left it open is the reviewer rather than the
 * champion who wrote it.
 *
 * The reviewer **of record** is the one on the check-in row, not whoever holds
 * the role today. P3-T08 stamped it at publication for exactly this reason: a
 * reassignment moves the obligation only while it is still open, and a closed
 * loop keeps the member who actually closed it.
 */
export async function dueAcknowledgementNudges(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly now: Date;
    readonly thresholds: ResolvedThresholds;
    /**
     * The agent this reads as, when it is an agent's run (completeness review
     * H-04). Absent reads everything, which is what a person's own run does.
     */
    readonly scope?: AgentScope;
  },
): Promise<readonly DueNudge[]> {
  const rows = await tx
    .select({
      id: checkIns.id,
      // The check-in's subject is always a goal today, and the column pair says
      // so rather than a foreign key named for it.
      goalId: checkIns.subjectId,
      publishedAt: checkIns.publishedAt,
      reviewerMemberId: checkIns.reviewerMemberId,
    })
    .from(checkIns)
    .innerJoin(goals, eq(goals.id, checkIns.subjectId))
    .leftJoin(cycles, eq(cycles.id, goals.cycleId))
    .where(
      activeOnly(
        checkIns,
        eq(checkIns.workspaceId, input.workspaceId),
        isNotNull(checkIns.publishedAt),
        // An acknowledged check-in is a closed loop and owes nobody anything.
        isNull(checkIns.acknowledgedAt),
        // The same rule the review inbox lists by (METHOD.md §2.5): one per
        // goal, on its latest check-in, and none once the goal or its cycle
        // is closed. The ladder must not chase what Review no longer lists.
        isNull(goals.deletedAt),
        goalStillOpen(),
        isLatestPublishedOnGoal(),
        // Lapsed past the window (§11, OKRGoal UX review H4): Review no
        // longer lists it, so the ladder no longer asks.
        withinAcknowledgementWindow(
          input.now,
          input.thresholds["cadence.acknowledgementWindowDays"],
        ),
        input.scope ? agentSeesCheckIn(input.scope) : undefined,
      ),
    );

  const due: DueNudge[] = [];
  for (const row of rows) {
    if (!row.publishedAt || !row.reviewerMemberId) {
      continue;
    }
    const days = Math.floor(
      (input.now.getTime() - row.publishedAt.getTime()) / 86_400_000,
    );
    const step = acknowledgementEscalation(days, input.thresholds);
    if (step.step === null) {
      continue;
    }
    const ruleKey = step.step >= 2 ? "ack.overdue" : "ack.owed";
    if (!isTriggerKey(ruleKey)) {
      throw new OperationError(
        "forbidden",
        `\`${ruleKey}\` is not a rule the method package defines.`,
      );
    }

    for (const role of step.targets) {
      const memberId =
        role === "reviewer"
          ? row.reviewerMemberId
          : await memberForRole(
              tx,
              await goalRolesFor(tx, input.workspaceId, row.goalId),
              role,
            );
      if (!memberId) {
        continue;
      }
      due.push({
        ruleKey,
        kind: trigger(ruleKey)?.owner === "coach" ? "quality" : "rhythm",
        subjectType: "check_in",
        subjectId: row.id,
        recipientMemberId: memberId,
        channel: "in_app",
        escalationStep: step.step,
        // Same rule from the other side: the reviewer owns this obligation, so
        // their own reminder is not an escalation. The coordinator's is.
        urgent: role !== "reviewer",
      });
    }
  }
  return due;
}

/** The role columns a goal carries, for resolving a ladder target. */
export async function goalRolesFor(
  tx: WorkspaceTx,
  workspaceId: string,
  goalId: string,
): Promise<{
  championId: string | null;
  reviewerId: string | null;
  spaceId: string | null;
  cycleId: string | null;
}> {
  const [goal] = await tx
    .select({
      championId: goals.championId,
      reviewerId: goals.reviewerId,
      spaceId: goals.spaceId,
      cycleId: goals.cycleId,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.id, goalId),
        eq(goals.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  if (!goal) {
    return {
      championId: null,
      reviewerId: null,
      spaceId: null,
      cycleId: null,
    };
  }
  // The same rule as the check-in ladder above (P9-T04).
  return (await reviewersAreOff(tx, workspaceId))
    ? { ...goal, reviewerId: null }
    : goal;
}

/** Whether this workspace has turned per-goal reviewers off (METHOD.md §2.5). */
async function reviewersAreOff(
  tx: WorkspaceTx,
  workspaceId: string,
): Promise<boolean> {
  return (
    practiceFromRow(await readRhythmRow(tx, workspaceId)).practice.reviewer ===
    "off"
  );
}
