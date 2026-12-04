import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

/**
 * Every language list a person sees is alphabetical by the name it shows.
 * A file that draws one from `LOCALES` or `SHIPPED_LOCALES` must go through
 * `sortLocalesByLabel`. The registry order stays as it is for other code.
 */

const WEB = fileURLToPath(new URL("../", import.meta.url));
const ROOTS = ["app", "lib"];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx$/.test(entry.name) ? [path] : [];
  });
}

describe("language lists", () => {
  test("a list drawn from the registry uses sortLocalesByLabel", () => {
    const offenders = ROOTS.flatMap((root) => sources(join(WEB, root)))
      .filter((path) => {
        const text = readFileSync(path, "utf8");
        const draws =
          /\b(?:LOCALES|SHIPPED_LOCALES|SHIPPED|LANGUAGES)\b[^;]*?\.map\(/.test(
            text,
          );
        return draws && !text.includes("sortLocalesByLabel");
      })
      .map((path) => relative(WEB, path));
    expect(offenders).toEqual([]);
  });
});
