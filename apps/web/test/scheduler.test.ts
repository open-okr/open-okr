import { AGENT_SCHEDULES } from "@openokr/agents";
import { resetEnvCache } from "@openokr/config";
import { actionNames } from "@openokr/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { schedulerMode } from "../lib/background-work";
import {
  localHourIn,
  runScheduledJob,
  SCHEDULED_RUNS,
  type SchedulableWorkspace,
  type ScheduledRun,
  schedulerEnabled,
  schedulerState,
  startScheduler,
} from "../lib/scheduler";

/**
 * The scheduler host (P6-G01a).
 *
 * The toggle matters less than the default. A deployment that schedules nothing
 * never chases a check-in, never sends a morning summary, never ages a blocker
 * and never flips a neglected goal to outdated, and that was the state of every
 * deployment this product has ever had: `registerAgentSchedules` declared four
 * crons from P4-T05a and nothing ever constructed a queue to hold them. So
 * "unset" has to mean "on".
 */

const original = { ...process.env };

beforeEach(() => {
  resetEnvCache();
  process.env.DATABASE_URL = "postgres://openokr:secret@localhost:5432/openokr";
});

afterEach(() => {
  process.env = { ...original };
  resetEnvCache();
});

describe("the toggle", () => {
  test("an unconfigured deployment schedules", () => {
    process.env.OPENOKR_SCHEDULER = "";
    expect(schedulerEnabled()).toBe(true);
  });

  test("off means off, for the replicas that should not poll", () => {
    expect(schedulerEnabled({ OPENOKR_SCHEDULER: "off" })).toBe(false);
  });

  test("a misspelt value is a boot error, not a silent stop", () => {
    process.env.OPENOKR_SCHEDULER = "of";
    expect(() => schedulerEnabled()).toThrow(/OPENOKR_SCHEDULER/);
  });

  // docs/design/worker-deployment.md D2 and §1.3, plan 0.8.0 H10d.
  test("elsewhere is not here, and says where it is", () => {
    expect(schedulerEnabled({ OPENOKR_SCHEDULER: "elsewhere" })).toBe(false);
    expect(schedulerMode({ OPENOKR_SCHEDULER: "elsewhere" })).toBe("elsewhere");
    process.env.OPENOKR_SCHEDULER = "elsewhere";
    expect(schedulerState()).toBe("elsewhere");
    process.env.OPENOKR_SCHEDULER = "off";
    resetEnvCache();
    expect(schedulerState()).toBe("off");
  });

  test("with the scheduler elsewhere, boot starts none and says so", () => {
    process.env.OPENOKR_SCHEDULER = "elsewhere";
    const written: string[] = [];
    const write = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk: string | Uint8Array) => {
        written.push(String(chunk));
        return true;
      });
    try {
      expect(startScheduler()).toBeNull();
    } finally {
      write.mockRestore();
    }
    expect(written).toEqual([
      "scheduler: runs elsewhere (OPENOKR_SCHEDULER=elsewhere)\n",
    ]);
  });
});

