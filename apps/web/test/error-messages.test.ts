import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { OperationError } from "@openokr/core";
import { translate } from "@openokr/ui";
import { CATALOGUES } from "@openokr/ui/catalogues";
import { describe, expect, it } from "vitest";
import {
  ERROR_MESSAGE_KEYS,
  ERROR_MESSAGE_PATTERNS,
  translateErrorMessage,
} from "../lib/error-messages.ts";
import { operationMessage, refusalOf } from "../lib/refusal.ts";

const tIn =
  (locale: keyof typeof CATALOGUES) =>
  (key: string, values?: Parameters<typeof translate>[2]) =>
    translate(CATALOGUES[locale] ?? {}, key, values, {}, locale);

describe("operationMessage", () => {
  it("says a listed domain sentence in the reader's language", () => {
    const error = new OperationError("not_found", "No such goal.");
    expect(operationMessage(error, tIn("ar"))).toBe("لم يتم العثور على هدف.");
    expect(refusalOf(error, tIn("de"))).toBe("Kein Ziel gefunden.");
    expect(operationMessage(error, tIn("en"))).toBe("No such goal.");
  });

  it("keeps an unlisted sentence as the domain wrote it", () => {
    const error = new OperationError("conflict", "12 seats are in use.");
    expect(operationMessage(error, tIn("ar"))).toBe("12 seats are in use.");
  });

  it("keeps the sentence when no translator is at hand", () => {
    const error = new OperationError("not_found", "No such goal.");
    expect(operationMessage(error, undefined)).toBe("No such goal.");
    expect(refusalOf(error)).toBe("No such goal.");
  });

  it("translates a plain Error's sentence by exact match", () => {
    expect(
      translateErrorMessage("This goal is already closed.", tIn("de")),
    ).toBe("Dieses Ziel ist bereits abgeschlossen.");
    expect(translateErrorMessage("12 seats are in use.", tIn("de"))).toBe(
      "12 seats are in use.",
    );
    expect(translateErrorMessage("No such goal.", undefined)).toBe(
      "No such goal.",
    );
  });

  it("says an AI budget refusal in the reader's language, with its values", () => {
    const de = tIn("de");
    expect(
      translateErrorMessage(
        "This workspace has reached its AI budget (12 of 10).",
        de,
      ),
    ).toBe("Dieser Arbeitsbereich hat sein KI-Budget erreicht (12 von 10).");
    const metric = translateErrorMessage(
      "This agent's tokens budget is at 900 of 800 for the current month.",
      de,
    );
    expect(metric).toContain("Tokens");
    expect(metric).toContain("Monat");
    expect(metric).not.toContain("tokens budget");
  });

  it("keeps each budget sentence as written in English", () => {
    const sentences = [
      '"copilot" is turned off for this workspace.',
      "This workspace has reached its AI budget (3 of 2).",
      "You have reached your own AI budget (3 of 2).",
      "This agent has reached its own AI budget (3 of 2).",
      "This workspace's cost budget is at 3 of 2 for the current day.",
      "This agent's calls budget is at 3 of 2 for the current month.",
    ];
    expect(sentences).toHaveLength(ERROR_MESSAGE_PATTERNS.length);
    for (const sentence of sentences) {
      expect(translateErrorMessage(sentence, tIn("en"))).toBe(sentence);
    }
  });

  it("has an English catalogue value equal to each listed sentence", () => {
    for (const [sentence, key] of ERROR_MESSAGE_KEYS) {
      expect(tIn("en")(key)).toBe(sentence);
    }
  });
});

// The entry type comes from the directory listing itself, so there is no
// separate stat before the read (CodeQL js/file-system-race).
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "node_modules" ? [] : sources(path);
    }
    return entry.isFile() && path.endsWith(".ts") && !path.endsWith(".test.ts")
      ? [readFileSync(path, "utf8")]
      : [];
  });
}

describe("the listed sentences", () => {
  it("still occur in packages/core, so a renamed message fails here", () => {
    const core = sources(join(__dirname, "../../../packages/core/src")).join(
      "\n",
    );
    const gone = [...ERROR_MESSAGE_KEYS.keys()].filter(
      (sentence) => !core.includes(JSON.stringify(sentence)),
    );
    expect(gone).toEqual([]);
  });
});
