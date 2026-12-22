/**
 * The agent endpoint (AI-NATIVE-PLAN.md §8.3, P5-T09b).
 *
 * The resource the discovery documents have named since P5-T08b. Transport and
 * nothing else: every decision is in `packages/core`, every protocol detail is
 * in `packages/adapters`, and this file is the checks that have to happen before
 * either of them runs.
 *
 * **The order is not rearrangeable.** Origin, then token, then version, then the
 * rate limit, then the session, then the protocol. Validating the origin first
 * is what stops a page in a browser from being talked into opening a session
 * against a local agent's instance; resolving the token before touching the
 * protocol is what stops an unauthenticated caller from learning which tools
 * exist, one refusal at a time.
 *
 * **Two kinds of bearer, one principal.** A hosted agent holds an OAuth access
 * token from the consent screen. A local agent that cannot open a browser holds
 * an agent token its member minted on the tokens screen (completeness review
 * M-12). Both resolve to one member in one workspace with the same three scopes,
 * and a REST token is refused here exactly as an agent token is refused at the
 * REST surface.
 *
 * **The session is this product's record, not the transport's memory.** The
 * transport runs stateless, because a server built per request has no memory to
 * keep session state in, and a module map of transports stops working the moment
 * a second instance answers a request. So the identifier is generated here at
 * `initialize`, written against the grant or the agent token, and checked
 * against that same one on every later request. The token on each request is
 * resolved from scratch, so a grant revoked a second ago is refused a second
 * ago. The identifier is signed, so one this server did not issue is refused
 * before anything is looked up (docs/design/agent-sign-up.md D13, D14).
 *
 * **Before sign-in, at `?signin=email` only** (agent-sign-up.md section 7). A
 * caller with no token may initialize, ping, list, and call the three sign-in
 * tools, and nothing else; every other request is the same 401 as today. The
 * order still protects the data, which no tool on that path can reach; the
 * tool names it lists are published in `contract/mcp.json` already. Once a
 * person approves, the session is bound to the agent token that was minted,
 * and a request that carries the session and no header is resolved through
 * that token, from scratch, exactly as if the token had been presented. Plain
 * `/api/mcp` with no token answers 401 for everything, as it always has, so a
 * hosted client still starts OAuth there (D19).
 *
 * **An unauthorised answer carries the challenge.** RFC 9728 §5.1: the header
 * points at the resource metadata, so a client that arrived without a token
 * learns where to go rather than only that it was refused.
 *
 * **A limited answer is the protocol's own error.** A 429 with `Retry-After`,
 * and a JSON-RPC error in the body answering the request's own id, so a client
 * that reads either learns to wait rather than retry at once.
 */
import { createHash } from "node:crypto";
import { McpAgentServer } from "@openokr/adapters";
import { loadEnv } from "@openokr/config";
import {
  type AgentRejection,
  type AgentSignInSettings,
  type AgentTokenPrincipal,
  API_RATE_LIMIT,
  API_RATE_WINDOW_SECONDS,
  agentInstructions,
  agentRateKey,
  agentSignInEnabled,
  bearerFrom,
  callerAddress,
  challengeHeader,
  closeSessionFor,
  dispatchResource,
  dispatchSignInTool,
  dispatchStepUpTool,
  dispatchTool,
  type GrantPrincipal,
  holdsEveryScope,
  initializeVersion,
  isCloudEnabled,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_TOOLS,
  negotiateVersion,
  newSessionId,
  offeredOnThisInstance,
  offeredTools,
  offeredWithStepUp,
  originAllowed,
  parseToolsets,
  readAgentSignInSettings,
  recordScopeRefusal,
  recordSessionFor,
  resolveAgentPrincipal,
  resolveCanSendMail,
  resolveSessionPrincipal,
  resourceIdentifier,
  SIGN_IN_TOOLS,
  SUPPORTED_PROTOCOL_VERSIONS,
  scopeShortfall,
  scopesToAsk,
  sessionFor,
  sessionIdIssued,
  signInInstructions,
  stampSessionUse,
  tokenlessAllowed,
  withSessionScopes,
} from "@openokr/core";
import type { NextRequest } from "next/server";
import { agentSignInDeps } from "../../../lib/agent-sign-in-deps";
import { getAuth } from "../../../lib/auth";
import { getBilling } from "../../../lib/billing";
import { getCache } from "../../../lib/cache";
import { getInstanceName } from "../../../lib/instance-name";
import { instanceIssuer } from "../../../lib/issuer";
import { parseClientInfo } from "../../../lib/mcp-client-info";
import { getPool } from "../../../lib/pool";
import { retryAfter } from "../../../lib/retry-after";
import { getKeyRing } from "../../../lib/secrets";

