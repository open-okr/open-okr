import { TranslationsProvider, translate } from "@openokr/ui";
import { CATALOGUES } from "@openokr/ui/catalogues";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

vi.mock("../lib/translations", () => ({
  getTranslations: async () => ({
    t: (key: string, values?: Record<string, string | number>) =>
      translate(CATALOGUES.en, key, values),
    locale: "en",
  }),
}));
vi.mock("../lib/confidence-display.ts", () => ({
  confidenceDisplay: async () => "xIn10",
}));

const { RunningCadence } = await import("../app/cycle/running-cadence.tsx");

// adaptable-practice.md §3.1 CAL-2 (plan 0.11.0 R1): `workflow.read` answers
// `calibration: null` since 0.11.0, so S-11 phase 6 shows the §7.6 rule and
// no recorded calibration.
describe("phase 6 with the calibration read retired (CAL-2)", () => {
  test("calibration null renders the rule and no calibration record", async () => {
    const element = await RunningCadence({
      team: null,
      teamHref: () => "/cycle",
      sessions: [],
      blockers: [],
      decisions: [],
      confidence: [],
      streak: 0,
      calibration: null,
    });
    const html = renderToStaticMarkup(
      <TranslationsProvider locale="en">{element}</TranslationsProvider>,
    );

    expect(html).toContain('data-testid="calibration-rule"');
    expect(html).not.toContain('data-testid="calibration-reason"');
  });
});
