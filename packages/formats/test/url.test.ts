import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { withoutTrailingSlashes } from "../src/url.ts";

/**
 * The one trailing-slash trim (CodeQL `js/polynomial-redos`, alerts 109 to
 * 112 and the P5-T08 ones before them).
 *
 * The behaviour is small enough that the interesting parts are the timing
 * test, a string of nothing but slashes, which is what the anchored regular
 * expression this replaces would have spent quadratic time on, and the guard
 * at the end, because the pattern has come back twice.
 */
describe("withoutTrailingSlashes", () => {
  it("leaves a URL with no trailing slash alone", () => {
    expect(withoutTrailingSlashes("https://okr.example")).toBe(
      "https://okr.example",
    );
  });

  it("removes one", () => {
    expect(withoutTrailingSlashes("https://okr.example/")).toBe(
      "https://okr.example",
    );
  });

  it("removes several", () => {
    expect(withoutTrailingSlashes("https://okr.example///")).toBe(
      "https://okr.example",
    );
  });

  it("leaves an interior slash where it is", () => {
    expect(withoutTrailingSlashes("https://okr.example/api/mcp/")).toBe(
      "https://okr.example/api/mcp",
    );
  });

  it("returns empty for a string of slashes, and returns quickly", () => {
    const slashes = "/".repeat(50_000);
    const started = performance.now();
    expect(withoutTrailingSlashes(slashes)).toBe("");
    // Linear work on 50k characters is well under a millisecond. The anchored
    // replace this stands in for is quadratic on this shape of input.
    expect(performance.now() - started).toBeLessThan(100);
  });

  it("handles the empty string", () => {
    expect(withoutTrailingSlashes("")).toBe("");
  });
});

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Folders that hold no shipped source, or are generated. */
const SKIPPED = new Set([
  "node_modules",
  ".next",
  ".turbo",
  "dist",
  "coverage",
  "test",
]);

// The entry type comes from the directory listing itself, so there is no
// separate stat before the read (CodeQL js/file-system-race).
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED.has(entry.name) ? [] : sources(path);
    }
    return entry.isFile() &&
      /\.tsx?$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("the anchored trailing-slash replace", () => {
  it("is in no source file under apps or packages", () => {
    const files = [
      ...sources(join(ROOT, "apps")),
      ...sources(join(ROOT, "packages")),
    ];
    // A walk that found nothing would agree with everything.
    expect(files.length).toBeGreaterThan(500);
    const needle = ".replace(/\\/+$/";
    const found = files
      .filter((file) => readFileSync(file, "utf8").includes(needle))
      .map((file) => relative(ROOT, file));
    expect(found).toEqual([]);
  });
});
