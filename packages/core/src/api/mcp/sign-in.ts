/**
 * The agent endpoint before sign-in (docs/design/agent-sign-up.md section 7,
 * plan 0.12.0 S5).
 *
 * `/api/mcp?signin=email` answers a caller with no token, but only enough to
 * sign somebody in: `initialize`, `ping`, the lists, notifications, and the
 * three tools declared here. Everything else is refused with the same 401 and
 * challenge a caller gets today. Plain `/api/mcp` is unchanged (D19).
 *
 * **The three tools are outside the registry**, like `search` and `fetch`:
 * none of them has a workspace or a member to run as, which is everything the
 * registry's dispatch is built around. They call the request service in
 * `auth/agent-sign-in.ts` and nothing else.
 *
 * **What the order protects is the data, not the tool names.** The names and
 * schemas are published in `contract/mcp.json` already, so listing them to a
 * stranger tells the stranger nothing new; no tool that reads or writes a
 * workspace can be called on this path.
 */

import { TOKEN_SCOPES } from "@openokr/db";
import { ZodError, z } from "zod";
import {
  type AgentSignInCompletionDeps,
  AgentSignInRefused,
  type AgentSignInSession,
  agentSignInStatus,
  cancelAgentSignIn,
  pollAgentSignIn,
  startAgentSignIn,
  startAgentStepUp,
} from "../../auth/agent-sign-in.ts";
import type { McpTool } from "./catalogue.ts";
import { agentInstructions } from "./instructions.ts";

/** One sign-in tool, before the catalogue turns it into a tool. */
export interface SignInToolSpec {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodObject;
  readonly annotations: McpTool["annotations"];
}

const START_INPUT = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .optional()
    .describe(
      "The person's own email address, as they gave it to you. Needed to sign in; ignored once signed in, when the mail goes to the account's own address.",
    ),
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "For somebody new: the name to show on their account. Ignored for an existing account.",
    ),
  workspaceName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "For somebody new: the name of the workspace to make for them. Ignored when they join or already have one.",
    ),
  language: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .optional()
    .describe("The language of the mail, as a code such as en or id."),
  scopes: z
    .array(z.enum(TOKEN_SCOPES))
    .min(1)
    .max(3)
    .optional()
    .describe(
      "What the connection may do once signed in. read and write when absent. Ask for destructive only when the person wants to delete things. Once signed in, name every scope the session should hold, such as read, write, destructive, to ask the person for more for a while.",
    ),
  invitationToken: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "A personal invitation's token for this same address, when the person who invited them read it out to you. The person then joins without a mail. A shared workspace link is ignored.",
    ),
  setupCode: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "Only on a new instance nobody has set up yet: the setup code the person who deployed it gave you. It makes their account the first one, without a mail. A wrong code answers SETUP_CODE_WRONG.",
    ),
});

const REQUEST_INPUT = z.object({
  requestId: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("The requestId account.startSignIn returned."),
});

export const SIGN_IN_TOOL_SPECS: readonly SignInToolSpec[] = [
  {
    name: "account.startSignIn",
    description:
      "Starts signing a person in, or up, by email, without a token. The person gets one mail with a link; you get a two-digit number to show them, which they type on the page. Answers the same for every address. Once signed in, it asks the person instead for the scopes you name, for this session only and for a while, by mail to their own address. Then poll account.signInStatus from this same session.",
    input: START_INPUT,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
  },
  {
    name: "account.signInStatus",
    description:
      "Where a sign-in or a request for more started from this session stands: pending, slow_down, signed_in, stepped_up, refused, expired or cancelled. Call it every pollSeconds. The first signed_in answer carries an agent token, once; this session is signed in from then on. stepped_up names the scopes this session now holds and until when.",
    input: REQUEST_INPUT,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
  },
  {
    name: "account.cancelSignIn",
    description:
      "Cancels a sign-in this session started and nobody has approved yet. Use it when the person says they did not ask for it.",
    input: REQUEST_INPUT,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
  },
];

