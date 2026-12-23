/**
 * Maintaining `next_check_in_at`, and the staleness sweep (P3-T06).
 *
 * The engine next door decides the dates. This is the half that reads and writes
 * rows, and it is the only place `goals.next_check_in_at` is written.
 *
 * §8 of the cadence design lists what resets the cadence. Four of the seven
 * events are here: creation, a frequency or anchor change, a close and a reopen.
 * Publication is the fifth and needs check-ins (P3-T07); deleting the latest
 * check-in is the sixth and needs the same. Moving a goal between cycles is the
 * seventh and deliberately changes nothing, because the rhythm belongs to the
 * goal.
 *
 * The workspace default frequency changing rewrites nothing either. Goals hold
 * their own frequency, seeded from the default at creation, because one setting
 * change silently moving thousands of deadlines is not a setting change anybody
 * would expect.
 */
import {
  activeOnly,
  blockers,
  cycles,
  goals,
  type WorkspaceTx,
} from "@openokr/db";
import {
  type CheckInFrequency,
  type ResolvedThresholds,
  rhythmStartsOn,
  rhythmWindowClosesOn,
} from "@openokr/method";
import { eq, inArray, isNotNull, isNull, lt, ne } from "drizzle-orm";
import {
  formatLocalDate,
  localDateIn,
  parseLocalDate,
} from "../cycles/generation.ts";
import { workspaceTimeZone } from "../cycles/service.ts";
import { followGoalDueInTx } from "./blockers.ts";
import {
  type CadenceAnchor,
  clearOfHolidays,
  dueInstant,
  firstDue,
} from "./engine.ts";
import { spaceHolidaysInTx } from "./holidays.ts";

type AnyTx<TSchema extends Record<string, unknown> = Record<string, never>> =
  WorkspaceTx<TSchema>;

interface CadenceSettings {
  readonly frequency: CheckInFrequency;
  readonly anchor: CadenceAnchor;
  readonly timeZone: string;
}

/**
 * The cadence a goal runs on: its own frequency where it has one, the workspace
 * default otherwise.
 */
function resolveCadence(
  goalFrequency: CheckInFrequency | null,
  thresholds: ResolvedThresholds,
  timeZone: string,
): CadenceSettings {
  return {
    frequency: goalFrequency ?? thresholds["cadence.checkInFrequency"],
    anchor: thresholds["cadence.anchorDay"],
    timeZone,
  };
}

/**
 * The date an objective with no check-in yet is counted from: `from`, or later
 * where its cycle is not running then (§3b of the cadence design).
 */
export async function rhythmStartInTx<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: AnyTx<TSchema>,
  input: {
    readonly workspaceId: string;
    readonly cycleId: string | null;
    readonly level: string;
    readonly from: Date;
    readonly timeZone: string;
    readonly thresholds: ResolvedThresholds;
  },
): Promise<string> {
  const from = formatLocalDate(localDateIn(input.from, input.timeZone));
  if (!input.cycleId) {
    return from;
  }
  const [cycle] = await tx
    .select({
      mode: cycles.mode,
      startsOn: cycles.startsOn,
      endsOn: cycles.endsOn,
      publishedAt: cycles.publishedAt,
      companyPublishedAt: cycles.companyPublishedAt,
    })
    .from(cycles)
    .where(
      activeOnly(
        cycles,
        eq(cycles.workspaceId, input.workspaceId),
        eq(cycles.id, input.cycleId),
      ),
    )
    .limit(1);
  if (!cycle) {
    return from;
  }
  // The company set is published on its own first (§2.2).
  const published =
    input.level === "company"
      ? (cycle.companyPublishedAt ?? cycle.publishedAt)
      : cycle.publishedAt;
  return rhythmStartsOn(
    from,
    {
      mode: cycle.mode,
      startsOn: cycle.startsOn,
      endsOn: cycle.endsOn,
      publishedOn: published
        ? formatLocalDate(localDateIn(new Date(published), input.timeZone))
        : null,
    },
    input.thresholds,
  );
}

/**
 * Stamps the first due date on a goal, counted from a reference instant read as a
 * local date in the workspace timezone.
 *
 * Used at creation and again at reopen. Both are "start the rhythm from now", and
 * §8 says a reopened goal is not instantly overdue. Until the first check-in the
 * count also waits for the cycle (§3b); after it the rhythm is the goal's own.
 */
