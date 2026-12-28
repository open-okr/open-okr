/**
 * The scheduler host (P6-G01a).
 *
 * **This is the process that makes the product active.** CLAUDE.md's second
 * differentiator is that two agent members ship with every workspace and that
 * they initiate, escalate and propose. `registerAgentSchedules` has declared
 * the Champion's four cadences since P4-T05a, `agents.runChampion` and
 * `agents.runCoach` have worked since P4-T05b and P4-T06a, and nothing in this
 * repository has ever constructed a `JobQueue`. So no nudge the product can
 * produce had ever been sent by the product: every one of them waited for an
 * administrator to press Run now on `/admin/agents`. The gap audit of
 * 7 September 2026 recorded it as B-01, the first blocker on the list.
 *
 * **In the web process, beside the relay, for the reason P5-T01a already
 * settled.** Next traces only `pg` into the standalone output and compiles the
 * rest into its server chunks, so a separate worker container would mean either
 * shipping the AI, mail and socket dependencies a second time or adding a
 * bundler. Running where every driver is already loaded costs nothing and works
 * in every deployment shape, including one container started by hand.
 *
 * **Several hosts are wasteful rather than dangerous**, which is a weaker
 * guarantee than the relay's and worth stating. pg-boss keeps one schedule per
 * job name however many processes declare it, and hands a queued job to one
 * worker. What several hosts cost is the polling. `OPENOKR_SCHEDULER=elsewhere`
 * on the serving replicas leaves one instance doing it, which is what the Helm
 * chart's worker does (plan 0.8.0 H10d, docs/design/worker-deployment.md D2).
 *
 * **A failing workspace never stops the sweep.** `agents.runChampion` raises
 * `not_found` for a workspace whose Champion is turned off, which is an
 * ordinary state and not an error, and any workspace can fail for its own
 * reasons. Each is run in its own try, and the job reports what it did.
 */
import { PgBossJobQueue, purgeSettledOutbox } from "@openokr/adapters";
import {
  AGENT_SCHEDULES,
  CHAMPION_CYCLE_JOB,
  CHAMPION_DAILY_JOB,
  CHAMPION_HOURLY_JOB,
  CHAMPION_WEEKLY_JOB,
  COACH_NIGHTLY_JOB,
  COACH_SWEEP_LOCAL_HOUR,
  registerAgentSchedules,
} from "@openokr/agents";
import { type Env, loadEnv } from "@openokr/config";
import {
  adoptWorkspaces,
  callAction,
  chainWorkspace,
  defaultMetrics,
  FLOWYTEAM_IMPORT_TOPIC,
  fillAlignmentScores,
  isCloudEnabled,
  listLiveWorkspaces,
  METRIC,
  measureAllWorkspaces,
  outboxRetentionDays,
  purgeFinishedAgentSignInRequests,
  purgeSpentDeviceAuthorisations,
  purgeStaleSignInAttempts,
  purgeWebhookDeliveries,
  recheckSSODomains,
  recordSchedulerHeartbeat as recordSharedHeartbeat,
  remindBeforeErasure,
  remindTrialsEnding,
  reportError,
  runDueDeletions,
  sweepEndedCycles,
  sweepExpiredSessions,
  sweepTrials,
} from "@openokr/core";
import { schedulerMode } from "./background-work";
import { getCache } from "./cache";
import { getDns } from "./dns";
import { drafterForAgent } from "./drafter";
import { runFlowyteamImportFromJob } from "./flowyteam";
import { getInstanceName } from "./instance-name";
import { getPool } from "./pool";
import { getKeyRing } from "./secrets";
import { onShutdown } from "./shutdown";
import { getStorage } from "./storage";

const log = (message: string): void => {
  process.stdout.write(`scheduler: ${message}\n`);
};

const logError = (message: string): void => {
  process.stderr.write(`scheduler: ${message}\n`);
};

/**
 * How long before the drain's bound pg-boss hands back the jobs still
 * running (docs/design/worker-deployment.md D7): time for it to fail them and
 * close its pool before the process exits.
 */
const HAND_BACK_BEFORE_MS = 3_000;

/** pg-boss's own floor for a stop's timeout. */
const MIN_HAND_BACK_MS = 1_000;

const reason = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Whether this process runs the recurring work: `on` only. `elsewhere` means
 * another process of this instance runs it (`background-work.ts`).
 *
 * Read through the validated environment rather than `process.env`, so
 * `OPENOKR_SCHEDULER=of` is a boot error naming the variable rather than a
 * deployment that quietly stops chasing anybody.
 */
export function schedulerEnabled(
  env: Pick<Env, "OPENOKR_SCHEDULER"> = loadEnv(),
): boolean {
  return schedulerMode(env) === "on";
}

/** A workspace, as much of it as a scheduled run needs to decide. */
export interface SchedulableWorkspace {
  readonly id: string;
  readonly slug: string;
  /** The workspace's own timezone, `UTC` when it has never set one. */
  readonly timezone: string;
  /**
   * Whether writes are accepted. Absent counts as `active`, so a caller that
   * does not know the state keeps today's behaviour.
   */
  readonly state?: "active" | "read_only" | "frozen";
}

