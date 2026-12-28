import { describe, expect, it } from "vitest";
import {
  type CycleFacts,
  decide,
  draftingWaitsForPhases,
  isEasing,
  isMidCycleAddition,
  type PolicyIntent,
  planningWindow,
  policyNeedsPhases,
  rhythmStartsOn,
  rhythmWindowClosesOn,
} from "../src/policy.ts";
import {
  defaultOkrKind,
  okrKindsInUse,
  PROFILE_KEYS,
  type ProfileKey,
  resolvePractice,
} from "../src/practice.ts";
import { canonThresholds } from "../src/thresholds.ts";
import type { PhaseResult } from "../src/workflow.ts";

/**
 * The one policy (P9-T02, METHOD.md §2.3, §2.9).
 *
 * The matrix at the bottom is robustness rule R8's unit half: every profile
 * against every intent, at a moment inside the planning window and one outside
 * it, with the phases incomplete. Each cell is asserted, so a profile that
 * starts refusing what its §12.2 row says it allows fails here by name.
 */

const thresholds = canonThresholds();

const phase = (n: number, missing: string[] = []): PhaseResult => ({
  phase: n,
  title: `Phase ${n}`,
  state: missing.length === 0 ? "pass" : "todo",
  missing,
  needs: [],
  blocked: [],
  conditions: { met: 0, total: missing.length },
});

/** Q1 2027, with phase 2 incomplete the way the demo's unscored prior cycle leaves it. */
const unready: CycleFacts = {
  mode: "quarterly",
  startsOn: "2027-01-01",
  today: "2026-12-16",
  phases: [
    phase(0),
    phase(1),
    phase(2, ["The prior cycle is not scored"]),
    phase(3),
    phase(4, ["Nothing drafted yet"]),
  ],
};

const ready: CycleFacts = {
  ...unready,
  phases: [
    phase(0),
    phase(1),
    phase(2),
    phase(3),
    phase(4, ["Nothing drafted yet"]),
  ],
};

const createObjective = (cycle: CycleFacts | null): PolicyIntent => ({
  kind: "objective.create",
  cycle,
});
const createKeyResult = (cycle: CycleFacts | null): PolicyIntent => ({
  kind: "keyResult.create",
  cycle,
});