export async function stampFirstDue<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: AnyTx<TSchema>,
  workspaceId: string,
  goalId: string,
  thresholds: ResolvedThresholds,
  from: Date,
): Promise<void> {
  const [goal] = await tx
    .select({
      frequency: goals.checkInFrequency,
      spaceId: goals.spaceId,
      cycleId: goals.cycleId,
      level: goals.level,
      lastCheckInId: goals.lastCheckInId,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, workspaceId),
        eq(goals.id, goalId),
      ),
    )
    .limit(1);
  if (!goal) {
    return;
  }

  const timeZone = await workspaceTimeZone(tx, workspaceId);
  const settings = resolveCadence(goal.frequency, thresholds, timeZone);
  const start = goal.lastCheckInId
    ? formatLocalDate(localDateIn(from, timeZone))
    : await rhythmStartInTx(tx, {
        workspaceId,
        cycleId: goal.cycleId,
        level: goal.level,
        from,
        timeZone,
        thresholds,
      });
  // Never due in a period the space marked as a holiday (§7.4, P9-T19b-a).
  const due = clearOfHolidays(
    firstDue(parseLocalDate(start), settings.frequency, settings.anchor),
    settings.frequency,
    settings.anchor,
    await spaceHolidaysInTx(tx, workspaceId, goal.spaceId),
  );

  // openokr:allow-mutation: runs on the transaction the calling Operation
  // opened, so the due date commits with the change that set it.
  await tx
    .update(goals)
    .set({ nextCheckInAt: dueInstant(due, timeZone), updatedAt: from })
    .where(activeOnly(goals, eq(goals.id, goalId)));
}

/**
 * Counts again for an objective moved between cycles with no check-in yet, but
 * only where one of the two cycles is not running: a move between running
 * cycles must not excuse an overdue objective.
 */
export async function restampOnMoveInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly goalId: string;
    readonly fromCycleId: string | null;
    readonly toCycleId: string;
    readonly thresholds: ResolvedThresholds;
    readonly now: Date;
  },
): Promise<void> {
  const [goal] = await tx
    .select({
      level: goals.level,
      nextCheckInAt: goals.nextCheckInAt,
      lastCheckInId: goals.lastCheckInId,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        eq(goals.id, input.goalId),
      ),
    )
    .limit(1);
  if (!goal?.nextCheckInAt || goal.lastCheckInId) {
    return;
  }
  const timeZone = await workspaceTimeZone(tx, input.workspaceId);
  const today = formatLocalDate(localDateIn(input.now, timeZone));
  const running = async (cycleId: string | null) =>
    (await rhythmStartInTx(tx, {
      workspaceId: input.workspaceId,
      cycleId,
      level: goal.level,
      from: input.now,
      timeZone,
      thresholds: input.thresholds,
    })) === today;
  if ((await running(input.fromCycleId)) && (await running(input.toCycleId))) {
    return;
  }
  await stampFirstDue(
    tx,
    input.workspaceId,
    input.goalId,
    input.thresholds,
    input.now,
  );
  await followGoalDueInTx(tx, {
    workspaceId: input.workspaceId,
    goalId: input.goalId,
    now: input.now,
  });
}

/**
 * Publishing a set starts its objectives' rhythm (§3b). Those with no check-in
 * yet are counted again from the publication day, unless the window has already
 * closed: check-ins owed since then stay owed.
 *
 * Read and written in batches, because a set can hold thousands of objectives.
 */
export async function recountOnPublishInTx(
  tx: WorkspaceTx,
  input: {
    readonly workspaceId: string;
    readonly cycle: {
      readonly id: string;
      readonly mode: "annual" | "quarterly";
      readonly startsOn: string;
      readonly endsOn: string;
    };
    /** Which levels this publication step puts out. */
    readonly levels: "company" | "below_company" | "all";
    readonly thresholds: ResolvedThresholds;
    readonly now: Date;
  },
): Promise<void> {
  const timeZone = await workspaceTimeZone(tx, input.workspaceId);
  const today = formatLocalDate(localDateIn(input.now, timeZone));
  if (today > rhythmWindowClosesOn(input.cycle, input.thresholds)) {
    return;
  }

  const rows = await tx
    .select({
      id: goals.id,
      frequency: goals.checkInFrequency,
      spaceId: goals.spaceId,
    })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, input.workspaceId),
        eq(goals.cycleId, input.cycle.id),
        isNull(goals.closedAt),
        isNotNull(goals.nextCheckInAt),
        isNull(goals.lastCheckInId),
        input.levels === "company"
          ? eq(goals.level, "company")
          : input.levels === "below_company"
            ? ne(goals.level, "company")
            : undefined,
      ),
    );

  const start = parseLocalDate(
    rhythmStartsOn(
      today,
      { ...input.cycle, publishedOn: today },
      input.thresholds,
    ),
  );
  const holidays = new Map<
    string | null,
    Awaited<ReturnType<typeof spaceHolidaysInTx>>
  >();
  const byDue = new Map<string, string[]>();
  for (const row of rows) {
    let marked = holidays.get(row.spaceId);
    if (!marked) {
      marked = await spaceHolidaysInTx(tx, input.workspaceId, row.spaceId);
      holidays.set(row.spaceId, marked);
    }
    const settings = resolveCadence(row.frequency, input.thresholds, timeZone);
    const due = formatLocalDate(
      clearOfHolidays(
        firstDue(start, settings.frequency, settings.anchor),
        settings.frequency,
        settings.anchor,
        marked,
      ),
    );
    const ids = byDue.get(due);
    if (ids) {
      ids.push(row.id);
    } else {
      byDue.set(due, [row.id]);
    }
  }
  for (const [due, ids] of byDue) {
    // openokr:allow-mutation: the publishing Operation's own transaction.
    await tx
      .update(goals)
      .set({
        nextCheckInAt: dueInstant(parseLocalDate(due), timeZone),
        updatedAt: input.now,
      })
      .where(activeOnly(goals, inArray(goals.id, ids)));
  }
  if (rows.length === 0) {
    return;
  }

  // Only the objectives that have a blocker to carry along (§7.3).
  const blocked = await tx
    .selectDistinct({ goalId: blockers.goalId })
    .from(blockers)
    .where(
      activeOnly(
        blockers,
        eq(blockers.workspaceId, input.workspaceId),
        inArray(
          blockers.goalId,
          rows.map((row) => row.id),
        ),
        isNull(blockers.resolvedAt),
      ),
    );
  for (const { goalId } of blocked) {
    if (goalId) {
      await followGoalDueInTx(tx, {
        workspaceId: input.workspaceId,
        goalId,
        now: input.now,
      });
    }
  }
}