/**
 * The per-workspace runs that still run when the workspace is frozen or
 * read-only. Every other one goes through `callAction` or `runOperation`, and
 * the freeze overlay (`operation.ts`, step 0) refuses a non-recovery action
 * there, so running it only produces a failed count on every tick for as long
 * as the workspace stays closed (plan 0.11.1 Q6).
 *
 * - `audit.chain`: calls `chainWorkspace` directly, no Operation. A frozen
 *   workspace still has unchained audit rows, and the trail must stay
 *   verifiable.
 * - `webhooks.purgeDeliveries`: a direct retention delete of delivery
 *   bookkeeping, no Operation. Retention does not pause with a freeze.
 *
 * Not listed, because they are instance runs and never reach the workspace
 * loop this set guards: `auth.purgeSignInAttempts`,
 * `auth.purgeAgentSignInRequests` (a request has no workspace to be frozen
 * until it completes), `auth.purgeDeviceAuthorisations` (the same), and the
 * other `instance: true` runs.
 *
 * Skipped, because they write through an Operation the overlay refuses
 * (none of these names is a recovery action in `freeze.ts`): the agents,
 * `notifications.drainBatches`, `blobs.reapOrphans`,
 * `channels.sweepMessageLog`, `connections.sweepToolCalls`,
 * `cycles.sweepEnded` and `sso.recheckDomains`.
 */
const RUNS_KEPT_WHEN_NOT_ACTIVE: ReadonlySet<ScheduledRun["action"]> = new Set([
  "audit.chain",
  "webhooks.purgeDeliveries",
]);

/**
 * One recurring run: which job triggers it, and what it does to a workspace.
 *
 * `localHour` is what makes "nightly" mean a workspace's own night. The cron is
 * hourly and the run fires only for workspaces whose local hour matches, so an
 * instance spanning three continents sweeps each of them at two in the morning
 * rather than sweeping two thirds of them during the working day.
 */
export interface ScheduledRun {
  readonly job: string;
  readonly action:
    | "agents.runChampion"
    | "agents.runCoach"
    | "notifications.drainBatches"
    | "blobs.reapOrphans"
    | "channels.sweepMessageLog"
    // Plan 0.7.0 A2: the agent tool call record's retention, per workspace.
    | "connections.sweepToolCalls"
    // Plan 0.7.0 D5: the webhook delivery log's thirty days, per workspace.
    // Not a registry action: delivery bookkeeping, as the outbox purge is.
    | "webhooks.purgeDeliveries"
    // The daily re-check of verified single sign-on domains, per workspace, as
    // the system. Not a registry action: a clock is not an API caller.
    | "sso.recheckDomains"
    // Plan 0.7.0 O2: moving every ended cycle to closing, per workspace, as
    // the system. Not a registry action: a date passing is not something an
    // API caller starts (okr-core-domain.md §10 C2).
    | "cycles.sweepEnded"
    // Instance housekeeping, run once rather than per workspace: settled
    // outbox rows have no tenant to scope to (completeness review M-19).
    | "outbox.purge"
    // Sign-in counters nobody touched for 30 days (account-lockout.md D16).
    | "auth.purgeSignInAttempts"
    // Agent sign-in requests finished more than an hour ago (agent-sign-up.md
    // §3.2). They hold an encrypted address and nothing reads them after.
    | "auth.purgeAgentSignInRequests"
    // Device logins spent more than an hour ago (agent-stdio.md §7).
    | "auth.purgeDeviceAuthorisations"
    // Cache rows past their lifetime: one for each address that ever called a
    // rate-limited door, and one for each agent that said hello and never
    // signed in (agent-sign-up.md §7.2).
    | "cache.sweep"
    // Instance housekeeping too, and each does nothing with the cloud flag off:
    // giving workspaces from before the flag a tenant record, and refreshing the
    // usage figures the console and the plan screen read.
    | "tenancy.adopt"
    | "cloud.measureUsage"
    // Reminding a closed workspace's owners seven days before it is erased
    // (docs/design/workspace-erasure.md §12). Nothing with the flag off or
    // with retention at seven days or fewer.
    | "cloud.remindErasure"
    // Ending every trial past its date (docs/design/tenant-lifecycle.md §11,
    // plan 0.7.0 P4). Nothing with the cloud flag off.
    | "cloud.sweepTrials"
    // Ending every support session past its expiry (docs/design/
    // support-access.md §5). Access is refused at expiry without it; this
    // stamps the row and suspends the operator's member (plan 0.7.0, B2).
    | "support.sweepExpired"
    // Deleting the accounts whose fourteen days have passed, and the
    // day-before mails (docs/design/account-deletion.md §7, plan 0.8.0 Y7).
    // Not a registry action: a person's own account is no workspace's, and
    // `pnpm account:delete-due` is the operator half.
    | "account.runDeletions"
    // Storing the alignment scores no structural write has stored yet, such
    // as an upgraded instance's earlier cycles (alignment-engine.md §10,
    // plan 0.7.0 D2). `alignment.score` computes them on read meanwhile.
    | "alignment.fillScores"
    // Not a registry action: chaining the audit trail is maintenance, and
    // exposing it over REST, the command line and the agent catalogue would
    // be four surfaces for something only a scheduler and an operator call
    // (P7-T02a). `pnpm audit:chain` is the operator half.
    | "audit.chain";
  readonly cadence?: "hourly" | "daily" | "weekly" | "cycle";
  readonly localHour?: number;
  /**
   * The recurrence, for a run that is not one of the agent cadences.
   *
   * `registerAgentSchedules` owns the crons in `AGENT_SCHEDULES` and this
   * host owns the rest. Declaring it here rather than adding it to that list
   * keeps `packages/agents` about agents: the batch drain is plumbing, not a
   * cadence AI-NATIVE-PLAN §6.2 gives the Champion (P6-G01b).
   */
  readonly cron?: string;
  /**
   * Run once for the instance rather than once per workspace (completeness
   * review M-19). The outbox purge has no tenant to scope to.
   */
  readonly instance?: boolean;
}