export const dynamic = "force-dynamic";

/** What this build reports as the server's own version. */
const SERVER_VERSION = "1.0.0";

const SESSION_HEADER = "mcp-session-id";

const problem = (
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

/** The method a JSON-RPC body names, or an empty string. */
function methodOf(body: unknown): string {
  if (typeof body !== "object" || body === null) {
    return "";
  }
  const method = (body as Record<string, unknown>).method;
  return typeof method === "string" ? method : "";
}

/**
 * The id a JSON-RPC request carries, or null.
 *
 * Null for a batch, a notification or no body at all, which is what JSON-RPC
 * 2.0 §5 says an error answers when it cannot name the request.
 */
function requestIdOf(body: unknown): string | number | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }
  const id = (body as Record<string, unknown>).id;
  return typeof id === "string" || typeof id === "number" ? id : null;
}

/** The tool a `tools/call` names, and its arguments; null for anything else. */
function toolCallOf(
  body: unknown,
): { readonly name: string; readonly input: Record<string, unknown> } | null {
  if (methodOf(body) !== "tools/call" || Array.isArray(body)) {
    return null;
  }
  const params = (body as Record<string, unknown>).params;
  if (typeof params !== "object" || params === null) {
    return null;
  }
  const { name, arguments: args } = params as Record<string, unknown>;
  if (typeof name !== "string") {
    return null;
  }
  return {
    name,
    input:
      typeof args === "object" && args !== null && !Array.isArray(args)
        ? (args as Record<string, unknown>)
        : {},
  };
}

/**
 * What to say about a bearer that did not resolve.
 *
 * One sentence for almost everything, because telling a stranger which of their
 * guesses came close is a map. The exception is a real REST token at the wrong
 * door: whoever holds it minted it, and saying which kind to mint instead saves
 * them an afternoon.
 */
function refusalFor(reason: AgentRejection): string {
  return reason === "wrong_audience"
    ? "That token is for the REST surface, not the agent endpoint. Mint an agent token under Account, then API tokens."
    : "That token is not one this instance will accept.";
}

/**
 * JSON-RPC's code for a server error the specification leaves to the server.
 *
 * The same code the transport itself answers with when it refuses a request, so
 * a client that handles one handles both.
 */
const JSON_RPC_SERVER_ERROR = -32000;

/** The scopes a connection before sign-in lists tools for (section 7.2). */
const SIGNED_OUT_SCOPES: readonly string[] = ["read", "write"];

/** The one sentence plain `/api/mcp` adds to its 401 (section 7.1). */
const SIGN_IN_HINT =
  "An agent that can keep a session may sign a person in by email at /api/mcp?signin=email.";

const unauthorized = (
  issuer: string,
  description: string,
  error = "unauthorized",
): Response =>
  problem(
    401,
    { error, error_description: description },
    {
      "www-authenticate": challengeHeader(
        issuer,
        error === "invalid_token" ? { error } : undefined,
      ),
    },
  );

const invalidSession = (): Response =>
  problem(400, {
    error: "invalid_session",
    error_description: "That session is not one this connection holds.",
  });

const tooMany = (
  body: unknown,
  message: string,
  resetSeconds: number,
): Response => {
  const wait = retryAfter(resetSeconds);
  return problem(
    429,
    {
      jsonrpc: "2.0",
      error: {
        code: JSON_RPC_SERVER_ERROR,
        message: message.replace("{wait}", wait),
        data: { retryAfterSeconds: Number(wait) },
      },
      id: requestIdOf(body),
    },
    { "retry-after": wait },
  );
};

/** The body as JSON, or a 400. A stream reads once, so it is kept as text too. */
async function readBody(
  request: NextRequest,
): Promise<
  | { readonly ok: true; readonly body: unknown; readonly raw: string }
  | { readonly ok: false; readonly response: Response }
> {
  if (request.method !== "POST") {
    return { ok: true, body: null, raw: "" };
  }
  const raw = await request.text();
  try {
    return { ok: true, body: raw === "" ? null : JSON.parse(raw), raw };
  } catch {
    return {
      ok: false,
      response: problem(400, {
        error: "invalid_request",
        error_description: "That body could not be read as JSON.",
      }),
    };
  }
}

