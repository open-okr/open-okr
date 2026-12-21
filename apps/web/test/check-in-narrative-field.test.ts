import { describe, expect, it } from "vitest";
import { isBlankNarrative } from "../app/check-in/narrative-field.tsx";

const doc = (...content: unknown[]) => JSON.stringify({ type: "doc", content });
const para = (...content: unknown[]) => ({ type: "paragraph", content });

describe("isBlankNarrative", () => {
  it("is blank when nothing was typed", () => {
    expect(isBlankNarrative(null)).toBe(true);
    expect(isBlankNarrative(doc(para()))).toBe(true);
  });

  it("is blank when only spaces were typed", () => {
    expect(isBlankNarrative(doc(para({ type: "text", text: "  " })))).toBe(
      true,
    );
  });

  it("is not blank once there is text", () => {
    expect(isBlankNarrative(doc(para({ type: "text", text: "Shipped" })))).toBe(
      false,
    );
  });

  it("leaves a malformed document to the server", () => {
    expect(isBlankNarrative("{")).toBe(false);
  });
});