/**
 * The job name the notification batch drain is registered under (P6-G01b).
 *
 * Not exported. The agent job names come from `packages/agents` because
 * `registerAgentSchedules` and this host both need them; this one has exactly
 * one reader, three lines below, and exporting it would be a name for the
 * dead-code gate to complain about rather than one anybody imports.
 */
const NOTIFICATION_DRAIN_JOB = "notifications.drain";

/**
 * Every five minutes.
 *
 * The batch window is a member's own setting, defaulting to thirty minutes, so
 * the poll has to be shorter than the shortest window anybody is likely to
 * choose without being a poll for its own sake. Five means a ten-minute window
 * closes and is delivered inside fifteen, and a member who sets one minute
 * waits up to five. The alternative, a job per batch scheduled at its own
 * `send_at`, buys those four minutes for a queue row per burst.
 */
const NOTIFICATION_DRAIN_CRON = "*/5 * * * *";

/**
 * The job name the orphan-upload reap is registered under (P6-G01c).
 *
 * Not exported, for the same reason the drain's name is not: it has one
 * reader, a few lines below.
 */
const ORPHAN_REAP_JOB = "blobs.reapOrphans";

/**
 * Once a day, at twenty past three in the morning UTC.
 *
 * The window this sweeps is a day wide by default, so running it more often
 * would find nothing new; running it less often lets a bucket hold a week of
 * abandoned bytes. The odd minute is so it does not start in the same second
 * as every other daily job in every other product on the host.
 */
const ORPHAN_REAP_CRON = "20 3 * * *";

/** The audit chainer (P7-T02a). */
/**
 * The channel message log retention sweep (P7-T08c).
 *
 * Not exported, like the two job names above it: one reader, a few lines
 * down.
 */
const MESSAGE_LOG_SWEEP_JOB = "channels.sweepMessageLog";
/**
 * Once a day, at forty past three in the morning UTC.
 *
 * **Twenty minutes after the orphan reap rather than with it.** Both hold a
 * transaction per workspace and both run over every workspace in turn, so
 * starting them together would double the load on the one minute of the day
 * an instance does its housekeeping for no benefit: neither is urgent and a
 * retention window is measured in days.
 *
 * A day is also the right frequency for what this does. The window has a
 * seven-day floor, so running more often would find the same nothing, and
 * running less often would let a workspace that turned retention on wait a
 * week to see it take effect.
 */
const MESSAGE_LOG_SWEEP_CRON = "40 3 * * *";

/**
 * The settled outbox purge (completeness review M-19). Once a day at four in
 * the morning UTC, twenty minutes after the message log sweep and for the same
 * reason: housekeeping takes turns rather than sharing a minute.
 */
const OUTBOX_PURGE_JOB = "outbox.purge";
const OUTBOX_PURGE_CRON = "0 4 * * *";

/**
 * The sign-in counters' purge (account-lockout.md D16, plan 0.7.0 P10).
 * Daily at 04:30 UTC, after the tool call sweep, for the reason housekeeping
 * takes turns. Spraying random addresses makes rows; thirty days without a
 * touch removes them.
 */
const SIGN_IN_PURGE_JOB = "auth.purgeSignInAttempts";
const SIGN_IN_PURGE_CRON = "30 4 * * *";

/**
 * The agent sign-in requests' purge (agent-sign-up.md §3.2, plan 0.12.0 S2).
 * Hourly at a quarter past, a minute no other hourly job takes. Hourly rather
 * than daily because a request lives fifteen minutes and holds an encrypted
 * address: a finished one should be gone within about two hours, not a day.
 * Instance-level: a request has no workspace until it completes, and the
 * migration's purge key, not a tenant setting, decides which rows go.
 */
const AGENT_SIGN_IN_PURGE_JOB = "auth.purgeAgentSignInRequests";
const AGENT_SIGN_IN_PURGE_CRON = "15 * * * *";

/**
 * The device logins' purge (agent-stdio.md §7, plan 0.12.0 W6). Hourly at five
 * past. Instance-level for the same reason as the purge above, and the
 * migration's key decides which rows go.
 */
const DEVICE_PURGE_JOB = "auth.purgeDeviceAuthorisations";
const DEVICE_PURGE_CRON = "5 * * * *";

/**
 * Expired cache rows (plan 0.12.0 S5). Hourly at five to, a minute no other
 * hourly job takes. Reads skip an expired row, so a missed sweep costs space
 * and nothing else. Hourly because a caller with no account can write one with
 * every `initialize`, and those should not wait for the night.
 */
const CACHE_SWEEP_JOB = "cache.sweep";
const CACHE_SWEEP_CRON = "55 * * * *";

/**
 * The agent tool call record's retention (agent-tool-calls.md D12, plan 0.7.0
 * A2). Daily at 04:20 UTC, twenty minutes after the outbox purge, for the
 * reason housekeeping takes turns. Per workspace, because the window is each
 * workspace's own setting.
 */
const TOOL_CALL_SWEEP_JOB = "connections.sweepToolCalls";
const TOOL_CALL_SWEEP_CRON = "20 4 * * *";

/**
 * The webhook delivery log's retention (outbound-webhooks.md W10, plan 0.7.0
 * D5). Daily at 04:50 UTC, after the sign-in purge, for the reason
 * housekeeping takes turns. Per workspace, under each one's tenant setting.
 */
const WEBHOOK_PURGE_JOB = "webhooks.purgeDeliveries";
const WEBHOOK_PURGE_CRON = "50 4 * * *";

/**
 * The daily look at every DNS-verified single sign-on domain
 * (docs/design/sso-domain-verification.md). Daily at 05:10 UTC, after the
 * housekeeping above, for the reason housekeeping takes turns. Three failed
 * checks in a row unverify a domain. Per workspace, because the domains are
 * each workspace's own.
 */