/**
 * An `initialize` body with the version this server settles on written in,
 * and what the client says it is. The protocol library answers with any
 * version it knows, which is a longer list than this server's.
 */
function settleInitialize(body: unknown, rawBody: string) {
  if (methodOf(body) !== "initialize") {
    return {
      initialized: null,
      clientInfo: parseClientInfo(undefined),
      rawBody,
    };
  }
  const init = body as { params?: Record<string, unknown> };
  const initialized = initializeVersion(init.params?.protocolVersion);
  return {
    initialized,
    clientInfo: parseClientInfo(init.params),
    rawBody: JSON.stringify({
      ...init,
      params: { ...(init.params ?? {}), protocolVersion: initialized },
    }),
  };
}

/** Hands the request to the server, with a body that may have been rewritten. */
function forward(
  server: McpAgentServer,
  request: NextRequest,
  rawBody: string,
): Promise<Response> {
  const forwarded = new Headers(request.headers);
  forwarded.delete("content-length");
  return server.handle(
    new Request(request.url, {
      method: request.method,
      headers: forwarded,
      ...(request.method === "POST" ? { body: rawBody } : {}),
    }),
  );
}

const withSession = (answered: Response, sessionId: string): Response => {
  const headers = new Headers(answered.headers);
  headers.set(SESSION_HEADER, sessionId);
  return new Response(answered.body, { status: answered.status, headers });
};

/** What `initialize` said about the client, kept until a sign-in binds it. */
interface SignedOutClient {
  readonly clientName: string | null;
  readonly clientVersion: string | null;
  readonly protocolVersion: string;
}

/**
 * Where a signed-out session's client details wait in the cache port. Keyed
 * by a digest, because the identifier is a bearer secret and a cache table is
 * not a place to keep one in the clear.
 */
const signedOutClientKey = (sessionId: string): string =>
  `mcp:signin:client:${createHash("sha256").update(sessionId).digest("hex")}`;

/**
 * A caller with no token at `?signin=email`, whose session (if any) nobody
 * has signed in through yet (section 7.2).
 */
async function answerSignedOut(
  request: NextRequest,
  context: {
    readonly issuer: string;
    readonly secret: string;
    readonly settings: AgentSignInSettings;
    readonly presented: string | null;
  },
): Promise<Response> {
  const { issuer, secret, settings, presented } = context;
  const version = negotiateVersion(request.headers.get("mcp-protocol-version"));
  if (!version) {
    return problem(400, {
      error: "unsupported_protocol_version",
      error_description: `This server speaks ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")}.`,
    });
  }
  const chosen = parseToolsets(
    new URL(request.url).searchParams.get("toolsets"),
  );
  if (chosen.kind === "unknown") {
    return problem(400, {
      error: "unknown_toolset",
      error_description: chosen.message,
    });
  }
  const read = await readBody(request);
  if (!read.ok) {
    return read.response;
  }
  const { body } = read;

  // Counted per caller address, because there is nobody else to count it
  // against yet. Before anything else is answered, so a refused request and an
  // ended session count too.
  const address = callerAddress(request.headers);
  const cache = getCache();
  const limit = settings.anonymousCallsPerMinute;
  const limited = await cache.rateLimit(`mcp:signin:${address}`, limit, 60);
  if (!limited.allowed) {
    return tooMany(
      body,
      `That is more than ${limit} requests a minute before sign-in. Try again in {wait} seconds.`,
      limited.resetSeconds,
    );
  }

  if (request.method === "DELETE" && presented) {
    // Nothing was recorded for a session nobody signed in through, so ending
    // it is only forgetting what initialize said.
    await cache.delete(signedOutClientKey(presented));
    return new Response(null, { status: 204 });
  }
  if (!tokenlessAllowed(body)) {
    return unauthorized(
      issuer,
      "Sign in first with account.startSignIn, or connect with an access token.",
    );
  }

  // The instance settings' tools are not on a cloud at all (plan 0.12.0 S8).
  const chosenTools = offeredOnThisInstance(
    offeredTools(MCP_TOOLS, SIGNED_OUT_SCOPES, chosen.toolsets),
    await isCloudEnabled(getPool()).catch(() => true),
  );
  // The sign-in tools first, then the tools a read and write connection will
  // have, so a client that lists once still has them after sign-in.
  const offered = [...SIGN_IN_TOOLS, ...chosenTools];
  const client = presented
    ? await cache.get<SignedOutClient>(signedOutClientKey(presented))
    : undefined;
  const server = new McpAgentServer({
    name: await getInstanceName(),
    version: SERVER_VERSION,
    instructions: signInInstructions(offered),
    tools: offered.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
    })),
    resources: [],
    prompts: [],
    dispatch: (name, input) =>
      dispatchSignInTool(
        { ...agentSignInDeps(), auth: getAuth() },
        {
          name,
          input,
          holder: presented,
          callerAddress: address,
          clientName: client?.clientName ?? null,
          session: {
            protocolVersion: client?.protocolVersion ?? version,
            ...(client?.clientVersion
              ? { clientVersion: client.clientVersion }
              : {}),
          },
        },
      ),
    readResource: async () => ({
      text: "Sign in first with account.startSignIn.",
      isError: true,
    }),
  });

  const settled = settleInitialize(body, read.raw);
  const answered = await forward(server, request, settled.rawBody);
  if (methodOf(body) !== "initialize" || answered.status >= 400) {
    return answered;
  }
  // No row until somebody signs in: the signature is what proves this
  // identifier was issued here, and the cache keeps what the client said
  // about itself for the request and the session the sign-in makes.
  const sessionId = newSessionId(secret);
  await cache.set(
    signedOutClientKey(sessionId),
    {
      clientName: settled.clientInfo.clientName,
      clientVersion: settled.clientInfo.clientVersion,
      protocolVersion: settled.initialized ?? version,
    } satisfies SignedOutClient,
    settings.sessionIdleHours * 3600,
  );
  return withSession(answered, sessionId);
}

