// @vitest-environment jsdom
import { canonThresholds, defaultPractice } from "@openokr/method";
import { TranslationsProvider, translate } from "@openokr/ui";
import { CATALOGUES } from "@openokr/ui/catalogues";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type CoachKeyResult,
  type CoachObjective,
  DraftCoach,
} from "../app/cycle/draft-coach.tsx";

/**
 * The Draft Coach by kind (METHOD.md §3.2, P9-T11b-c).
 *
 * KR-6 judges an aspirational set's average confidence and leaves a committed
 * one alone, because high confidence is right for a commitment; a committed
 * key result below the floor is the one thing said of it instead.
 */

let root: Root;
let container: HTMLDivElement;

const objective = (kind: CoachObjective["kind"]): CoachObjective => ({
  id: "g",
  title: "Answer every enterprise ticket inside one working day",
  hasCycle: true,
  hasTimeframe: false,
  championId: "m",
  reviewerId: null,
  objectivesInUnit: 1,
  level: "team",
  kind,
});

const keyResult = (confidence: number): CoachKeyResult => ({
  id: `k${confidence}`,
  title: "Enterprise tickets closed in a day from 60% to 95%",
  baseline: 60,
  target: 95,
  dueOn: "2027-03-31",
  ownerId: "m",
  indicatorType: "lagging",
  direction: "increase",
  confidence,
  keyResultKind: "metric",
});

async function render(
  kind: CoachObjective["kind"],
  confidences: number[],
  options: {
    readonly locale?: "en" | "fr";
    readonly title?: string;
    readonly checkTitles?: readonly { id: string; title: string }[];
  } = {},
) {
  await act(async () => {
    root.render(
      <TranslationsProvider
        locale={options.locale ?? "en"}
        catalogue={CATALOGUES[options.locale ?? "en"]}
      >
        <DraftCoach
          objective={{
            ...objective(kind),
            ...(options.title ? { title: options.title } : {}),
          }}
          keyResults={confidences.map(keyResult)}
          thresholds={canonThresholds()}
          practice={defaultPractice()}
          // No titles, so each verdict is shown by its id, which is what
          // these assertions read.
          checkTitles={options.checkTitles ?? []}
        />
      </TranslationsProvider>,
    );
  });
}

const floor = () => container.querySelector('[data-testid="committed-floor"]');
const chips = () => container.textContent ?? "";

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("the draft coach by kind", () => {
  test("calls a near-certain aspirational set out, and leaves a near-certain commitment alone", async () => {
    await render("aspirational", [0.95, 1]);
    expect(chips()).toContain("KR-6");
    await render("committed", [0.95, 1]);
    expect(chips()).not.toContain("KR-6");
    expect(floor()).toBeNull();
  });

  test("says a commitment drafted below the floor is a risk", async () => {
    await render("committed", [0.9, 0.4]);
    expect(floor()?.textContent).toBe(
      "A commitment nobody believes in is a risk. Escalate now, or make it aspirational",
    );
    await render("aspirational", [0.9, 0.4]);
    expect(floor()).toBeNull();
  });
});

describe("the draft coach in French with the AI provider off (languages AC-24)", () => {
  const fr = (key: string) => translate(CATALOGUES.fr ?? {}, key);
  const en = (key: string) => translate(CATALOGUES.en, key);

  test("shows every coach label and notice in French and calls nothing", async () => {
    // The coach is a client component with no provider port. A fetch would be
    // the only way it could reach one, so none may happen.
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      await render("committed", [0.9, 0.4], {
        locale: "fr",
        title: "Launch the new customer portal",
        checkTitles: [{ id: "OBJ-1", title: fr("method.rule.OBJ-1.title") }],
      });
      const text = chips();

      expect(text).toContain(fr("cycle.draftCoach.objectiveCheckedAsYou"));
      expect(text).toContain(fr("method.rule.OBJ-1.title"));
      expect(floor()?.textContent).toBe(
        fr("method.coach.quality.committed_floor"),
      );
      // None of the English wording is left on the card.
      expect(text).not.toContain(en("cycle.draftCoach.objectiveCheckedAsYou"));
      expect(text).not.toContain(en("method.rule.OBJ-1.title"));
      expect(floor()?.textContent).not.toBe(
        en("method.coach.quality.committed_floor"),
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