const SSO_DOMAIN_RECHECK_JOB = "sso.recheckDomains";
const SSO_DOMAIN_RECHECK_CRON = "10 5 * * *";

/**
 * Moving ended cycles to closing (okr-core-domain.md §10 C1, plan 0.7.0 O2).
 * Hourly, so a cycle moves within the hour after its workspace's own
 * midnight, at a minute no agent cadence uses.
 */
const CYCLE_CLOSING_SWEEP_JOB = "cycles.sweepEnded";
const CYCLE_CLOSING_SWEEP_CRON = "35 * * * *";

/** Hourly, so a flag turned on today shows in the console within the hour. */
const TENANCY_ADOPT_JOB = "tenancy.adopt";
const TENANCY_ADOPT_CRON = "10 * * * *";

/**
 * Hourly. The figures carry the instant they were measured, so a reader can see how
 * old they are, and nobody should have to run a command to have any at all.
 */
const CLOUD_USAGE_JOB = "cloud.measureUsage";
const CLOUD_USAGE_CRON = "40 * * * *";

/**
 * Hourly, so a reminder goes within the hour of its day arriving, wherever the
 * owners are, rather than at one fixed hour that is the middle of somebody's night.
 */
const ERASURE_REMINDER_JOB = "cloud.remindErasure";
const ERASURE_REMINDER_CRON = "50 * * * *";

/**
 * The trial sweep (tenant-lifecycle.md §11 T4). Hourly, so a trial ends
 * within the hour of its date wherever the customer is, at a minute no other
 * cloud job takes.
 */
const TRIAL_SWEEP_JOB = "cloud.sweepTrials";
const TRIAL_SWEEP_CRON = "25 * * * *";

/**
 * Every five minutes. A session ends at its expiry whether or not this runs,
 * because `resolveActor` refuses an expired one at use; what waits for the
 * sweep is the owner's screen saying the session is over. Five minutes is how
 * long that screen may be wrong, and the pass costs one indexed query when
 * nothing is due.
 */
const SUPPORT_SWEEP_JOB = "support.sweepExpired";
const SUPPORT_SWEEP_CRON = "*/5 * * * *";

/**
 * The alignment score fill (alignment-engine.md §10, plan 0.7.0 D2). Hourly,
 * at a minute no other hourly job takes. A missing score is never wrong on
 * screen, because the read computes it, so an hour is how long the Work Map
 * may pay for the graph on a cycle nothing has written to since the upgrade.
 * Once every scope has a row the pass is one indexed query per workspace.
 */
/**
 * Deleting your own account (account-deletion.md §3.3, plan 0.8.0 Y7). Hourly,
 * at a minute no other hourly job takes. A request runs in the hour its
 * fourteen days end, and a workspace whose erasure failed is retried the
 * next hour from the ledger. The pass is one indexed read when nothing is due.
 */
const ACCOUNT_DELETION_JOB = "account.runDeletions";
const ACCOUNT_DELETION_CRON = "45 * * * *";

const ALIGNMENT_FILL_JOB = "alignment.fillScores";
const ALIGNMENT_FILL_CRON = "35 * * * *";

const AUDIT_CHAIN_JOB = "audit.chain";
/**
 * Every minute.
 *
 * The write path records an event and leaves it unchained, so this is the
 * gap between "recorded" and "verifiable". A minute keeps the pending tail
 * short enough that `pnpm audit:verify` reads as settled on a quiet instance,
 * and the pass costs nothing when there is nothing to do.
 */
const AUDIT_CHAIN_CRON = "* * * * *";

/**
 * Every job this host subscribes a worker to.
 *
 * One entry for every name in `AGENT_SCHEDULES`, plus the runs this host
 * declares itself, and a test holds both halves: nothing is registered without
 * a worker, and nothing here waits on a cron that does not exist. A cron with
 * no worker is a job that queues forever and looks exactly like a product with
 * nothing to say, which is the failure this whole task exists to end.
 */