/**
 * Clears the due date. A closed goal is never due, and leaving a date on it would
 * make the staleness sweep report an archive as neglected.
 */
export async function clearDue<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: AnyTx<TSchema>, workspaceId: string, goalId: string): Promise<void> {
  // openokr:allow-mutation: the calling Operation's own transaction.
  await tx
    .update(goals)
    .set({ nextCheckInAt: null, updatedAt: new Date() })
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, workspaceId),
        eq(goals.id, goalId),
      ),
    );
}

export interface SweepResult {
  readonly examined: number;
  readonly flipped: number;
}

/**
 * The staleness sweep (§5 of the cadence design).
 *
 * Writes health only, for open goals whose grace boundary has passed, and it is
 * idempotent: a second run over the same rows changes nothing because they
 * already read `outdated`.
 *
 * The comparison is on the stored instant rather than on local dates, because the
 * instant already carries the local end of the due date in the workspace
 * timezone. `due + grace` in absolute terms is therefore the right boundary, and
 * the boundary is exclusive: at exactly the grace limit the goal is not yet
 * outdated.
 *
 * A goal already reading `achieved` or `missed` is closed, and closed goals have
 * no due date to be past. The filter is on `closed_at` rather than on health, so
 * a health value that somehow disagreed with the close cannot smuggle a goal in.
 */
export async function sweepStaleness<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: AnyTx<TSchema>,
  workspaceId: string,
  thresholds: ResolvedThresholds,
  now: Date,
): Promise<SweepResult> {
  const graceDays = thresholds["cadence.stalenessGraceDays"];
  // Anything due before this instant has used up its whole grace window.
  const boundary = new Date(now.getTime() - graceDays * 86_400_000);

  const due = await tx
    .select({ id: goals.id, health: goals.health })
    .from(goals)
    .where(
      activeOnly(
        goals,
        eq(goals.workspaceId, workspaceId),
        isNull(goals.closedAt),
        isNotNull(goals.nextCheckInAt),
        lt(goals.nextCheckInAt, boundary),
      ),
    );

  const stale = due.filter((row) => row.health !== "outdated");
  for (const row of stale) {
    // openokr:allow-mutation: the calling Operation's own transaction.
    await tx
      .update(goals)
      .set({ health: "outdated", updatedAt: now })
      .where(activeOnly(goals, eq(goals.id, row.id)));
  }

  return { examined: due.length, flipped: stale.length };
}

/**
 * How many days past due a goal is, in its workspace's calendar.
 *
 * The nudge engine at P4-T05 feeds this to `escalation` in `packages/method`.
 * Returned as a whole number of local days rather than an hour count, because the
 * ladder is written in days and a goal due at 23:59 is one day overdue at any hour
 * of the next day.
 */
export function daysPastDue(
  nextCheckInAt: Date | string | null,
  now: Date,
  timeZone: string,
): number | null {
  if (!nextCheckInAt) {
    return null;
  }
  const dueLocal = localDateIn(new Date(nextCheckInAt), timeZone);
  const todayLocal = localDateIn(now, timeZone);
  const asUtc = (date: { year: number; month: number; day: number }): number =>
    Date.UTC(date.year, date.month - 1, date.day);
  return Math.round((asUtc(todayLocal) - asUtc(dueLocal)) / 86_400_000);
}

/** The due date as the local date a surface should render. */
export function dueLocalDate(
  nextCheckInAt: Date | string | null,
  timeZone: string,
): string | null {
  if (!nextCheckInAt) {
    return null;
  }
  return formatLocalDate(localDateIn(new Date(nextCheckInAt), timeZone));
}
