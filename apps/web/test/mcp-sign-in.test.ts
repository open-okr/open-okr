import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The agent endpoint before sign-in (docs/design/agent-sign-up.md section 7,
 * plan 0.12.0 S5).
 *
 * | Address | No token |
 * |---|---|
 * | `/api/mcp` | 401 and the challenge for everything, plus one sentence |
 * | `/api/mcp?signin=email` | `initialize`, `ping`, the lists, notifications and the three sign-in tools; anything else 401 |
 *
 * Mocked at the database edge: what is under test is what the route lets
 * through, what it lists, and which session it issues. The request service is
 * proved against a real database in `packages/core/test/agent-sign-in.test.ts`,
 * and the whole path through the mail in `e2e/s41-mcp-transport.spec.ts`.
 */

const ISSUER = "https://okr.example";
const SECRET = "a-test-secret-of-some-length";

const rateLimit = vi.fn();
const cacheGet = vi.fn();
const cacheSet = vi.fn();
const cacheDelete = vi.fn();
const pool = { fake: "pool" };

const resolveAgentPrincipal = vi.fn();
const resolveSessionPrincipal = vi.fn();
const readAgentSignInSettings = vi.fn();
const dispatchSignInTool = vi.fn();
const recordSessionFor = vi.fn();
const sessionFor = vi.fn();
const stampSessionUse = vi.fn();
const handle = vi.fn();

interface CapturedConfig {
  readonly instructions?: string;
  readonly tools: readonly { readonly name: string }[];
  readonly resources: readonly unknown[];
  readonly prompts: readonly unknown[];
  readonly dispatch: (
    name: string,
    input: Record<string, unknown>,
  ) => Promise<unknown>;
}
let lastConfig: CapturedConfig | null = null;

vi.mock("../lib/cache", () => ({
  getCache: () => ({
    rateLimit,
    get: cacheGet,
    set: cacheSet,
    delete: cacheDelete,
  }),
}));
vi.mock("../lib/pool", () => ({ getPool: () => pool }));
vi.mock("../lib/auth", () => ({ getPool: () => pool, getAuth: () => ({}) }));
vi.mock("../lib/issuer", () => ({ instanceIssuer: () => ISSUER }));
vi.mock("../lib/secrets", () => ({ getKeyRing: () => undefined }));
vi.mock("../lib/instance-name", () => ({
  getInstanceName: async () => "Acme OKRs",
}));

vi.mock("@openokr/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openokr/config")>()),
  loadEnv: () => ({
    BETTER_AUTH_URL: ISSUER,
    BETTER_AUTH_SECRET: SECRET,
    NODE_ENV: "test",
  }),
}));

vi.mock("@openokr/adapters", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openokr/adapters")>()),
  McpAgentServer: class {
    constructor(config: CapturedConfig) {
      lastConfig = config;
    }
    handle(request: Request) {
      return handle(request);
    }
  },
}));

vi.mock("@openokr/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openokr/core")>()),
  resolveAgentPrincipal,
  resolveSessionPrincipal,
  readAgentSignInSettings,
  dispatchSignInTool,
  recordSessionFor,
  sessionFor,
  stampSessionUse,
}));

const core = await import("@openokr/core");
const mcp = await import("../app/api/mcp/route");

const SETTINGS = { anonymousCallsPerMinute: 30, sessionIdleHours: 24 };
const ALLOWED = { allowed: true, remaining: 29, resetSeconds: 60 };

const BOUND = {
  kind: "ok",
  via: "token",
  tokenId: "token-1",
  workspaceId: "ws-1",
  memberId: "member-1",
  userId: "user-1",
  scopes: ["read", "write"],
} as const;