export const SCHEDULED_RUNS: readonly ScheduledRun[] = [
  { job: CHAMPION_HOURLY_JOB, action: "agents.runChampion", cadence: "hourly" },
  { job: CHAMPION_DAILY_JOB, action: "agents.runChampion", cadence: "daily" },
  { job: CHAMPION_WEEKLY_JOB, action: "agents.runChampion", cadence: "weekly" },
  { job: CHAMPION_CYCLE_JOB, action: "agents.runChampion", cadence: "cycle" },
  {
    job: COACH_NIGHTLY_JOB,
    action: "agents.runCoach",
    localHour: COACH_SWEEP_LOCAL_HOUR,
  },
  {
    job: NOTIFICATION_DRAIN_JOB,
    action: "notifications.drainBatches",
    cron: NOTIFICATION_DRAIN_CRON,
  },
  {
    job: AUDIT_CHAIN_JOB,
    action: "audit.chain",
    cron: AUDIT_CHAIN_CRON,
  },
  {
    job: ORPHAN_REAP_JOB,
    action: "blobs.reapOrphans",
    cron: ORPHAN_REAP_CRON,
  },
  {
    job: MESSAGE_LOG_SWEEP_JOB,
    action: "channels.sweepMessageLog",
    cron: MESSAGE_LOG_SWEEP_CRON,
  },
  {
    job: TOOL_CALL_SWEEP_JOB,
    action: "connections.sweepToolCalls",
    cron: TOOL_CALL_SWEEP_CRON,
  },
  {
    job: CYCLE_CLOSING_SWEEP_JOB,
    action: "cycles.sweepEnded",
    cron: CYCLE_CLOSING_SWEEP_CRON,
  },
  {
    job: WEBHOOK_PURGE_JOB,
    action: "webhooks.purgeDeliveries",
    cron: WEBHOOK_PURGE_CRON,
  },
  {
    job: SSO_DOMAIN_RECHECK_JOB,
    action: "sso.recheckDomains",
    cron: SSO_DOMAIN_RECHECK_CRON,
  },
  {
    job: TENANCY_ADOPT_JOB,
    action: "tenancy.adopt",
    cron: TENANCY_ADOPT_CRON,
    instance: true,
  },
  {
    job: CLOUD_USAGE_JOB,
    action: "cloud.measureUsage",
    cron: CLOUD_USAGE_CRON,
    instance: true,
  },
  {
    job: OUTBOX_PURGE_JOB,
    action: "outbox.purge",
    cron: OUTBOX_PURGE_CRON,
    instance: true,
  },
  {
    job: SIGN_IN_PURGE_JOB,
    action: "auth.purgeSignInAttempts",
    cron: SIGN_IN_PURGE_CRON,
    instance: true,
  },
  {
    job: AGENT_SIGN_IN_PURGE_JOB,
    action: "auth.purgeAgentSignInRequests",
    cron: AGENT_SIGN_IN_PURGE_CRON,
    instance: true,
  },
  {
    job: DEVICE_PURGE_JOB,
    action: "auth.purgeDeviceAuthorisations",
    cron: DEVICE_PURGE_CRON,
    instance: true,
  },
  {
    job: CACHE_SWEEP_JOB,
    action: "cache.sweep",
    cron: CACHE_SWEEP_CRON,
    instance: true,
  },
  {
    job: ERASURE_REMINDER_JOB,
    action: "cloud.remindErasure",
    cron: ERASURE_REMINDER_CRON,
    instance: true,
  },
  {
    job: TRIAL_SWEEP_JOB,
    action: "cloud.sweepTrials",
    cron: TRIAL_SWEEP_CRON,
    instance: true,
  },
  {
    job: SUPPORT_SWEEP_JOB,
    action: "support.sweepExpired",
    cron: SUPPORT_SWEEP_CRON,
    instance: true,
  },
  {
    job: ACCOUNT_DELETION_JOB,
    action: "account.runDeletions",
    cron: ACCOUNT_DELETION_CRON,
    instance: true,
  },
  {
    job: ALIGNMENT_FILL_JOB,
    action: "alignment.fillScores",
    cron: ALIGNMENT_FILL_CRON,
    instance: true,
  },
];

/**
 * The hour of the clock in a timezone, 0 to 23.
 *
 * `hourCycle: "h23"` on purpose: the default cycle renders midnight as 24 in
 * some locales, which would make a run scheduled for hour 0 never fire.
 * An unknown timezone falls back to UTC rather than throwing, because a bad
 * value in one workspace's settings must not stop every other workspace's run.
 */
export function localHourIn(timezone: string, now: Date): number {
  try {
    return Number(
      // machine use: extracting 24-hour hour number
      new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "numeric",
        hourCycle: "h23",
      }).format(now),
    );
  } catch {
    return now.getUTCHours();
  }
}

export interface SchedulerDeps {
  listWorkspaces(): Promise<readonly SchedulableWorkspace[]>;
  runOne(workspace: SchedulableWorkspace, run: ScheduledRun): Promise<void>;
  /** An instance run, which has no workspace to be given. */
  runInstance?(run: ScheduledRun): Promise<void>;
  now(): Date;
  onWorkspaceError?(
    run: ScheduledRun,
    workspace: SchedulableWorkspace,
    error: unknown,
  ): void;
  onInstanceError?(run: ScheduledRun, error: unknown): void;
}

export interface JobOutcome {
  readonly ran: number;
  readonly skipped: number;
  readonly failed: number;
}

/**
 * Runs one scheduled job across every workspace.
 *
 * Sequential rather than parallel. Each run opens a transaction that takes the
 * audit chain's per-workspace advisory lock (P1-T07), and a serving replica
 * doing this in the background has no business opening thirty of them at once.
 */
export async function runScheduledJob(
  run: ScheduledRun,
  deps: SchedulerDeps,
): Promise<JobOutcome> {
  const now = deps.now();
  const metrics = defaultMetrics();
  const startedAt = performance.now();
  let ran = 0;
  let skipped = 0;
  let failed = 0;

  const workspaces = run.instance ? [] : await deps.listWorkspaces();
  if (run.instance) {
    try {
      await deps.runInstance?.(run);
      ran++;
    } catch (error) {
      failed++;
      deps.onInstanceError?.(run, error);
    }
  }

  for (const workspace of workspaces) {
    if (
      run.localHour !== undefined &&
      localHourIn(workspace.timezone, now) !== run.localHour
    ) {
      skipped++;
      continue;
    }
    if (
      workspace.state !== undefined &&
      workspace.state !== "active" &&
      !RUNS_KEPT_WHEN_NOT_ACTIVE.has(run.action)
    ) {
      skipped++;
      continue;
    }
    try {
      await deps.runOne(workspace, run);
      ran++;
    } catch (error) {
      failed++;
      deps.onWorkspaceError?.(run, workspace, error);
    }
  }

  // **Per workspace, not per job** (P7-T06b). A job that succeeds in
  // twenty-nine workspaces and fails in the thirtieth is the shape this
  // product actually produces, and a single per-job outcome would report it
  // as either a clean run or a failed one, both of which are lies. The
  // workspace is not a label for the reason no unbounded value is: the
  // counts are what an operator needs, the identity is not.
  metrics.count(METRIC.jobRunsTotal, { job: run.job, outcome: "ok" }, ran);
  if (skipped > 0) {
    metrics.count(
      METRIC.jobRunsTotal,
      { job: run.job, outcome: "skipped" },
      skipped,
    );
  }
  if (failed > 0) {
    metrics.count(
      METRIC.jobRunsTotal,
      { job: run.job, outcome: "error" },
      failed,
    );
  }
  metrics.observe(METRIC.jobDuration, (performance.now() - startedAt) / 1000, {
    job: run.job,
  });

  return { ran, skipped, failed };
}