const SIGN_IN_TOOL_NAMES: ReadonlySet<string> = new Set(
  SIGN_IN_TOOL_SPECS.map((spec) => spec.name),
);

/**
 * The methods a caller with no token may use at `?signin=email`, besides
 * notifications, which the protocol answers with a 202 and no body.
 */
const TOKENLESS_METHODS: ReadonlySet<string> = new Set([
  "initialize",
  "ping",
  "tools/list",
  // Empty lists, so a client that asks right after `initialize` is not sent
  // to OAuth before the agent can sign in.
  "resources/list",
  "resources/templates/list",
  "prompts/list",
]);

/**
 * Whether a JSON-RPC body may be answered with no token (section 7.2).
 *
 * A batch, a body that is not JSON-RPC, and a `tools/call` naming anything
 * but the three sign-in tools are refused, so a stranger cannot reach a tool
 * that reads or writes a workspace one way or another.
 */
export function tokenlessAllowed(body: unknown): boolean {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return false;
  }
  const record = body as Record<string, unknown>;
  const method = typeof record.method === "string" ? record.method : "";
  if (method.startsWith("notifications/")) {
    return true;
  }
  if (TOKENLESS_METHODS.has(method)) {
    return true;
  }
  if (method !== "tools/call") {
    return false;
  }
  const params = record.params;
  const name =
    typeof params === "object" && params !== null
      ? (params as Record<string, unknown>).name
      : undefined;
  return typeof name === "string" && SIGN_IN_TOOL_NAMES.has(name);
}

const SIGN_IN_STEPS: readonly {
  readonly tool: string;
  readonly line: string;
}[] = [
  {
    tool: "account.startSignIn",
    line: "Not signed in. Ask the person for their email address and call account.startSignIn. For somebody new, also ask their name and a name for their workspace. Never ask for a password or a code.",
  },
  {
    tool: "account.signInStatus",
    line: "Tell the person to open the mail from this instance and enter the number account.startSignIn returned. Then call account.signInStatus every pollSeconds seconds from this same session until it answers signed_in, refused, expired or cancelled. Once signed in, keep using this session.",
  },
  {
    tool: "account.cancelSignIn",
    line: "If the person says they did not ask for this, call account.cancelSignIn.",
  },
];

/**
 * What `initialize` tells an agent at `?signin=email` with no token: the
 * sign-in steps, then the ordinary first steps for after it. Built from the
 * tools offered, so it never names one the agent cannot call.
 */
export function signInInstructions(
  offered: readonly Pick<McpTool, "name">[],
): string {
  const names = new Set(offered.map((tool) => tool.name));
  return [
    ...SIGN_IN_STEPS.filter((step) => names.has(step.tool)).map(
      (step) => step.line,
    ),
    agentInstructions(offered),
  ].join("\n");
}

/** What a tool call answers, in the shape the agent server port takes. */
export interface SignInToolOutcome {
  readonly text: string;
  readonly isError: boolean;
}

const failure = (text: string): SignInToolOutcome => ({ text, isError: true });
const success = (value: unknown): SignInToolOutcome => ({
  text: JSON.stringify(value),
  isError: false,
});

/** The first problem a schema found, as one sentence an agent can act on. */
function invalidInput(error: ZodError): string {
  const issue = error.issues[0];
  const field = issue?.path.join(".") || "input";
  return `That input is not valid: ${field}: ${issue?.message ?? "invalid"}.`;
}

/**
 * Runs one of the three sign-in tools for a session with no token.
 *
 * The input is validated here, at the boundary, before the service sees it.
 * `holder` is the session identifier the route issued and verified, which is
 * what binds a request to the session that started it (D6).
 */