async function answer(request: NextRequest): Promise<Response> {
  const issuer = instanceIssuer();

  // 1. Origin. A request with none is a program rather than a page, which is
  // the ordinary case for an agent; one that names somewhere else is a browser
  // that was talked into pointing here.
  if (!originAllowed(request.headers.get("origin"), issuer)) {
    return problem(403, {
      error: "forbidden",
      error_description: "That origin may not open a session here.",
    });
  }

  // 2. The token, resolved from scratch on every request.
  const raw = bearerFrom(request.headers.get("authorization"));
  const presented = request.headers.get(SESSION_HEADER);
  const signIn = new URL(request.url).searchParams.get("signin") === "email";
  const secret = loadEnv().BETTER_AUTH_SECRET;
  const pool = getPool();
  let resolved: GrantPrincipal | AgentTokenPrincipal;
  // True when the session, not a header, named the token (D13).
  let viaSession = false;
  if (!raw) {
    if (!signIn) {
      return unauthorized(
        issuer,
        `This endpoint needs an access token. ${SIGN_IN_HINT}`,
      );
    }
    // A session id the server did not issue is refused before anything is
    // looked up with it.
    if (presented && !sessionIdIssued(secret, presented)) {
      return invalidSession();
    }
    const settings = await readAgentSignInSettings(pool);
    const bound = presented
      ? await resolveSessionPrincipal(pool, {
          sessionId: presented,
          idleHours: settings.sessionIdleHours,
          now: new Date(),
        })
      : ({ kind: "unbound" } as const);
    if (bound.kind === "unbound") {
      return answerSignedOut(request, { issuer, secret, settings, presented });
    }
    if (bound.kind === "rejected") {
      return unauthorized(
        issuer,
        "That session is signed out. Call initialize again and sign in, or connect with an access token.",
        "invalid_token",
      );
    }
    resolved = bound;
    viaSession = true;
  } else {
    const fromHeader = await resolveAgentPrincipal(pool, {
      raw,
      resource: resourceIdentifier(issuer),
      now: new Date(),
    });
    if (fromHeader.kind !== "ok") {
      return unauthorized(
        issuer,
        refusalFor(fromHeader.reason),
        "invalid_token",
      );
    }
    resolved = fromHeader;
  }

  // 3. The protocol version. Refusing with the list this server speaks is what
  // lets a client fall back rather than guess.
  const version = negotiateVersion(request.headers.get("mcp-protocol-version"));
  if (!version) {
    return problem(400, {
      error: "unsupported_protocol_version",
      error_description: `This server speaks ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")}.`,
    });
  }

  // 3b. The toolsets the client's address names (docs/design/mcp-toolsets.md).
  // After the token, so a stranger learns nothing about what exists.
  const chosen = parseToolsets(
    new URL(request.url).searchParams.get("toolsets"),
  );
  if (chosen.kind === "unknown") {
    return problem(400, {
      error: "unknown_toolset",
      error_description: chosen.message,
    });
  }

  // The body is read here and handed on as a fresh request: deciding whether
  // this is an `initialize` needs to see it, and a stream reads once.
  const read = await readBody(request);
  if (!read.ok) {
    return read.response;
  }
  const { body } = read;

  // 4. The rate limit, per grant or per agent token, with the REST surface's
  // own allowance. After the body, so the refusal can answer the request's own
  // id; reading a body is cheap next to running a tool.
  const limited = await getCache().rateLimit(
    agentRateKey(resolved),
    API_RATE_LIMIT,
    API_RATE_WINDOW_SECONDS,
  );
  if (!limited.allowed) {
    return tooMany(
      body,
      `That is more than ${API_RATE_LIMIT} requests a minute on this connection. Try again in {wait} seconds.`,
      limited.resetSeconds,
    );
  }

  // 5. The session, which is ours rather than the transport's.
  if (presented) {
    // A session belonging to another grant or token, or one already closed,
    // is not a session at all. A bad request rather than a 401, because the
    // token was fine and the session was not. A session that named the token
    // itself was checked when it was resolved.
    if (!viaSession) {
      const found = await sessionFor(pool, presented);
      const holds =
        !!found &&
        found.closedAt === null &&
        (resolved.via === "grant"
          ? found.grantId === resolved.grantId
          : found.apiTokenId === resolved.tokenId);
      if (!holds) {
        return invalidSession();
      }
      // A header token's session holds what a person approved for it, as a
      // session-only request does (T5).
      if (resolved.via === "token") {
        resolved = withSessionScopes(resolved, found, new Date());
      }
    }
    if (request.method === "DELETE") {
      await closeSessionFor(pool, {
        workspaceId: resolved.workspaceId,
        sessionId: presented,
        now: new Date(),
      });
      return new Response(null, { status: 204 });
    }
    await stampSessionUse(pool, {
      workspaceId: resolved.workspaceId,
      sessionId: presented,
      now: new Date(),
    });
  }

  // T5: a session bound to an agent token may ask the person for more, while
  // the switch is on, its token does not already hold everything, and this
  // instance can send the mail the person approves from. A bare agent token
  // with no session and an OAuth grant are never offered it.
  const stepUp =
    presented !== null && resolved.via === "token" && resolved.session
      ? resolved.session
      : null;
  const canStepUp =
    stepUp !== null &&
    !holdsEveryScope(stepUp.tokenScopes) &&
    (await agentSignInEnabled(pool)) &&
    (await resolveCanSendMail(pool));

  const principal = {
    workspaceId: resolved.workspaceId,
    userId: resolved.userId,
    scopes: resolved.scopes,
    canStepUp,
    toolsets: chosen.toolsets,
    // Who the agent acts as and through which connection, so every call is
    // recorded (docs/design/agent-tool-calls.md, plan 0.7.0 A2).
    memberId: resolved.memberId,
    connection:
      resolved.via === "grant"
        ? { grantId: resolved.grantId }
        : { tokenId: resolved.tokenId },
    // Only the transport knows which instance it is serving, and a citation
    // worth quoting is one a person can open (P5-T09c).
    instanceUrl: issuer,
  };
  // The payment provider, read only when a tool runs: the billing tools and
  // the setup checklist's plan step need it (plan 0.12.0 T4). An instance
  // without one is the ordinary case, and those tools then say so.
  const withBilling = async () => {
    const billing = await getBilling().catch(() => null);
    return billing ? { ...principal, billing } : principal;
  };
  // An OAuth grant calling a tool above its scopes is a 403 with
  // `insufficient_scope` (§14), which is what makes a hosted client run
  // authorize again for the wider scope. Recorded as the dispatch records
  // its own refusal.
  const insufficientScope = (tool: string, needed: string, nested?: string) =>
    problem(
      403,
      {
        error: "insufficient_scope",
        // The nested action's name only, never what the proposal held.
        error_description: `${tool}${nested && nested !== tool ? ` runs ${nested}, which` : ""} needs the ${needed} scope. Ask the person to approve it again with that scope.`,
      },
      {
        "www-authenticate": challengeHeader(issuer, {
          error: "insufficient_scope",
          scope: scopesToAsk(resolved.scopes, needed).join(" "),
        }),
      },
    );
  const called = toolCallOf(body);
  if (resolved.via === "grant" && called) {
    const needed = scopeShortfall(principal, called.name);
    if (needed) {
      await recordScopeRefusal(
        pool,
        principal,
        called.name,
        needed,
        called.input,
      );
      return insufficientScope(called.name, needed);
    }
  }
  // An action nested inside a write, such as the destructive one a proposal
  // applies, only shows once the call runs. The ceiling refuses it before
  // anything commits and the dispatch records the refusal, so a grant gets
  // the same 403 afterwards in place of the tool result. Only for a single
  // `tools/call`: in anything else the other answers would be lost.
  const nested: {
    shortfall?: {
      readonly tool: string;
      readonly needed: string;
      readonly action: string;
    };
  } = {};

  const ring = getKeyRing();
  // A session that can step up also lists what it would need to ask for,
  // each saying so, and the sign-in tools to ask with (§14, Listing).
  // The instance settings' tools are not on a cloud at all (plan 0.12.0 S8).
  const cloud = await isCloudEnabled(getPool()).catch(() => true);
  const offered = canStepUp
    ? [
        ...SIGN_IN_TOOLS,
        ...offeredOnThisInstance(
          offeredWithStepUp(MCP_TOOLS, resolved.scopes, chosen.toolsets),
          cloud,
        ),
      ]
    : offeredOnThisInstance(
        offeredTools(MCP_TOOLS, resolved.scopes, chosen.toolsets),
        cloud,
      );
  const tokenScopes = stepUp?.tokenScopes ?? resolved.scopes;
  const clientName = stepUp?.clientName ?? null;
  const address = callerAddress(request.headers);

  const server = new McpAgentServer({
    // What an AI client lists this server as: the instance, not the software
    // (completeness review M-33).
    name: await getInstanceName(),
    version: SERVER_VERSION,
    // The first step for the agent, naming only tools it is offered (T1).
    instructions: agentInstructions(offered),
    tools: offered.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
    })),
    resources: MCP_RESOURCES.map((resource) => ({
      uriTemplate: resource.uriTemplate,
      name: resource.name,
      description: resource.description,
      mimeType: resource.mimeType,
    })),
    prompts: MCP_PROMPTS.map((prompt) => ({
      name: prompt.name,
      description: prompt.description,
      arguments: prompt.arguments,
      render: prompt.render,
    })),
    dispatch: (name, input) =>
      canStepUp && presented && SIGN_IN_TOOLS.some((tool) => tool.name === name)
        ? dispatchStepUpTool(
            { ...agentSignInDeps(), auth: getAuth() },
            {
              name,
              input,
              holder: presented,
              principal: {
                workspaceId: resolved.workspaceId,
                userId: resolved.userId,
                tokenScopes,
              },
              callerAddress: address,
              clientName,
            },
          )
        : withBilling()
            .then((caller) => dispatchTool(pool, caller, name, input, ring))
            .then((result) => {
              if (resolved.via === "grant" && called && result.scopeShortfall) {
                nested.shortfall = { tool: name, ...result.scopeShortfall };
              }
              return result;
            }),
    readResource: (uri) =>
      dispatchResource(pool, principal, uri, MCP_RESOURCES, ring),
  });

  // The version an `initialize` settles on is this server's to choose, not
  // the protocol library's, so it is written into the request before the
  // library answers it (see `initializeVersion`).
  const settled = settleInitialize(body, read.raw);
  const answered = await forward(server, request, settled.rawBody);
  if (nested.shortfall) {
    const { tool, needed, action } = nested.shortfall;
    return insufficientScope(tool, needed, action);
  }

  // An `initialize` that worked opens a session, and its identifier goes back
  // in the header a client sends on everything after it. A grant's and an
  // agent token's alike, so the client's name is recorded for both (D14). A
  // session that already named the token keeps the one it has.
  if (!viaSession && methodOf(body) === "initialize" && answered.status < 400) {
    const sessionId = newSessionId(secret);
    await recordSessionFor(pool, {
      workspaceId: resolved.workspaceId,
      ...(resolved.via === "grant"
        ? { grantId: resolved.grantId }
        : { apiTokenId: resolved.tokenId }),
      sessionId,
      protocolVersion: settled.initialized ?? version,
      clientName: settled.clientInfo.clientName,
      clientVersion: settled.clientInfo.clientVersion,
      now: new Date(),
    });
    return withSession(answered, sessionId);
  }

  return answered;
}

export const POST = answer;
export const GET = answer;
export const DELETE = answer;