/**
 * Every live workspace with its timezone.
 *
 * A scheduled job has no acting member, so there is no access getter to go
 * through, and enumerating tenants is the one thing it must do before it can
 * scope anything at all. Through the system scan rather than a bare pool
 * query: under the restricted application role a bare query sees no workspace
 * (completeness review H-02).
 */
async function listWorkspaces(): Promise<readonly SchedulableWorkspace[]> {
  return listLiveWorkspaces(getPool());
}

/**
 * Runs one instance-wide job (completeness review M-19).
 *
 * Straight to the adapter rather than through `callAction`: the purge deletes
 * delivery bookkeeping, has no workspace and no acting member, and is not a
 * domain change anybody could audit.
 */
async function runInstance(run: ScheduledRun): Promise<void> {
  if (run.action === "tenancy.adopt") {
    const adopted = await adoptWorkspaces(getPool());
    if (adopted > 0) {
      log(`tenancy.adopt adopted ${adopted} workspace(s)`);
    }
    return;
  }
  if (run.action === "cloud.measureUsage") {
    if (await isCloudEnabled(getPool())) {
      await measureAllWorkspaces(getPool());
    }
    return;
  }
  if (run.action === "cloud.sweepTrials") {
    const { ended } = await sweepTrials(getPool());
    if (ended > 0) {
      log(`cloud.sweepTrials ended ${ended} trial(s)`);
    }
    // The week's warning, beside the end it warns of (§11 Q2, P4c).
    const reminded = await remindTrialsEnding(getPool());
    if (reminded > 0) {
      log(`cloud.sweepTrials reminded ${reminded} workspace(s)`);
    }
    return;
  }
  if (run.action === "cloud.remindErasure") {
    const reminded = await remindBeforeErasure(getPool());
    if (reminded > 0) {
      log(`cloud.remindErasure reminded ${reminded} workspace(s)`);
    }
    return;
  }
  if (run.action === "support.sweepExpired") {
    const { ended, failed } = await sweepExpiredSessions(getPool());
    if (ended > 0) {
      log(`support.sweepExpired ended ${ended} support session(s)`);
    }
    if (failed > 0) {
      log(
        `support.sweepExpired could not end ${failed} expired support session(s); access is refused at expiry regardless`,
      );
    }
    return;
  }
  if (run.action === "account.runDeletions") {
    const { reminded, completed, cancelled, failed } = await runDueDeletions(
      getPool(),
    );
    if (reminded + completed + cancelled + failed > 0) {
      log(
        `account.runDeletions reminded ${reminded}, deleted ${completed}, cancelled ${cancelled}, failed ${failed} (retried next hour)`,
      );
    }
    return;
  }
  if (run.action === "alignment.fillScores") {
    // Straight to the fill, as the system: it walks every workspace, has no
    // member to act as, and stores what a structural write would have.
    const { filled } = await fillAlignmentScores(getPool());
    if (filled > 0) {
      log(`alignment.fillScores stored ${filled} alignment score(s)`);
    }
    return;
  }
  if (run.action === "auth.purgeAgentSignInRequests") {
    const purged = await purgeFinishedAgentSignInRequests(getPool());
    if (purged > 0) {
      log(
        `auth.purgeAgentSignInRequests removed ${purged} agent sign-in request(s)`,
      );
    }
    return;
  }
  if (run.action === "auth.purgeDeviceAuthorisations") {
    const purged = await purgeSpentDeviceAuthorisations(getPool());
    if (purged > 0) {
      log(`auth.purgeDeviceAuthorisations removed ${purged} device login(s)`);
    }
    return;
  }
  if (run.action === "cache.sweep") {
    const swept = await getCache().sweep();
    if (swept > 0) {
      log(`cache.sweep removed ${swept} expired cache row(s)`);
    }
    return;
  }
  if (run.action === "auth.purgeSignInAttempts") {
    const purged = await purgeStaleSignInAttempts(getPool());
    if (purged > 0) {
      log(`auth.purgeSignInAttempts removed ${purged} sign-in counter(s)`);
    }
    return;
  }
  if (run.action === "outbox.purge") {
    const pool = getPool();
    const purged = await purgeSettledOutbox(
      pool,
      await outboxRetentionDays(pool),
    );
    if (purged > 0) {
      log(`outbox.purge removed ${purged} settled row(s)`);
    }
  }
}

/**
 * Runs one agent for one workspace, as the system.
 *
 * `kind: "system"` is the same principal `pnpm cadence:sweep` uses and resolves
 * to full access with no member id, because a clock is not a person. The audit
 * row still names the action and the workspace, and the agent's own run log
 * still records every rule key that fired.
 */