export async function dispatchSignInTool(
  deps: AgentSignInCompletionDeps,
  call: {
    readonly name: string;
    readonly input: unknown;
    /** The session identifier, raw; null when the caller has none yet. */
    readonly holder: string | null;
    readonly callerAddress: string;
    readonly clientName: string | null;
    readonly session?: AgentSignInSession;
  },
): Promise<SignInToolOutcome> {
  if (!SIGN_IN_TOOL_NAMES.has(call.name)) {
    return failure(`There is no tool called ${call.name} before sign-in.`);
  }
  if (call.holder === null) {
    return failure(
      "This connection has no session. Call initialize first, then send its Mcp-Session-Id header on every request.",
    );
  }
  try {
    if (call.name === "account.startSignIn") {
      const input = START_INPUT.parse(call.input ?? {});
      if (!input.email) {
        return failure(
          "That input is not valid: email: the person's address is needed to sign in.",
        );
      }
      return success(
        await startAgentSignIn(deps, {
          ...input,
          email: input.email,
          clientName: call.clientName ?? "",
          holder: call.holder,
          callerAddress: call.callerAddress,
        }),
      );
    }
    const { requestId } = REQUEST_INPUT.parse(call.input ?? {});
    if (call.name === "account.cancelSignIn") {
      const status = await cancelAgentSignIn(deps, {
        holder: call.holder,
        requestId,
      });
      // An approved request is the agent's to collect, not to cancel; it
      // reads as still pending, which is what the agent can act on.
      return success(
        status.state === "approved" ? { state: "pending" } : status,
      );
    }
    return success(
      await pollAgentSignIn(deps, {
        holder: call.holder,
        requestId,
        ...(call.session ? { session: call.session } : {}),
      }),
    );
  } catch (error) {
    if (error instanceof AgentSignInRefused) {
      return failure(error.message);
    }
    if (error instanceof ZodError) {
      return failure(invalidInput(error));
    }
    throw error;
  }
}

/**
 * Runs one of the three sign-in tools for a session already signed in with an
 * agent token: a request for more (T5, agent-sign-up.md §14).
 *
 * `email`, `name`, `workspaceName`, `invitationToken` and `setupCode` are
 * ignored: the mail goes to the account's own address, and nothing is made.
 * `scopes` names every scope the session should hold while the approval
 * lasts. The token is never changed.
 */
export async function dispatchStepUpTool(
  deps: AgentSignInCompletionDeps,
  call: {
    readonly name: string;
    readonly input: unknown;
    /** The session identifier, raw, which the step-up widens. */
    readonly holder: string;
    readonly principal: {
      readonly workspaceId: string;
      readonly userId: string;
      /** The token's own scopes, not the session's widened ones. */
      readonly tokenScopes: readonly string[];
    };
    readonly callerAddress: string;
    readonly clientName: string | null;
  },
): Promise<SignInToolOutcome> {
  if (!SIGN_IN_TOOL_NAMES.has(call.name)) {
    return failure(`There is no tool called ${call.name}.`);
  }
  try {
    if (call.name === "account.startSignIn") {
      const input = START_INPUT.parse(call.input ?? {});
      if (!input.scopes) {
        return failure(
          "That input is not valid: scopes: name every scope this session should hold, such as read, write, destructive.",
        );
      }
      return success(
        await startAgentStepUp(deps, {
          holder: call.holder,
          principal: {
            workspaceId: call.principal.workspaceId,
            userId: call.principal.userId,
            tokenScopes: [...call.principal.tokenScopes],
          },
          scopes: input.scopes,
          clientName: call.clientName ?? "",
          callerAddress: call.callerAddress,
          ...(input.language ? { language: input.language } : {}),
        }),
      );
    }
    const { requestId } = REQUEST_INPUT.parse(call.input ?? {});
    const status =
      call.name === "account.cancelSignIn"
        ? await cancelAgentSignIn(deps, { holder: call.holder, requestId })
        : await agentSignInStatus(deps, { holder: call.holder, requestId });
    // A signed-in session never collects a sign-in: an approved one is not
    // this session's to finish.
    return success(status.state === "approved" ? { state: "expired" } : status);
  } catch (error) {
    if (error instanceof AgentSignInRefused) {
      return failure(error.message);
    }
    if (error instanceof ZodError) {
      return failure(invalidInput(error));
    }
    throw error;
  }
}
