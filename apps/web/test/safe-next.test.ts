import { describe, expect, test } from "vitest";
import { safeNextPath } from "../lib/safe-next";

describe("safeNextPath accepts a path on this instance", () => {
  test.each([
    "/",
    "/oauth/authorize?client_id=abc&state=x",
    "/account/device?code=ABCD-1234",
    "/goals/123#top",
    "/goals?q=caf%C3%A9",
    "/a/../b",
  ])("%s", (value) => {
    expect(safeNextPath(value)).toBe(value);
  });
});

describe("safeNextPath refuses, never repairs", () => {
  test.each([
    ["a protocol-relative URL", "//evil.example"],
    ["a slash and backslash", "/\\evil.example"],
    ["a backslash inside the path", "/a\\b"],
    ["an absolute URL", "https://evil.example"],
    ["a scheme without slashes", "javascript:alert(1)"],
    ["no leading slash", "evil.example"],
    ["a relative path", "goals"],
    ["empty", ""],
    ["an encoded protocol-relative URL", "/%2Fevil.example"],
    ["an encoded slash and backslash", "/%5Cevil.example"],
    ["a fully encoded protocol-relative URL", "%2F%2Fevil.example"],
    ["a double-encoded protocol-relative URL", "/%252Fevil.example"],
    ["an encoded absolute URL", "https%3A%2F%2Fevil.example"],
    ["an encoded newline", "/a%0d%0aSet-Cookie:x"],
    ["an encoded null", "/a%00b"],
    ["a path that climbs to two slashes", "/..//evil.example"],
    ["a dot that leaves two slashes", "/.//evil.example"],
    ["a deeper climb", "/a/..//evil.example"],
    ["an encoded climb", "/%2e%2e//evil.example"],
    ["a raw character no header can carry", "/caf\u00e9"],
    ["a raw newline", "/a\nb"],
    ["a raw tab", "/a\tb"],
    ["a malformed escape", "/a%zz"],
    ["too long", `/${"a".repeat(3000)}`],
  ])("%s", (_label, value) => {
    expect(safeNextPath(value)).toBeNull();
  });

  test("a value that is not a string", () => {
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(["/a"])).toBeNull();
  });
});