async function runOne(
  workspace: SchedulableWorkspace,
  run: ScheduledRun,
): Promise<void> {
  // Delivery bookkeeping past its thirty days (D5), straight to the purge.
  if (run.action === "webhooks.purgeDeliveries") {
    const purged = await purgeWebhookDeliveries(getPool(), workspace.id);
    if (purged > 0) {
      log(`webhooks.purgeDeliveries removed ${purged} delivery row(s)`);
    }
    return;
  }
  // Looking at every DNS-verified domain again, as the system (rule 7 of
  // docs/design/sso-domain-verification.md). Each change of state is its own
  // Operation inside, so it commits with its audit row.
  if (run.action === "sso.recheckDomains") {
    const rechecked = await recheckSSODomains(
      getPool(),
      workspace.id,
      getDns(),
    );
    if (rechecked.failed > 0 || rechecked.unavailable > 0) {
      log(
        `sso.recheckDomains checked ${rechecked.checked} domain(s): ${rechecked.failed} without the record, ${rechecked.unverified} unverified, ${rechecked.unavailable} lookup(s) unanswered`,
      );
    }
    return;
  }
  // A date passing, as the system, through its own Operations (O2).
  if (run.action === "cycles.sweepEnded") {
    const moved = await sweepEndedCycles(getPool(), workspace.id);
    if (moved > 0) {
      log(`cycles.sweepEnded moved ${moved} cycle(s) to closing`);
    }
    return;
  }
  const drafter = await drafterForAgent(
    workspace.id,
    run.action === "agents.runCoach" ? "coach" : "champion",
  );
  const context = {
    pool: getPool(),
    workspaceId: workspace.id,
    actor: { kind: "system" as const },
    ring: getKeyRing(),
    // The orphan reap deletes the bytes as well as the row (P6-G01c). Passed
    // to every scheduled run rather than to that one: the seam is two methods
    // and an action that does not use it does not notice it.
    storage: getStorage(),
    ...(drafter ? { drafter } : {}),
    // The links inside what the agents send (completeness review H-12).
    ...(loadEnv().BETTER_AUTH_URL
      ? { baseUrl: loadEnv().BETTER_AUTH_URL }
      : {}),
    // And the name those messages carry, read at each run so a rename
    // reaches the next nudge (completeness review M-33).
    instanceName: await getInstanceName(),
  };
  if (run.action === "notifications.drainBatches") {
    await callAction(context, "notifications.drainBatches", {});
    return;
  }
  if (run.action === "audit.chain") {
    // Straight to the chainer rather than through `callAction`: it writes no
    // domain change, has no audit row of its own to leave, and running the
    // audit trail through the Operation pipeline would make it audit itself.
    await chainWorkspace(getPool(), workspace.id);
    return;
  }
  if (run.action === "blobs.reapOrphans") {
    await callAction(context, "blobs.reapOrphans", {});
    return;
  }
  if (run.action === "agents.runCoach") {
    await callAction(context, "agents.runCoach", {});
    return;
  }
  // **Each sweep names its own action.** The message log sweep had no branch
  // here, so its daily run fell through to the line below and ran the
  // Champion instead: message log retention never ran, and the Champion ran
  // an extra time each night (found building plan 0.7.0 A2, recorded as B12).
  if (run.action === "channels.sweepMessageLog") {
    await callAction(context, "channels.sweepMessageLog", {});
    return;
  }
  if (run.action === "connections.sweepToolCalls") {
    await callAction(context, "connections.sweepToolCalls", {});
    return;
  }
  if (run.action !== "agents.runChampion") {
    // A run added to SCHEDULED_RUNS without a branch here would otherwise
    // run the Champion, as the message log sweep did. Fail loudly instead.
    throw new Error(`No branch dispatches the scheduled run ${run.job}.`);
  }
  await callAction(context, "agents.runChampion", {
    ...(run.cadence ? { cadence: run.cadence } : {}),
  });
}

/**
 * Whether the scheduler is doing its job (completeness review H-02).
 *
 * `failed` used to be a log line and nothing else: the health check stayed
 * green and the status page called the scheduler operational for two hours
 * after a boot that never started it. Both read this now.
 */
export type SchedulerState =
  "off" | "elsewhere" | "starting" | "running" | "failed";

const globals = globalThis as typeof globalThis & {
  openokrScheduler?: PgBossJobQueue;
  openokrSchedulerState?: Exclude<SchedulerState, "off" | "elsewhere">;
  /** Updated after each successful scheduler sweep (P8-T06c). */
  openokrSchedulerLastRunAt?: number;
  /** Set to `Date.now()` at boot so the status endpoint does not report
   *  degraded before the first sweep has had a chance to run. */
  openokrSchedulerBootedAt?: number;
};

/**
 * Records that the scheduler completed a sweep (P8-T06c).
 *
 * Called after `runScheduledJob` finishes, regardless of per-workspace
 * failures, because the scheduler itself ran. The status endpoint reads
 * this to decide whether the scheduler component is operational.
 */
