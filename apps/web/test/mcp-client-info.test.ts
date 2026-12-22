import { describe, expect, test } from "vitest";
import { MCP_CLIENT_NAME_MAX, parseClientInfo } from "../lib/mcp-client-info";

describe("the client an initialize names", () => {
  test("clientInfo stores both values", () => {
    expect(
      parseClientInfo({
        clientInfo: { name: " Claude Code ", version: "2.1.0" },
      }),
    ).toEqual({ clientName: "Claude Code", clientVersion: "2.1.0" });
  });

  test("no clientInfo stores null for both", () => {
    expect(parseClientInfo({})).toEqual({
      clientName: null,
      clientVersion: null,
    });
    expect(parseClientInfo(undefined)).toEqual({
      clientName: null,
      clientVersion: null,
    });
  });

  test("values that are not strings store null", () => {
    expect(parseClientInfo({ clientInfo: { name: 7, version: {} } })).toEqual({
      clientName: null,
      clientVersion: null,
    });
    expect(parseClientInfo({ clientInfo: "agent" })).toEqual({
      clientName: null,
      clientVersion: null,
    });
  });

  test("a 10,000 character name is cut", () => {
    const { clientName } = parseClientInfo({
      clientInfo: { name: "a".repeat(10_000), version: "1" },
    });
    expect(clientName).toHaveLength(MCP_CLIENT_NAME_MAX);
  });

  test("control characters are removed and blank becomes null", () => {
    expect(
      parseClientInfo({ clientInfo: { name: "ab\u0000c\n", version: "  " } }),
    ).toEqual({ clientName: "abc", clientVersion: null });
  });
});