describe("the run table", () => {
  test("has a worker for every agent cadence", () => {
    // The invariant this task exists for. A cron with no worker queues a job
    // that nothing ever runs, which looks identical to a product with nothing
    // to say, and that is what four months of this repository looked like.
    const jobs = SCHEDULED_RUNS.map((run) => run.job);
    for (const [name] of AGENT_SCHEDULES) {
      expect(jobs).toContain(name);
    }
  });

  test("every run has a cron, from one side or the other", () => {
    // This used to assert the two lists were equal, which was the same
    // invariant while every recurring run was an agent cadence. P6-G01b added
    // the notification batch drain, which is plumbing rather than one of
    // §6.2's cadences, so `packages/agents` does not own its cron and the host
    // declares it. What still must hold is that nothing is registered without
    // a worker and nothing waits for a cron that does not exist.
    const agentJobs = new Set(AGENT_SCHEDULES.map(([name]) => name));
    const orphans = SCHEDULED_RUNS.filter(
      (run) => !agentJobs.has(run.job) && !run.cron,
    ).map((run) => run.job);
    expect(orphans).toEqual([]);

    // And the other direction: a host-declared cron must not shadow a name the
    // agents package already schedules, or the two would register the same job
    // under different recurrences and the last writer would win silently.
    const shadows = SCHEDULED_RUNS.filter(
      (run) => agentJobs.has(run.job) && run.cron,
    ).map((run) => run.job);
    expect(shadows).toEqual([]);
  });

  /**
   * Runs the host dispatches itself, without going through the registry.
   *
   * One entry, and it is deliberately a list rather than a wildcard. Chaining
   * the audit trail is maintenance: putting it in the registry would expose it
   * over REST, the command line, the chat commands and the agent catalogue,
   * four surfaces for something only a scheduler and an operator ever call
   * (P7-T02a). Anything added here has to argue the same case.
   */
  // `outbox.purge` since completeness review M-19: it deletes delivery
  // bookkeeping for the whole instance, has no workspace or member to act
  // as, and is nothing an API caller should be able to trigger.
  // `tenancy.adopt` and `cloud.measureUsage` since docs/design/hosting-profiles.md
  // §5: each walks every workspace for the deployment rather than for one of
  // them, has no member to act as, and a tenant should not be able to start it.
  // `cloud.remindErasure` since docs/design/workspace-erasure.md §12, for the
  // same reason: it walks every closed workspace, as the system.
  // `support.sweepExpired` since plan 0.7.0 B2 (docs/design/support-access.md
  // §5): it ends every expired support session on the instance, as the
  // system, and an API caller has no business starting it.
  // `cycles.sweepEnded` since plan 0.7.0 O2 (okr-core-domain.md §10 C2): a
  // date passing moves a cycle to closing, as the system, and is nothing an
  // API caller starts.
  // `cloud.sweepTrials` since plan 0.7.0 P4 (tenant-lifecycle.md §11 T4):
  // it walks every tenant whose trial ended, as the system, like the erasure
  // reminder.
  // `auth.purgeSignInAttempts` since plan 0.7.0 P10 (docs/design/
  // account-lockout.md D16): sign-in counters belong to no workspace and no
  // member, and letting a caller empty them would be a way to lift a hold.
  // `auth.purgeAgentSignInRequests` since plan 0.12.0 S2 (agent-sign-up.md
  // §3.2): a request has no workspace until it completes, and letting a caller
  // empty the table would be a way to end somebody's sign-in.
  // `auth.purgeDeviceAuthorisations` since plan 0.12.0 W6 (agent-stdio.md §7):
  // the same, for a terminal's login.
  // `cache.sweep` since plan 0.12.0: it deletes cache rows past their
  // lifetime, which belong to no workspace and which nothing can read.
  // `alignment.fillScores` since plan 0.7.0 D2 (alignment-engine.md §10): it
  // walks every workspace storing the scores no write has stored yet, as the
  // system, and a reader already gets the same answer from `alignment.score`.
  // `webhooks.purgeDeliveries` since plan 0.7.0 D5 (outbound-webhooks.md
  // W10): it deletes delivery bookkeeping past thirty days, as the outbox
  // purge does, and a caller emptying a hook's log would be hiding what it
  // sent.
  // `sso.recheckDomains` since single sign-on domain proof
  // (sso-domain-verification.md): a clock looking the DNS records up again,
  // and an API caller starting it would only be asking for a lookup.
  // `account.runDeletions` since plan 0.8.0 Y7 (account-deletion.md §7): a
  // person's own account belongs to no workspace, and no token may start the
  // erasure of an account (Y7-Q2).
  const NOT_REGISTRY_ACTIONS = new Set([
    "audit.chain",
    "outbox.purge",
    "tenancy.adopt",
    "cloud.measureUsage",
    "cloud.remindErasure",
    "support.sweepExpired",
    "auth.purgeSignInAttempts",
    "auth.purgeAgentSignInRequests",
    "auth.purgeDeviceAuthorisations",
    "cache.sweep",
    "cloud.sweepTrials",
    "cycles.sweepEnded",
    "alignment.fillScores",
    "webhooks.purgeDeliveries",
    "sso.recheckDomains",
    "account.runDeletions",
  ]);

  test("names a real action for every run", () => {
    // Checked against the registry rather than against a list written here.
    // The list was a second copy of the type union three lines away, so it
    // could only ever fail when somebody had already updated the union, and
    // it did exactly that when the orphan reap was added at P6-G01c. What is
    // worth catching is a run naming an action that does not exist.
    const registered = new Set<string>(actionNames());
    for (const run of SCHEDULED_RUNS) {
      if (NOT_REGISTRY_ACTIONS.has(run.action)) {
        continue;
      }
      expect(registered).toContain(run.action);
    }
  });

  test("keeps the off-registry list to runs that argue for it", () => {
    // Guards the exemption. A run added to it silently would be a scheduled
    // job with no contract, no permission check and no place in the one-
    // contract surface, which is the opposite of what the registry is for.
    expect([...NOT_REGISTRY_ACTIONS]).toEqual([
      "audit.chain",
      "outbox.purge",
      "tenancy.adopt",
      "cloud.measureUsage",
      "cloud.remindErasure",
      "support.sweepExpired",
      "auth.purgeSignInAttempts",
      "auth.purgeAgentSignInRequests",
      "auth.purgeDeviceAuthorisations",
      "cache.sweep",
      "cloud.sweepTrials",
      "cycles.sweepEnded",
      "alignment.fillScores",
      "webhooks.purgeDeliveries",
      "sso.recheckDomains",
      "account.runDeletions",
    ]);
    const off = SCHEDULED_RUNS.filter((run) =>
      NOT_REGISTRY_ACTIONS.has(run.action),
    );
    // And it is scheduled, rather than declared and never run.
    expect(off.map((run) => run.job).sort()).toEqual([
      "account.runDeletions",
      "alignment.fillScores",
      "audit.chain",
      "auth.purgeAgentSignInRequests",
      "auth.purgeDeviceAuthorisations",
      "auth.purgeSignInAttempts",
      "cache.sweep",
      "cloud.measureUsage",
      "cloud.remindErasure",
      "cloud.sweepTrials",
      "cycles.sweepEnded",
      "outbox.purge",
      "sso.recheckDomains",
      "support.sweepExpired",
      "tenancy.adopt",
      "webhooks.purgeDeliveries",
    ]);
    for (const run of off) {
      expect(run.cron, run.job).toBeTruthy();
    }
  });

  // `sweepExpiredSessions` was written at P8-T04 and nothing called it, so an
  // expired support session kept an empty `ended_at` and the owner's screen
  // went on saying somebody was inside (plan 0.7.0, B2). Access was refused at
  // expiry all along; this is the tidying the design asks for.
  test("sweeps expired support sessions for the instance, every few minutes", () => {
    const sweep = SCHEDULED_RUNS.find(
      (run) => run.action === "support.sweepExpired",
    );
    expect(sweep?.instance).toBe(true);
    expect(sweep?.cron).toBe("*/5 * * * *");
  });

  // A request runs in the hour its fourteen days end, and a failed
  // workspace is retried the next hour from the ledger (account-deletion.md
  // §3.3, plan 0.8.0 Y7).
  test("runs due account deletions for the instance, every hour", () => {
    const run = SCHEDULED_RUNS.find(
      (entry) => entry.action === "account.runDeletions",
    );
    expect(run?.instance).toBe(true);
    expect(run?.cron).toBe("45 * * * *");
  });

  // Spraying random addresses makes sign-in counter rows, and nothing else
  // removes one nobody comes back to (account-lockout.md D16).
  test("moves ended cycles to closing per workspace, every hour", () => {
    const sweep = SCHEDULED_RUNS.find(
      (run) => run.action === "cycles.sweepEnded",
    );
    expect(sweep?.instance).toBeUndefined();
    expect(sweep?.cron).toBe("35 * * * *");
  });

  test("ends trials past their date for the instance, every hour", () => {
    const sweep = SCHEDULED_RUNS.find(
      (run) => run.action === "cloud.sweepTrials",
    );
    expect(sweep?.instance).toBe(true);
    expect(sweep?.cron).toBe("25 * * * *");
  });

  // An upgraded instance has cycles no write has scored yet. `alignment.score`
  // computes those on read, and this stores them (alignment-engine.md §10).
  test("fills the alignment scores no write has stored, every hour", () => {
    const fill = SCHEDULED_RUNS.find(
      (run) => run.action === "alignment.fillScores",
    );
    expect(fill?.instance).toBe(true);
    expect(fill?.cron).toBe("35 * * * *");
  });

  test("purges finished agent sign-in requests for the instance, hourly", () => {
    const purge = SCHEDULED_RUNS.find(
      (run) => run.action === "auth.purgeAgentSignInRequests",
    );
    expect(purge?.instance).toBe(true);
    expect(purge?.cron).toBe("15 * * * *");
  });

  test("purges spent device logins for the instance, hourly", () => {
    const purge = SCHEDULED_RUNS.find(
      (run) => run.action === "auth.purgeDeviceAuthorisations",
    );
    expect(purge?.instance).toBe(true);
    expect(purge?.cron).toBe("5 * * * *");
  });

  // A caller with no account can write one with every `initialize`, and reads
  // only skip an expired row (agent-sign-up.md §7.2).
  test("sweeps expired cache rows for the instance, every hour", () => {
    const sweep = SCHEDULED_RUNS.find((run) => run.action === "cache.sweep");
    expect(sweep?.instance).toBe(true);
    expect(sweep?.cron).toBe("55 * * * *");
  });

  test("purges stale sign-in counters for the instance, once a day", () => {
    const purge = SCHEDULED_RUNS.find(
      (run) => run.action === "auth.purgeSignInAttempts",
    );
    expect(purge?.instance).toBe(true);
    expect(purge?.cron).toBe("30 4 * * *");
  });

  test("gives every Champion run one of §6.2's four cadences", () => {
    const champion = SCHEDULED_RUNS.filter(
      (run) => run.action === "agents.runChampion",
    );
    expect(champion.map((run) => run.cadence).sort()).toEqual([
      "cycle",
      "daily",
      "hourly",
      "weekly",
    ]);
  });
});