function recordSchedulerHeartbeat(): void {
  const now = Date.now();
  globals.openokrSchedulerLastRunAt = now;
  // And in the database, so every pod's /api/status reads the same answer
  // (plan 0.8.0 H12). A failed write leaves this pod's own reading, which is
  // what the endpoint used before, so it is logged rather than thrown.
  recordSharedHeartbeat(getPool(), getKeyRing(), new Date(now)).catch(
    (error: unknown) => {
      log(
        `could not record the heartbeat: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
  );
}

/**
 * When the scheduler last completed a run, as a Unix epoch in milliseconds.
 * Null means it has never completed one since this process started.
 */
export function schedulerLastRunAt(): number | null {
  return globals.openokrSchedulerLastRunAt ?? null;
}

/**
 * When this process booted the scheduler, as a Unix epoch in milliseconds.
 * Null means the scheduler was never started (disabled or build worker).
 */
export function schedulerBootedAt(): number | null {
  return globals.openokrSchedulerBootedAt ?? null;
}

/**
 * The scheduler's state in this process. `off` and `elsewhere` are the two
 * ways it does not run here (plan 0.8.0 H10d); `/api/health` says which.
 */
export function schedulerState(): SchedulerState {
  const mode = schedulerMode();
  if (mode !== "on") {
    return mode;
  }
  return globals.openokrSchedulerState ?? "starting";
}

/**
 * Starts the scheduler once per process.
 *
 * Idempotent, and cached on `globalThis` for the same reason the pool and the
 * relay are: Next.js reloads modules in development, and a second queue per
 * reload would leave the first one polling forever.
 *
 * Failures are logged rather than fatal, matching the relay. A scheduler that
 * cannot start is a deployment that stops chasing people, and that is worse to
 * discover through a serving outage than through a log line.
 */
export function startScheduler(): PgBossJobQueue | null {
  const mode = schedulerMode();
  if (mode === "elsewhere") {
    log("runs elsewhere (OPENOKR_SCHEDULER=elsewhere)");
    return null;
  }
  if (mode === "off") {
    log("disabled by OPENOKR_SCHEDULER=off");
    return null;
  }
  if (globals.openokrScheduler) {
    return globals.openokrScheduler;
  }

  const queue = new PgBossJobQueue({
    connectionString: loadEnv().DATABASE_URL,
    // Migration 0099 creates the schema and the privilege step gives it to
    // the application role. Asking pg-boss to create it again is what a
    // restricted role is refused (completeness review H-02).
    createSchema: false,
    onError(error: unknown) {
      logError(`queue error: ${reason(error)}`);
    },
  });
  globals.openokrScheduler = queue;
  globals.openokrSchedulerBootedAt = Date.now();
  globals.openokrSchedulerState = "starting";

  void (async () => {
    try {
      await queue.start();
      for (const run of SCHEDULED_RUNS) {
        await queue.work(run.job, async () => {
          const outcome = await runScheduledJob(run, {
            listWorkspaces,
            runOne,
            runInstance,
            now: () => new Date(),
            onWorkspaceError(job, workspace, error) {
              logError(
                `${job.job} failed for workspace ${workspace.id}: ${reason(error)}`,
              );
              // An action the run called has usually reported it already;
              // this adds the job name to that report (error-reporting.md D2).
              reportError(error, {
                source: "job",
                tags: { job: job.job },
                workspaceId: workspace.id,
              });
            },
            onInstanceError(job, error) {
              logError(`${job.job} failed: ${reason(error)}`);
              reportError(error, { source: "job", tags: { job: job.job } });
            },
          });
          recordSchedulerHeartbeat();
          log(
            `${run.job} ran ${outcome.ran}, skipped ${outcome.skipped}, ` +
              `failed ${outcome.failed}`,
          );
        });
      }
      // FlowyTeam imports the relay queued (flowyteam-connect.md Q4). One
      // job at a time per process: an import is minutes of database writes.
      await queue.work(FLOWYTEAM_IMPORT_TOPIC, async (payload) => {
        const outcome = await runFlowyteamImportFromJob(
          payload as Record<string, unknown>,
          (name, next, options) =>
            // openokr:allow-side-effect: a job queuing its own next part
            // between two domains, with no transaction open. Not a write path.
            queue.enqueue(name, next, { ...options, retryLimit: 1 }),
        );
        log(`${FLOWYTEAM_IMPORT_TOPIC} ${outcome?.kind ?? "unreadable"}`);
      });
      await registerAgentSchedules(queue);
      // The runs this host declares itself, which is everything that is not an
      // agent cadence. Registered after the agents so one failure to register
      // cannot hide the other.
      for (const run of SCHEDULED_RUNS) {
        if (run.cron) {
          // openokr:allow-side-effect: declaring a recurrence, not causing one.
          // This is boot, not a write path: nothing is enqueued here and no
          // transaction is open. `registerAgentSchedules` makes the same call
          // for the same reason and records it in its own file comment.
          await queue.schedule(run.job, run.cron);
        }
      }
      // One line, naming what was registered. A host that says nothing is a
      // host nobody can tell apart from one that never started.
      //
      // **Both sources, not just the agent cadences.** This counted
      // `SCHEDULED_RUNS` and then named only `AGENT_SCHEDULES`, so the moment
      // P6-G01b added the batch drain the line read "6 recurring runs" and
      // listed five. A log line that miscounts what it just did is worse than
      // no log line, and this one is the only evidence a deployment has that
      // the scheduler is running at all.
      const crons = new Map<string, string>(AGENT_SCHEDULES);
      for (const run of SCHEDULED_RUNS) {
        if (run.cron) {
          crons.set(run.job, run.cron);
        }
      }
      globals.openokrSchedulerState = "running";
      log(
        `started, ${crons.size} recurring runs: ` +
          `${[...crons].map(([name, cron]) => `${name} (${cron})`).join(", ")}`,
      );
    } catch (error) {
      globals.openokrSchedulerState = "failed";
      logError(`could not start: ${reason(error)}`);
    }
  })();

  // Lets a job already running finish rather than orphaning it as an active
  // row that only expires on a timeout, within the drain: three seconds
  // before its bound, pg-boss hands back whatever is still running, and
  // another scheduler retries it at once (plan 0.8.0 H10a,
  // docs/design/worker-deployment.md D7). A Champion or Coach run retried this
  // way starts again from its first workspace; nudges are deduplicated per
  // subject per member per day, so the repeat sends nothing twice.
  onShutdown({
    name: "scheduler",
    phase: "drain",
    async stop(deadline) {
      await queue.stop({
        timeoutMs: Math.max(
          MIN_HAND_BACK_MS,
          deadline - Date.now() - HAND_BACK_BEFORE_MS,
        ),
      });
      const handedBack = queue.running;
      return handedBack === 0
        ? "scheduler idle"
        : `scheduled jobs handed back: ${handedBack}`;
    },
  });

  return queue;
}
