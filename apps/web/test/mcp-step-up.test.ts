import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Scope step-up at the agent endpoint (docs/design/agent-sign-up.md §14 and
 * §17 T5, plan 0.12.0 T5).
 *
 * | Connection | Above its scopes |
 * |---|---|
 * | A session bound to an agent token | Lists what it would need to ask for, and the sign-in tools to ask with |
 * | An OAuth grant | 403 with `error="insufficient_scope"`, `scope` and `resource_metadata` |
 * | An agent token with no session | Unchanged |
 *
 * Mocked at the database edge, as the sign-in route test is. The service
 * itself is proved in `packages/core/test/agent-step-up.test.ts`.
 */

const ISSUER = "https://okr.example";
const SECRET = "a-test-secret-of-some-length";

const rateLimit = vi.fn();
const cacheGet = vi.fn();
const cacheSet = vi.fn();
const cacheDelete = vi.fn();
const pool = { fake: "pool" };

const resolveAgentPrincipal = vi.fn();
const agentSignInEnabled = vi.fn();
const recordScopeRefusal = vi.fn();
const dispatchStepUpTool = vi.fn();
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
  agentSignInEnabled,
  recordScopeRefusal,
  dispatchStepUpTool,
  dispatchSignInTool,
  recordSessionFor,
  sessionFor,
  stampSessionUse,
}));

const core = await import("@openokr/core");
const mcp = await import("../app/api/mcp/route");

const SETTINGS = { anonymousCallsPerMinute: 30, sessionIdleHours: 24 };
const ALLOWED = { allowed: true, remaining: 29, resetSeconds: 60 };

const SIGNED_IN = {
  kind: "ok",
  via: "token",
  tokenId: "token-1",
  workspaceId: "ws-1",
  memberId: "member-1",
  userId: "user-1",
  scopes: ["read", "write"],
  session: {
    tokenScopes: ["read", "write"],
    stepUpUntil: null,
    clientName: "a desktop agent",
  },
} as const;

const GRANT = {
  kind: "ok",
  via: "grant",
  grantId: "grant-1",
  workspaceId: "ws-1",
  memberId: "member-1",
  userId: "user-1",
  scopes: ["read", "write"],
} as const;

const rpc = (
  body: unknown,
  {
    path = "/api/mcp?signin=email&toolsets=core,work",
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

const list = { jsonrpc: "2.0", id: 2, method: "tools/list" };
const call = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 7,
  method: "tools/call",
  params: { name, arguments: args },
});

const tools = () =>
  new Map(
    (lastConfig?.tools ?? []).map((tool) => [
      tool.name,
      (tool as { description?: string }).description ?? "",
    ]),
  );

beforeEach(() => {
  for (const mock of [
    rateLimit,
    cacheGet,
    cacheSet,
    cacheDelete,
    resolveAgentPrincipal,
    resolveSessionPrincipal,
    readAgentSignInSettings,
    agentSignInEnabled,
    recordScopeRefusal,
    dispatchStepUpTool,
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
  agentSignInEnabled.mockResolvedValue(true);
  resolveSessionPrincipal.mockResolvedValue(SIGNED_IN);
  handle.mockImplementation(
    async () =>
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
});

describe("a session bound to an agent token", () => {
  it("lists the sign-in tools and the destructive tools of its toolsets, each saying it needs approval", async () => {
    const response = await mcp.POST(
      rpc(list, { headers: { "mcp-session-id": core.newSessionId(SECRET) } }),
    );
    expect(response.status).toBe(200);
    const offered = tools();
    expect(offered.has("account.startSignIn")).toBe(true);
    expect(offered.get("goals.delete")).toMatch(
      /^Needs your approval first\. /,
    );
    expect(offered.get("goals.create")).not.toMatch(/^Needs your approval/);
  });

  it("runs account.startSignIn as a step-up for this session, with the token's own scopes", async () => {
    const sessionId = core.newSessionId(SECRET);
    await mcp.POST(
      rpc(
        call("account.startSignIn", {
          scopes: ["read", "write", "destructive"],
        }),
        {
          headers: { "mcp-session-id": sessionId },
        },
      ),
    );
    dispatchStepUpTool.mockResolvedValue({ text: "{}", isError: false });
    await lastConfig?.dispatch("account.startSignIn", {
      scopes: ["read", "write", "destructive"],
    });
    expect(dispatchStepUpTool).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        name: "account.startSignIn",
        holder: sessionId,
        principal: {
          workspaceId: "ws-1",
          userId: "user-1",
          tokenScopes: ["read", "write"],
        },
        clientName: "a desktop agent",
      }),
    );
  });

  it("is not offered step-up when agent sign-in is off", async () => {
    agentSignInEnabled.mockResolvedValue(false);
    await mcp.POST(
      rpc(list, { headers: { "mcp-session-id": core.newSessionId(SECRET) } }),
    );
    expect(tools().has("account.startSignIn")).toBe(false);
    expect(tools().has("goals.delete")).toBe(false);
  });
});