/** An agent's request with no token, as a runtime sends it. */
const rpc = (
  body: unknown,
  {
    path = "/api/mcp?signin=email",
    headers = {} as Record<string, string>,
  } = {},
) =>
  new Request(`${ISSUER}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    body: JSON.stringify(body),
  }) as never;

const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "a desktop agent", version: "2.1.0" },
  },
};

const call = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 7,
  method: "tools/call",
  params: { name, arguments: args },
});

beforeEach(() => {
  for (const mock of [
    rateLimit,
    cacheGet,
    cacheSet,
    cacheDelete,
    resolveAgentPrincipal,
    resolveSessionPrincipal,
    readAgentSignInSettings,
    dispatchSignInTool,
    recordSessionFor,
    sessionFor,
    stampSessionUse,
    handle,
  ]) {
    mock.mockReset();
  }
  lastConfig = null;
  rateLimit.mockResolvedValue(ALLOWED);
  readAgentSignInSettings.mockResolvedValue(SETTINGS);
  resolveSessionPrincipal.mockResolvedValue({ kind: "unbound" });
  handle.mockImplementation(
    async () =>
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
});

describe("plain /api/mcp with no token", () => {
  it("answers 401 with today's challenge and the one sentence", async () => {
    const response = await mcp.POST(rpc(initialize, { path: "/api/mcp" }));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      "resource_metadata=",
    );
    const body = await response.json();
    expect(body.error).toBe("unauthorized");
    expect(body.error_description).toContain(
      "An agent that can keep a session may sign a person in by email at /api/mcp?signin=email.",
    );
    expect(handle).not.toHaveBeenCalled();
    expect(readAgentSignInSettings).not.toHaveBeenCalled();
  });

  it("refuses tools/list too, so a hosted client still starts OAuth", async () => {
    const response = await mcp.POST(
      rpc(
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        { path: "/api/mcp" },
      ),
    );
    expect(response.status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });
});

describe("/api/mcp?signin=email with no token", () => {
  it("answers initialize with a signed session id and the sign-in steps", async () => {
    const response = await mcp.POST(rpc(initialize));
    expect(response.status).toBe(200);
    const sessionId = response.headers.get("mcp-session-id");
    expect(sessionId).toBeTruthy();
    expect(core.sessionIdIssued(SECRET, sessionId as string)).toBe(true);
    // No row until somebody signs in.
    expect(recordSessionFor).not.toHaveBeenCalled();
    // What the client said about itself waits for the request to name it.
    expect(cacheSet).toHaveBeenCalledWith(
      expect.stringMatching(/^mcp:signin:client:[0-9a-f]{64}$/),
      {
        clientName: "a desktop agent",
        clientVersion: "2.1.0",
        protocolVersion: "2025-06-18",
      },
      24 * 3600,
    );
    expect(lastConfig?.instructions).toContain("account.startSignIn");
    expect(lastConfig?.instructions).toContain(
      "Never ask for a password or a code.",
    );
  });

  it("lists the three sign-in tools first, then read and write tools only", async () => {
    const response = await mcp.POST(
      rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
    );
    expect(response.status).toBe(200);
    const names = (lastConfig?.tools ?? []).map((tool) => tool.name);
    expect(names.slice(0, 3)).toEqual([
      "account.startSignIn",
      "account.signInStatus",
      "account.cancelSignIn",
    ]);
    const destructive = core.MCP_TOOLS.filter(
      (tool) => tool.scope === "destructive",
    ).map((tool) => tool.name);
    expect(names.filter((name) => destructive.includes(name))).toEqual([]);
    expect(names).toContain("workspace.setupChecklist");
    expect(lastConfig?.resources).toEqual([]);
    expect(lastConfig?.prompts).toEqual([]);
  });

  it("names only offered tools in its instructions", async () => {
    await mcp.POST(rpc(initialize));
    const offered = new Set((lastConfig?.tools ?? []).map((tool) => tool.name));
    const named = (lastConfig?.instructions ?? "").match(
      /\b[a-z]+\.[a-zA-Z]+\b/g,
    );
    for (const name of named ?? []) {
      expect(offered.has(name), name).toBe(true);
    }
  });

  it("answers ping and a notification", async () => {
    expect(
      (await mcp.POST(rpc({ jsonrpc: "2.0", id: 4, method: "ping" }))).status,
    ).toBe(200);
    expect(
      (
        await mcp.POST(
          rpc({ jsonrpc: "2.0", method: "notifications/initialized" }),
        )
      ).status,
    ).toBe(200);
  });

  it("refuses a data tool with the challenge", async () => {
    const response = await mcp.POST(rpc(call("goals.create", { title: "x" })));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      "resource_metadata=",
    );
    expect(handle).not.toHaveBeenCalled();
  });

  it("refuses any other method, and a batch", async () => {
    for (const body of [
      { jsonrpc: "2.0", id: 5, method: "resources/read", params: {} },
      { jsonrpc: "2.0", id: 6, method: "prompts/get", params: {} },
      [{ jsonrpc: "2.0", id: 7, method: "ping" }],
    ]) {
      const response = await mcp.POST(rpc(body));
      expect(response.status, JSON.stringify(body)).toBe(401);
    }
    expect(handle).not.toHaveBeenCalled();
  });

  it("refuses a session id the server did not issue", async () => {
    const response = await mcp.POST(
      rpc(call("account.signInStatus", { requestId: "x" }), {
        headers: { "mcp-session-id": "made.up" },
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_session");
    expect(resolveSessionPrincipal).not.toHaveBeenCalled();
    expect(handle).not.toHaveBeenCalled();
  });

  it("runs a sign-in tool for the session that holds it, with the client's name", async () => {
    const sessionId = core.newSessionId(SECRET);
    cacheGet.mockResolvedValue({
      clientName: "a desktop agent",
      clientVersion: "2.1.0",
      protocolVersion: "2025-06-18",
    });
    dispatchSignInTool.mockResolvedValue({ text: "{}", isError: false });
    const response = await mcp.POST(
      rpc(call("account.startSignIn", { email: "priya@example.com" }), {
        headers: { "mcp-session-id": sessionId },
      }),
    );
    expect(response.status).toBe(200);
    await lastConfig?.dispatch("account.startSignIn", {
      email: "priya@example.com",
    });
    expect(dispatchSignInTool).toHaveBeenCalledWith(
      expect.objectContaining({ pool, baseUrl: ISSUER, authSecret: SECRET }),
      expect.objectContaining({
        name: "account.startSignIn",
        holder: sessionId,
        clientName: "a desktop agent",
        session: { protocolVersion: "2025-06-18", clientVersion: "2.1.0" },
      }),
    );
  });

  it("counts calls per caller address with the setting's allowance", async () => {
    rateLimit.mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetSeconds: 12,
    });
    const response = await mcp.POST(
      rpc({ jsonrpc: "2.0", id: 8, method: "tools/list" }),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("12");
    expect(rateLimit).toHaveBeenCalledWith(
      expect.stringMatching(/^mcp:signin:/),
      30,
      60,
    );
    expect((await response.json()).id).toBe(8);
    expect(handle).not.toHaveBeenCalled();
  });

  it("counts a refused tool and an ended session too", async () => {
    rateLimit.mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetSeconds: 12,
    });
    const refused = await mcp.POST(rpc(call("goals.create", { title: "x" })));
    expect(refused.status).toBe(429);
    const ended = await mcp.DELETE(
      new Request(`${ISSUER}/api/mcp?signin=email`, {
        method: "DELETE",
        headers: {
          "mcp-protocol-version": "2025-06-18",
          "mcp-session-id": core.newSessionId(SECRET),
        },
      }) as never,
    );
    expect(ended.status).toBe(429);
    expect(cacheDelete).not.toHaveBeenCalled();
  });
});

describe("a session signed in through a request", () => {
  it("is resolved through its token with no header, as that member", async () => {
    resolveSessionPrincipal.mockResolvedValue(BOUND);
    const sessionId = core.newSessionId(SECRET);
    const response = await mcp.POST(
      rpc(call("goals.create", { title: "Win the year" }), {
        headers: { "mcp-session-id": sessionId },
      }),
    );
    expect(response.status).toBe(200);
    expect(resolveSessionPrincipal).toHaveBeenCalledWith(pool, {
      sessionId,
      idleHours: 24,
      now: expect.any(Date),
    });
    expect(rateLimit).toHaveBeenCalledWith("mcp:token:token-1", 600, 60);
    // The signed-in catalogue, not the sign-in one.
    const names = (lastConfig?.tools ?? []).map((tool) => tool.name);
    expect(names).toContain("goals.create");
    expect(names).not.toContain("account.startSignIn");
    expect(stampSessionUse).toHaveBeenCalled();
    expect(recordSessionFor).not.toHaveBeenCalled();
  });

  it("answers 401 once its token is revoked or the session closed", async () => {
    resolveSessionPrincipal.mockResolvedValue({
      kind: "rejected",
      reason: "revoked",
    });
    const response = await mcp.POST(
      rpc(call("goals.create", { title: "Win the year" }), {
        headers: { "mcp-session-id": core.newSessionId(SECRET) },
      }),
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error).toBe("invalid_token");
    expect(response.headers.get("www-authenticate")).toContain(
      'error="invalid_token"',
    );
    expect(handle).not.toHaveBeenCalled();
  });
});

describe("what passes with no token", () => {
  it("is the list in section 7.2 and nothing else", () => {
    const allowed = (body: unknown) => core.tokenlessAllowed(body);
    expect(allowed({ method: "initialize" })).toBe(true);
    expect(allowed({ method: "ping" })).toBe(true);
    expect(allowed({ method: "tools/list" })).toBe(true);
    expect(allowed({ method: "resources/list" })).toBe(true);
    expect(allowed({ method: "prompts/list" })).toBe(true);
    expect(allowed({ method: "notifications/initialized" })).toBe(true);
    for (const name of [
      "account.startSignIn",
      "account.signInStatus",
      "account.cancelSignIn",
    ]) {
      expect(allowed({ method: "tools/call", params: { name } })).toBe(true);
    }
    expect(allowed({ method: "tools/call", params: { name: "search" } })).toBe(
      false,
    );
    expect(allowed({ method: "resources/read" })).toBe(false);
    expect(allowed([{ method: "ping" }])).toBe(false);
    expect(allowed(null)).toBe(false);
  });

  it("signs a session id so a forged or altered one is refused", () => {
    const issued = core.newSessionId(SECRET);
    expect(core.sessionIdIssued(SECRET, issued)).toBe(true);
    expect(core.sessionIdIssued("another-secret-entirely", issued)).toBe(false);
    expect(core.sessionIdIssued(SECRET, `${issued}x`)).toBe(false);
    expect(core.sessionIdIssued(SECRET, "0193f2a0-uuid-like")).toBe(false);
  });
});