describe("the recommended profile refuses nothing", () => {
  const practice = resolvePractice("recommended");

  it("lets anybody draft while earlier phases are incomplete", () => {
    expect(decide(createObjective(unready), practice, thresholds)).toEqual({
      outcome: "allow",
      rules: [],
      reasons: [],
    });
    expect(decide(createKeyResult(unready), practice, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("lets anybody add an objective in week 9, long after the window", () => {
    const late = { ...unready, today: "2027-03-01" };
    expect(decide(createObjective(late), practice, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("never needs the phases, so a caller can skip reading them", () => {
    expect(policyNeedsPhases(createObjective(unready), practice)).toBe(false);
    const { phases: _phases, ...withoutPhases } = unready;
    expect(
      decide(createObjective(withoutPhases), practice, thresholds).outcome,
    ).toBe("allow");
  });
});

describe("binding phases", () => {
  const practice = resolvePractice("recommended", {
    "phases.enforcement": "binding",
  });

  it("refuses drafting until phases 1 to 3 are complete, citing the setting and what is missing", () => {
    const decision = decide(createObjective(unready), practice, thresholds);
    expect(decision.outcome).toBe("block");
    expect(decision.rules).toEqual(["phases.enforcement"]);
    expect(decision.reasons[0]).toContain(
      "Phase 2: The prior cycle is not scored",
    );
    // Phase 4 is drafting itself, so its own gaps are never a reason to refuse it.
    expect(decision.reasons[0]).not.toContain("Phase 4");
  });

  it("allows drafting once phases 1 to 3 are complete", () => {
    expect(decide(createObjective(ready), practice, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("never waits for phase 0, which an annual OKR itself completes", () => {
    const annual: CycleFacts = {
      ...ready,
      mode: "annual",
      phases: [
        phase(0, ["No annual OKR with key results"]),
        ...(ready.phases ?? []).slice(1),
      ],
    };
    expect(decide(createObjective(annual), practice, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("refuses to answer without the phases rather than allowing by accident", () => {
    const { phases: _phases, ...withoutPhases } = unready;
    expect(policyNeedsPhases(createObjective(unready), practice)).toBe(true);
    expect(() =>
      decide(createObjective(withoutPhases), practice, thresholds),
    ).toThrow(/needs the cycle's phases/);
  });

  it("leaves an objective with its own timeframe alone", () => {
    expect(decide(createObjective(null), practice, thresholds).outcome).toBe(
      "allow",
    );
  });
});

describe("writing after the phases", () => {
  it("waits for the phases as binding does, and cites the writing setting", () => {
    const practice = resolvePractice("recommended", {
      "writing.when": "afterPhases",
    });
    expect(draftingWaitsForPhases(practice)).toBe(true);
    const decision = decide(createObjective(unready), practice, thresholds);
    expect(decision.outcome).toBe("block");
    expect(decision.rules).toEqual(["writing.when"]);
  });
});

describe("the planning window", () => {
  const practice = resolvePractice("recommended", {
    "writing.when": "planningWindow",
  });

  it("runs from planning-open to the close of the team publication window", () => {
    // 4 weeks before a quarter today (3 until P9-T19a-d-a), and 2 weeks into
    // it (§11).
    expect(planningWindow(unready, thresholds)).toEqual({
      opensOn: "2026-12-04",
      closesOn: "2027-01-14",
    });
  });

  it("allows a new objective inside it and refuses one outside it", () => {
    for (const today of ["2026-12-04", "2027-01-01", "2027-01-14"]) {
      expect(
        decide(createObjective({ ...ready, today }), practice, thresholds)
          .outcome,
        today,
      ).toBe("allow");
    }
    for (const today of ["2026-12-03", "2027-01-15", "2027-03-01"]) {
      const decision = decide(
        createObjective({ ...ready, today }),
        practice,
        thresholds,
      );
      expect(decision.outcome, today).toBe("block");
      expect(decision.rules).toEqual(["writing.when"]);
      expect(decision.reasons[0]).toContain("2026-12-04 to 2027-01-14");
    }
  });

  it("keeps changes to existing objectives open, including a new key result", () => {
    expect(
      decide(
        createKeyResult({ ...ready, today: "2027-03-01" }),
        practice,
        thresholds,
      ).outcome,
    ).toBe("allow");
  });
});

describe("every profile against every intent", () => {
  // What §12.2 says each profile does with a new objective while phases 1 to
  // 3 are incomplete, inside the window and in week 9.
  const expected: Record<
    ProfileKey,
    { draftUnready: "allow" | "block"; objectiveLate: "allow" | "block" }
  > = {
    recommended: { draftUnready: "allow", objectiveLate: "allow" },
    googleStyle: { draftUnready: "allow", objectiveLate: "allow" },
    radicalFocus: { draftUnready: "allow", objectiveLate: "allow" },
    lightweight: { draftUnready: "allow", objectiveLate: "allow" },
    governed: { draftUnready: "block", objectiveLate: "block" },
  };

  for (const profile of PROFILE_KEYS) {
    it(`${profile}`, () => {
      const practice = resolvePractice(profile);
      expect(
        decide(createObjective(unready), practice, thresholds).outcome,
        "objective while phases are incomplete",
      ).toBe(expected[profile].draftUnready);
      expect(
        decide(createKeyResult(unready), practice, thresholds).outcome,
        "key result while phases are incomplete",
      ).toBe(expected[profile].draftUnready);
      expect(
        decide(
          createObjective({ ...ready, today: "2027-03-01" }),
          practice,
          thresholds,
        ).outcome,
        "objective in week 9",
      ).toBe(expected[profile].objectiveLate);
      expect(
        decide(
          createKeyResult({ ...ready, today: "2027-03-01" }),
          practice,
          thresholds,
        ).outcome,
        "key result in week 9",
      ).toBe("allow");
    });
  }
});

describe("publishing", () => {
  const publish = (cycle: CycleFacts): PolicyIntent => ({
    kind: "set.publish",
    cycle,
  });

  it("never waits on the recommended practice, and never needs the phases", () => {
    const practice = resolvePractice("recommended");
    expect(policyNeedsPhases(publish(unready), practice)).toBe(false);
    expect(decide(publish(unready), practice, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("waits for phase 4 under binding phases, naming what drafting still misses", () => {
    const practice = resolvePractice("recommended", {
      "phases.enforcement": "binding",
    });
    expect(policyNeedsPhases(publish(unready), practice)).toBe(true);
    const decision = decide(publish(unready), practice, thresholds);
    expect(decision.outcome).toBe("block");
    expect(decision.rules).toEqual(["phases.enforcement"]);
    expect(decision.reasons[0]).toContain("Nothing drafted yet");
    const drafted: CycleFacts = {
      ...ready,
      phases: (ready.phases ?? []).map((result) =>
        result.phase === 4 ? phase(4) : result,
      ),
    };
    expect(decide(publish(drafted), practice, thresholds).outcome).toBe(
      "allow",
    );
  });
});

describe("the reviewer setting", () => {
  it("refuses an objective with no reviewer, or removing one, only where reviewers are required", () => {
    const optional = resolvePractice("recommended");
    const required = resolvePractice("recommended", { reviewer: "required" });
    const create: PolicyIntent = {
      kind: "objective.create",
      cycle: null,
      hasReviewer: false,
    };
    expect(decide(create, optional, thresholds).outcome).toBe("allow");
    const refused = decide(create, required, thresholds);
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["reviewer"]);
    expect(
      decide({ kind: "reviewer.remove" }, required, thresholds).outcome,
    ).toBe("block");
    expect(
      decide({ kind: "reviewer.remove" }, optional, thresholds).outcome,
    ).toBe("allow");
  });
});

describe("the kinds in use (P9-T11b-a, METHOD.md §2.8)", () => {
  it("allows either kind where the workspace uses both", () => {
    const both = resolvePractice("recommended");
    for (const okrKind of ["committed", "aspirational"] as const) {
      expect(
        decide({ kind: "objective.kind", okrKind }, both, thresholds).outcome,
      ).toBe("allow");
    }
  });

  it("refuses the kind a workspace has turned off, citing the setting", () => {
    const committedOnly = resolvePractice("recommended", {
      "okr.kinds": "committedOnly",
    });
    const refused = decide(
      { kind: "objective.kind", okrKind: "aspirational" },
      committedOnly,
      thresholds,
    );
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["okr.kinds"]);
    expect(refused.reasons[0]).toContain("committed OKRs only");
    expect(
      decide(
        {
          kind: "objective.create",
          cycle: null,
          okrKind: "committed",
        },
        resolvePractice("recommended", { "okr.kinds": "aspirationalOnly" }),
        thresholds,
      ).outcome,
    ).toBe("block");
  });

  it("starts a new objective aspirational unless the workspace commits only", () => {
    expect(defaultOkrKind(resolvePractice("recommended"))).toBe("aspirational");
    expect(
      defaultOkrKind(
        resolvePractice("recommended", { "okr.kinds": "committedOnly" }),
      ),
    ).toBe("committed");
    expect(okrKindsInUse(resolvePractice("recommended"))).toEqual([
      "committed",
      "aspirational",
    ]);
  });
});

describe("adding mid-cycle (P9-T13-a, METHOD.md §2.9)", () => {
  // Q1 2027 starts on 1 January; the team publication window closes two
  // weeks later, on 14 January (§11).
  const published = (today: string): CycleFacts => ({
    mode: "quarterly",
    startsOn: "2027-01-01",
    today,
    published: true,
  });

  it("is an addition only after the window closes, into a published set", () => {
    expect(isMidCycleAddition(published("2027-01-14"), thresholds)).toBe(false);
    expect(isMidCycleAddition(published("2027-01-15"), thresholds)).toBe(true);
    // A set nobody has published yet is still the plan, however late.
    expect(
      isMidCycleAddition(
        { ...published("2027-02-01"), published: false },
        thresholds,
      ),
    ).toBe(false);
  });

  it("asks why only where the workspace requires it, and only of an addition", () => {
    const required = resolvePractice("recommended", {
      "reasons.midCycleAddition": "required",
    });
    const optional = resolvePractice("recommended");
    const objective = (today: string, hasReason?: boolean): PolicyIntent => ({
      kind: "objective.create",
      cycle: published(today),
      ...(hasReason === undefined ? {} : { hasReason }),
    });
    const keyResult = (today: string): PolicyIntent => ({
      kind: "keyResult.create",
      cycle: published(today),
    });

    const refused = decide(objective("2027-02-01"), required, thresholds);
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["reasons.midCycleAddition"]);
    expect(decide(keyResult("2027-02-01"), required, thresholds).outcome).toBe(
      "block",
    );
    expect(
      decide(objective("2027-02-01", true), required, thresholds).outcome,
    ).toBe("allow");
    expect(decide(objective("2027-01-10"), required, thresholds).outcome).toBe(
      "allow",
    );
    expect(decide(objective("2027-02-01"), optional, thresholds).outcome).toBe(
      "allow",
    );
  });
});

describe("the key result kinds in use (P9-T12a, METHOD.md §2.10)", () => {
  it("allows every kind by default, and refuses one turned off, citing its setting", () => {
    const all = resolvePractice("recommended");
    expect(
      decide(
        { kind: "keyResult.kind", keyResultKind: "milestone" },
        all,
        thresholds,
      ).outcome,
    ).toBe("allow");
    const noMilestones = resolvePractice("recommended", {
      "keyResultKinds.milestone": "off",
    });
    const refused = decide(
      { kind: "keyResult.kind", keyResultKind: "milestone" },
      noMilestones,
      thresholds,
    );
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["keyResultKinds.milestone"]);
    expect(
      decide(
        { kind: "keyResult.kind", keyResultKind: "metric" },
        noMilestones,
        thresholds,
      ).outcome,
    ).toBe("allow");
  });
});

describe("changing a target (P9-T06b, METHOD v2 §2.9)", () => {
  const required = resolvePractice("recommended");
  const optional = resolvePractice("recommended", {
    "reasons.easingTarget": "optional",
  });
  const change = (
    from: number,
    to: number,
    baseline: number,
    hasReason = false,
  ): PolicyIntent => ({
    kind: "target.change",
    from,
    to,
    baseline,
    hasReason,
  });

  it("judges easing by distance from the baseline, for an increase and a reduce alike", () => {
    // Increase from 40: 100 to 80 eases, 100 to 110 is harder.
    expect(isEasing({ from: 100, to: 80, baseline: 40 })).toBe(true);
    expect(isEasing({ from: 100, to: 110, baseline: 40 })).toBe(false);
    // Reduce from 100: 50 to 70 eases, 50 to 30 is harder.
    expect(isEasing({ from: 50, to: 70, baseline: 100 })).toBe(true);
    expect(isEasing({ from: 50, to: 30, baseline: 100 })).toBe(false);
    // The same target is no change at all.
    expect(isEasing({ from: 100, to: 100, baseline: 40 })).toBe(false);
  });

  it("judges an increase and a reduce by direction, wherever the baseline sits", () => {
    // Increase from 40: a target moved past the baseline, 100 to -30, eases.
    expect(
      isEasing({ from: 100, to: -30, baseline: 40, direction: "increase" }),
    ).toBe(true);
    expect(
      isEasing({ from: 100, to: 120, baseline: 40, direction: "increase" }),
    ).toBe(false);
    // Reduce: raising the target eases it, lowering it does not.
    expect(
      isEasing({ from: 50, to: 120, baseline: 100, direction: "reduce" }),
    ).toBe(true);
    expect(
      isEasing({ from: 50, to: 40, baseline: 100, direction: "reduce" }),
    ).toBe(false);
  });

  it("eases a maintain key result by widening its band, not by narrowing it", () => {
    // Band 95 to 105: 120 widens it, 100 narrows it.
    expect(
      isEasing({ from: 105, to: 120, baseline: 95, keyResultKind: "maintain" }),
    ).toBe(true);
    expect(
      isEasing({ from: 105, to: 100, baseline: 95, keyResultKind: "maintain" }),
    ).toBe(false);
    expect(
      isEasing({ from: 105, to: 120, baseline: 95, direction: "maintain" }),
    ).toBe(true);
  });

  it("refuses easing without a reason by default, citing the setting", () => {
    const refused = decide(change(100, 80, 40), required, thresholds);
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["reasons.easingTarget"]);
    expect(refused.reasons[0]).toMatch(
      /^Easing a target needs a written reason/,
    );
    expect(
      decide(change(100, 80, 40, true), required, thresholds).outcome,
    ).toBe("allow");
  });

  it("never asks a reason for a harder target", () => {
    expect(decide(change(100, 110, 40), required, thresholds).outcome).toBe(
      "allow",
    );
    expect(decide(change(50, 30, 100), required, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("lets easing through without a reason where the workspace made it optional", () => {
    expect(decide(change(100, 80, 40), optional, thresholds).outcome).toBe(
      "allow",
    );
  });

  it("needs no phases to decide", () => {
    expect(policyNeedsPhases(change(100, 80, 40), required)).toBe(false);
  });
});

describe("the levels in use (P9-T07a-c, METHOD v2 §2.7)", () => {
  const practice = resolvePractice("recommended");
  const create = (
    level: "company" | "department" | "team" | "individual",
    levelsInUse: readonly ("company" | "department" | "team" | "individual")[],
  ): PolicyIntent => ({
    kind: "objective.create",
    cycle: null,
    level,
    levelsInUse,
  });

  it("refuses an objective at a level its cycle does not use, citing that level", () => {
    const refused = decide(
      create("individual", ["company", "department", "team"]),
      practice,
      thresholds,
    );
    expect(refused.outcome).toBe("block");
    expect(refused.rules).toEqual(["levels.individual"]);
    expect(refused.reasons[0]).toMatch(/has no place in it/);
  });

  it("allows one at a level in use, and decides nothing when the caller cannot say", () => {
    expect(
      decide(create("team", ["company", "team"]), practice, thresholds).outcome,
    ).toBe("allow");
    expect(
      decide(
        { kind: "objective.create", cycle: null, level: "individual" },
        practice,
        thresholds,
      ).outcome,
    ).toBe("allow");
  });
});

describe("drafts that wait for a person (§2.9, P9-T13-b-b)", () => {
  const owner = resolvePractice("recommended", {
    "writing.midCycleAs": "ownerDraft",
  });
  const reviewer = resolvePractice("recommended", {
    "writing.midCycleAs": "reviewerApproval",
  });

  it("lets only the owner publish, citing the setting", () => {
    const refused = decide(
      { kind: "draft.publish", actorIsOwner: false, hasReviewer: true },
      owner,
      thresholds,
    );
    expect(refused).toMatchObject({
      outcome: "block",
      rules: ["writing.midCycleAs"],
    });
    expect(
      decide(
        { kind: "draft.publish", actorIsOwner: true, hasReviewer: false },
        owner,
        thresholds,
      ).outcome,
    ).toBe("allow");
  });

  it("asks for a reviewer before publishing where the reviewer approves", () => {
    const refused = decide(
      { kind: "draft.publish", actorIsOwner: true, hasReviewer: false },
      reviewer,
      thresholds,
    );
    expect(refused.outcome).toBe("block");
    expect(refused.reasons.join(" ")).toMatch(/Name a reviewer/);
  });

  it("lets only the reviewer approve", () => {
    expect(
      decide(
        { kind: "draft.approve", actorIsReviewer: false },
        reviewer,
        thresholds,
      ),
    ).toMatchObject({ outcome: "block", rules: ["writing.midCycleAs"] });
    expect(
      decide(
        { kind: "draft.approve", actorIsReviewer: true },
        reviewer,
        thresholds,
      ).outcome,
    ).toBe("allow");
  });

  it("never needs the phases", () => {
    const binding = resolvePractice("recommended", {
      "phases.enforcement": "binding",
    });
    expect(
      policyNeedsPhases(
        { kind: "draft.approve", actorIsReviewer: true },
        binding,
      ),
    ).toBe(false);
  });
});

/** METHOD.md §7.1: the date a first check-in is counted from. */
describe("when the rhythm starts", () => {
  // A quarter from 1 July 2026, with the two-week window closing on the 14th.
  const cycle = (publishedOn: string | null) => ({
    mode: "quarterly" as const,
    startsOn: "2026-07-01",
    endsOn: "2026-09-30",
    publishedOn,
  });

  it("closes the window on its last day, never past the cycle's", () => {
    expect(rhythmWindowClosesOn(cycle(null), thresholds)).toBe("2026-07-14");
    expect(
      rhythmWindowClosesOn(
        { ...cycle(null), endsOn: "2026-07-07" },
        thresholds,
      ),
    ).toBe("2026-07-07");
  });

  it.each([
    ["no cycle", "2026-06-10", null, "2026-06-10"],
    ["unpublished, weeks early", "2026-06-10", cycle(null), "2026-07-14"],
    ["unpublished, day two", "2026-07-02", cycle(null), "2026-07-14"],
    ["published on day five", "2026-07-02", cycle("2026-07-05"), "2026-07-05"],
    ["published early", "2026-06-10", cycle("2026-06-24"), "2026-07-01"],
    ["published late", "2026-07-02", cycle("2026-08-01"), "2026-07-14"],
    ["written in week six", "2026-08-05", cycle(null), "2026-08-05"],
  ])("%s", (_case, from, of, expected) => {
    expect(rhythmStartsOn(from, of, thresholds)).toBe(expected);
  });
});
