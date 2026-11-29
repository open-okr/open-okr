import { describe, expect, it } from "vitest";
import { withoutTrailingSlashes } from "../src/urls.ts";

/**
 * The drivers' trailing-slash trim (CodeQL `js/polynomial-redos`, alerts 109
 * and 110). The same loop as `@openokr/formats`, which this package may not
 * import (TECHNICAL-PLAN §1: adapters depends on `config` only).
 */
describe("withoutTrailingSlashes in the drivers", () => {
  it("removes every trailing slash and keeps interior ones", () => {
    expect(withoutTrailingSlashes("https://okri.example/api/")).toBe(
      "https://okri.example/api",
    );
    expect(withoutTrailingSlashes("https://okri.example///")).toBe(
      "https://okri.example",
    );
    expect(withoutTrailingSlashes("https://okri.example")).toBe(
      "https://okri.example",
    );
    expect(withoutTrailingSlashes("")).toBe("");
  });

  it("is linear on a base URL made mostly of slashes", () => {
    const hostile = `https://okri.example${"/".repeat(50_000)}x`;
    const started = performance.now();
    expect(withoutTrailingSlashes(hostile)).toBe(hostile);
    expect(withoutTrailingSlashes("/".repeat(50_000))).toBe("");
    expect(performance.now() - started).toBeLessThan(100);
  });
});
