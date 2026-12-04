import { TranslationsProvider } from "@openokr/ui";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LinkedKpiChip } from "../app/goals/linked-kpi-chip.tsx";

// languages AC-18: a saved title written right to left renders with
// `dir="auto"` on the element that holds only the user's text, so the
// surrounding interface keeps the direction from <html dir>.
describe("a saved title in a list row (languages AC-18)", () => {
  const kpiId = "00000000-0000-4000-8000-000000000002";

  test("an Arabic KPI title sits in an element with dir=auto", () => {
    const html = renderToStaticMarkup(
      <TranslationsProvider locale="en">
        <LinkedKpiChip
          kpiId={kpiId}
          kpi={{ id: kpiId, title: "هامش التشغيل" }}
        />
      </TranslationsProvider>,
    );

    expect(html).toContain('<span dir="auto">هامش التشغيل</span>');
    // The link around it carries no direction of its own.
    expect(html).not.toMatch(/<a [^>]*dir=/);
  });
});
