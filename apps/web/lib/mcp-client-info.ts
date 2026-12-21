/**
 * The client an MCP `initialize` names, read from `params.clientInfo`.
 *
 * Untrusted input: the client chooses both strings. Each must be a string,
 * is trimmed, and is cut to a length the admin screen can show. The columns
 * are unbounded `text`, so the cut is made here, at the boundary. A client
 * that sends neither still connects, and both come back null.
 */
export const MCP_CLIENT_NAME_MAX = 200;
export const MCP_CLIENT_VERSION_MAX = 100;

export interface McpClientInfo {
  readonly clientName: string | null;
  readonly clientVersion: string | null;
}

function cleanField(value: unknown, max: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  // Control characters have no place in a name shown on a screen or in a log.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (trimmed === "") {
    return null;
  }
  return trimmed.slice(0, max).trim();
}

export function parseClientInfo(params: unknown): McpClientInfo {
  const info =
    typeof params === "object" && params !== null
      ? (params as { clientInfo?: unknown }).clientInfo
      : undefined;
  const record =
    typeof info === "object" && info !== null
      ? (info as Record<string, unknown>)
      : {};
  return {
    clientName: cleanField(record.name, MCP_CLIENT_NAME_MAX),
    clientVersion: cleanField(record.version, MCP_CLIENT_VERSION_MAX),
  };
}