describe("local hours", () => {
  const midnightUtc = new Date("2026-09-07T00:00:00Z");

  test("reads midnight as 0 rather than 24", () => {
    // The default hour cycle renders midnight as 24 in some locales, which
    // would make any run scheduled for hour 0 never fire at all.
    expect(localHourIn("UTC", midnightUtc)).toBe(0);
  });

  test("gives a workspace its own hour", () => {
    expect(localHourIn("Asia/Kuala_Lumpur", midnightUtc)).toBe(8);
    expect(localHourIn("America/New_York", midnightUtc)).toBe(20);
  });

  test("falls back to UTC for a timezone nobody recognises", () => {
    // A bad value in one workspace's settings must not stop every other
    // workspace's run, so this cannot throw.
    expect(localHourIn("Mars/Olympus_Mons", midnightUtc)).toBe(0);
  });
});

describe("running a job across every workspace", () => {
  const workspaces: SchedulableWorkspace[] = [
    { id: "w1", slug: "kl", timezone: "Asia/Kuala_Lumpur" },
    { id: "w2", slug: "berlin", timezone: "Europe/Berlin" },
    { id: "w3", slug: "utc", timezone: "UTC" },
  ];

  const hourly: ScheduledRun = {
    job: "agents.champion.hourly",
    action: "agents.runChampion",
    cadence: "hourly",
  };

  test("runs every workspace when the run has no local hour", async () => {
    const seen: string[] = [];
    const outcome = await runScheduledJob(hourly, {
      listWorkspaces: async () => workspaces,
      runOne: async (workspace) => {
        seen.push(workspace.id);
      },
      now: () => new Date("2026-09-07T09:00:00Z"),
    });
    expect(seen).toEqual(["w1", "w2", "w3"]);
    expect(outcome).toEqual({ ran: 3, skipped: 0, failed: 0 });
  });

  test("a nightly run fires only where it is that hour locally", async () => {
    // 18:00 UTC is 02:00 the next day in Kuala Lumpur and 20:00 in Berlin, so
    // one workspace sweeps and two wait for their own night. This is what makes
    // "nightly" true for an instance spanning three continents.
    const nightly: ScheduledRun = {
      job: "agents.coach.nightly",
      action: "agents.runCoach",
      localHour: 2,
    };
    const seen: string[] = [];
    const outcome = await runScheduledJob(nightly, {
      listWorkspaces: async () => workspaces,
      runOne: async (workspace) => {
        seen.push(workspace.id);
      },
      now: () => new Date("2026-09-07T18:00:00Z"),
    });
    expect(seen).toEqual(["w1"]);
    expect(outcome).toEqual({ ran: 1, skipped: 2, failed: 0 });
  });

  test("one workspace failing never stops the others", async () => {
    // `agents.runChampion` raises not_found when a workspace's Champion is
    // turned off, which is an ordinary state rather than an error. A sweep that
    // aborted on the first one would leave every workspace after it unchased,
    // and the order is the creation order, so it would always be the same ones.
    const seen: string[] = [];
    const errors: string[] = [];
    const outcome = await runScheduledJob(hourly, {
      listWorkspaces: async () => workspaces,
      runOne: async (workspace) => {
        if (workspace.id === "w1") {
          throw new Error("This workspace has no Champion.");
        }
        seen.push(workspace.id);
      },
      now: () => new Date("2026-09-07T09:00:00Z"),
      onWorkspaceError: (_run, workspace) => {
        errors.push(workspace.slug);
      },
    });
    expect(seen).toEqual(["w2", "w3"]);
    expect(errors).toEqual(["kl"]);
    expect(outcome).toEqual({ ran: 2, skipped: 0, failed: 1 });
  });

  test("an instance with no workspaces does nothing and says so", async () => {
    const outcome = await runScheduledJob(hourly, {
      listWorkspaces: async () => [],
      runOne: async () => {
        throw new Error("never called");
      },
      now: () => new Date(),
    });
    expect(outcome).toEqual({ ran: 0, skipped: 0, failed: 0 });
  });
});

