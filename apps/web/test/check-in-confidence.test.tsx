// @vitest-environment jsdom
import { canonThresholds } from "@openokr/method";
import { TranslationsProvider } from "@openokr/ui";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * A confidence nobody gave is not saved (release 0.12.0 W7).
 *
 * The composer is rendered and its own form posted to its own action, because
 * the claim is about the two together: what an untouched field sends.
 */

const callAction = vi.fn();
vi.mock("@openokr/core", async (original) => ({
  ...(await original<typeof import("@openokr/core")>()),
  callAction: (...args: unknown[]) => callAction(...args),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("../lib/auth", () => ({ getPool: () => ({}) }));
vi.mock("../lib/workspace", () => ({
  requireWorkspace: async () => ({
    session: { user: { id: "user" } },
    workspace: { workspaceId: "workspace" },
  }),
}));
vi.mock("../lib/translations", () => ({
  getTranslations: async () => ({ t: (key: string) => key }),
}));
// The form's wrapper and the editor are not what is being asked about.
vi.mock("../app/cycle/action-form.tsx", () => ({
  ActionForm: ({ children }: { children: ReactNode }) => (
    <form>{children}</form>
  ),
}));
vi.mock("../app/check-in/narrative-field.tsx", () => ({
  NarrativeField: () => (
    <input
      type="hidden"
      name="narrative"
      value={JSON.stringify({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Moved." }] },
        ],
      })}
    />
  ),
}));

const { Composer } = await import("../app/check-in/composer.tsx");
const { publishCheckIn } = await import("../app/check-in/actions.ts");

async function composer(
  confidence: number | null,
  lastConfidence: number | null,
): Promise<FormData> {
  const element = await Composer({
    checkInId: "draft",
    goalTitle: "Objective",
    kind: "committed",
    thresholds: canonThresholds(),
    display: "xIn10",
    lastConfidence,
    nextGoalId: null,
    keyResults: [
      {
        id: "kr",
        title: "Key result",
        unit: null,
        direction: "increase",
        baselineValue: 0,
        targetValue: 100,
        currentValue: 40,
        progressPct: 40,
        confidence,
        kpiId: null,
        kind: "metric",
        doneAt: null,
      },
    ],
  });
  document.body.innerHTML = renderToStaticMarkup(
    <TranslationsProvider locale="en">{element}</TranslationsProvider>,
  );
  return new FormData(document.querySelector("form") as HTMLFormElement);
}

async function published(form: FormData) {
  await publishCheckIn({ error: null }, form);
  return callAction.mock.calls[0]?.[2] as {
    confidence: number;
    values: { confidence?: number }[];
  };
}

beforeEach(() => {
  callAction.mockReset();
});

describe("the check-in composer, published untouched", () => {
  test("a key result never rated is sent no confidence", async () => {
    const sent = await published(await composer(null, null));
    expect(sent.values[0]).not.toHaveProperty("confidence");
    expect(sent.confidence).toBe(0.5);
  });

  test("a key result at 0.8 is sent 0.8", async () => {
    const sent = await published(await composer(0.8, null));
    expect(sent.values[0]?.confidence).toBe(0.8);
  });

  test("the objective opens at what the last check-in said", async () => {
    const form = await composer(null, 0.8);
    expect(form.get("confidence")).toBe("0.8");
  });
});