describe("an agent token with no session", () => {
  it("is unchanged: no sign-in tools and no tools above its scopes", async () => {
    resolveAgentPrincipal.mockResolvedValue({
      ...SIGNED_IN,
      session: undefined,
    });
    await mcp.POST(
      rpc(list, {
        path: "/api/mcp?toolsets=core,work",
        headers: { authorization: "Bearer okr_mcp_example" },
      }),
    );
    expect(tools().has("account.startSignIn")).toBe(false);
    expect(tools().has("goals.delete")).toBe(false);
    expect(agentSignInEnabled).not.toHaveBeenCalled();
  });
});

describe("an OAuth grant", () => {
  it("answers a tool above its scopes with 403 insufficient_scope, naming the scope and the metadata", async () => {
    resolveAgentPrincipal.mockResolvedValue(GRANT);
    const response = await mcp.POST(
      rpc(
        call("goals.delete", { id: "00000000-0000-4000-8000-000000000000" }),
        {
          path: "/api/mcp?toolsets=core,work",
          headers: { authorization: "Bearer an-access-token" },
        },
      ),
    );
    expect(response.status).toBe(403);
    const challenge = response.headers.get("www-authenticate") ?? "";
    expect(challenge).toContain('error="insufficient_scope"');
    expect(challenge).toContain('scope="read write destructive"');
    expect(challenge).toContain(
      `resource_metadata="${ISSUER}/.well-known/oauth-protected-resource`,
    );
    expect((await response.json()).error).toBe("insufficient_scope");
    expect(recordScopeRefusal).toHaveBeenCalledWith(
      pool,
      expect.objectContaining({ connection: { grantId: "grant-1" } }),
      "goals.delete",
      "destructive",
      { id: "00000000-0000-4000-8000-000000000000" },
    );
    expect(handle).not.toHaveBeenCalled();
  });

  it("lists as before: no sign-in tools and nothing above its scopes", async () => {
    resolveAgentPrincipal.mockResolvedValue(GRANT);
    await mcp.POST(
      rpc(list, {
        path: "/api/mcp?toolsets=core,work",
        headers: { authorization: "Bearer an-access-token" },
      }),
    );
    expect(tools().has("account.startSignIn")).toBe(false);
    expect(tools().has("goals.delete")).toBe(false);
  });

  it("lets a tool it holds the scope for through to the protocol", async () => {
    resolveAgentPrincipal.mockResolvedValue(GRANT);
    const response = await mcp.POST(
      rpc(call("goals.create", { title: "Win the year" }), {
        path: "/api/mcp?toolsets=core,work",
        headers: { authorization: "Bearer an-access-token" },
      }),
    );
    expect(response.status).toBe(200);
    expect(recordScopeRefusal).not.toHaveBeenCalled();
  });
});