describe("a workspace that is not active (plan 0.11.1 Q6)", () => {
  const mixed: SchedulableWorkspace[] = [
    { id: "w1", slug: "open", timezone: "UTC", state: "active" },
    { id: "w2", slug: "closed", timezone: "UTC", state: "frozen" },
  ];

  test("a job the freeze overlay would refuse is skipped, not failed", async () => {
    const seen: string[] = [];
    const outcome = await runScheduledJob(
      {
        job: "agents.champion.hourly",
        action: "agents.runChampion",
        cadence: "hourly",
      },
      {
        listWorkspaces: async () => mixed,
        runOne: async (workspace) => {
          seen.push(workspace.id);
        },
        now: () => new Date("2026-09-07T09:00:00Z"),
      },
    );
    expect(seen).toEqual(["w1"]);
    expect(outcome).toEqual({ ran: 1, skipped: 1, failed: 0 });
  });

  test("audit.chain still runs for both", async () => {
    const chain = SCHEDULED_RUNS.find((run) => run.action === "audit.chain");
    const seen: string[] = [];
    const outcome = await runScheduledJob(chain as ScheduledRun, {
      listWorkspaces: async () => mixed,
      runOne: async (workspace) => {
        seen.push(workspace.id);
      },
      now: () => new Date(),
    });
    expect(seen).toEqual(["w1", "w2"]);
    expect(outcome).toEqual({ ran: 2, skipped: 0, failed: 0 });
  });

  test("the retention purge of webhook deliveries still runs for both", async () => {
    const purge = SCHEDULED_RUNS.find(
      (run) => run.action === "webhooks.purgeDeliveries",
    );
    const outcome = await runScheduledJob(purge as ScheduledRun, {
      listWorkspaces: async () => mixed,
      runOne: async () => undefined,
      now: () => new Date(),
    });
    expect(outcome).toEqual({ ran: 2, skipped: 0, failed: 0 });
  });
});

describe("an instance run (completeness review M-19)", () => {
  test("runs once for the instance and never lists workspaces", async () => {
    const purge = SCHEDULED_RUNS.find((run) => run.action === "outbox.purge");
    expect(purge?.instance).toBe(true);
    let listed = 0;
    let ranInstance = 0;
    const outcome = await runScheduledJob(purge as ScheduledRun, {
      listWorkspaces: async () => {
        listed++;
        return [];
      },
      runOne: async () => {
        throw new Error("an instance run has no workspace to be given");
      },
      runInstance: async () => {
        ranInstance++;
      },
      now: () => new Date(),
    });
    expect(ranInstance).toBe(1);
    expect(listed).toBe(0);
    expect(outcome).toEqual({ ran: 1, skipped: 0, failed: 0 });
  });
});
