/**
 * How an action is declared (TECHNICAL-PLAN §14).
 *
 * Two builders, and the difference between them is the point. A read action
 * gets a handler. A write action gets an *operation spec* instead, and the
 * builder runs it through the pipeline. There is no way to declare a write that
 * skips the audit row, because the shape that would express it does not exist.
 *
 * Both parse their declared input before anything else runs, so no surface can
 * reach a handler with a shape the contract does not describe.
 */

import { type RoleDomain, type WorkspaceTx, withWorkspace } from "@openokr/db";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { ZodType } from "zod";
import type { AccessLevel } from "../access/levels.ts";
import { ACCESS_LEVELS } from "../access/levels.ts";
import { requireWorkspaceLevel } from "../access/reads.ts";
import type { AgentDrafter } from "../agents/drafter.ts";
import type { AIOffReason } from "../ai/off-reason.ts";
import type { PromptEvaluator } from "../ai/prompt-evaluation.ts";
import type { BillingGateway } from "../billing/gateway.ts";
import type { EmbedFunction } from "../embeddings/service.ts";
import { resolveAddresses } from "../ids/address.ts";
import type { FlowyteamGateway } from "../imports/flowyteam/connection.ts";
import {
  type ActorInput,
  type OperationSpec,
  runOperation,
} from "../operations/operation.ts";
import type { KeyRing } from "../secrets/key-ring.ts";
import type { MetricRecorder } from "../telemetry/recorder.ts";
import type { Admission } from "../tenancy/admission.ts";

/**
 * Read, write, or destructive: a write that removes something a person can
 * see, fixes a result for the whole workspace that cannot be undone, shuts a
 * person out of the workspace, or stops its writes (irreversible-scope.md,
 * plan 0.7.0 O6). A default token never carries the destructive scope.
 */
export type SafetyClass = "read" | "write" | "destructive";

/**
 * How a read action pages, when it does (P5-T07a).
 *
 * Declared here rather than inferred, and only by an action that genuinely
 * takes a cursor. The public surface builds the next cursor from the fields
 * named below and refuses a cursor on an action that declares nothing, instead
 * of loading everything and slicing it in the transport. Paging in the
 * transport is not paging: it costs the same query and tells the caller it did
 * not.
 */
export interface PageContract {
  /**
   * Fields of the last returned item that make up the next cursor.
   *
   * The cursor is opaque to clients, so this can change without a version.
   */
  readonly cursorFrom: readonly string[];
  /**
   * Where the array sits in the output, when the output is an object wrapping
   * it. Absent when the output is the array itself.
   */
  readonly itemsAt?: string;
}

/** What every action needs to run: the database and who is asking.
 * `ring` is optional because only the handful of actions that seal or open a
 * credential need it (P2-T14 onward) — every other action's context stays
 * exactly as it was. A caller that omits it and reaches one of those
 * actions gets a clear error from the action itself, not a silent no-op. */
export interface ActionCallContext {
  readonly pool: Pool;
  readonly workspaceId: string;
  readonly actor: ActorInput;
  /**
   * The calling token's scopes, set by REST and the agent endpoint and by
   * nothing else (token-scope-ceiling.md C3). Every action the call causes,
   * nested ones included, must fit within them. Absent means no token: the
   * browser, the scheduler, the relay, chat and the importer, as before.
   */
  readonly scopes?: readonly string[];
  readonly ring?: KeyRing;
  /**
   * Reads and removes a file's bytes, when the host has a storage port to
   * give (P6-T05a, widened at P6-G01c).
   *
   * Two methods rather than the whole `FileStorage`, because `packages/core`
   * does not depend on `packages/adapters`: the driver satisfies this
   * structurally and the app passes the one it already has. Absent means an
   * archive carries rows and no bytes, and says so in its manifest.
   *
   * `delete` is what the orphan reap needs. Soft-deleting the row without it
   * would leave the bytes in the bucket with nothing left pointing at them,
   * which is the state the reap exists to end rather than a smaller version
   * of it.
   */
  readonly storage?: {
    get(key: string): Promise<Buffer>;
    delete(key: string): Promise<void>;
    /** Writes bytes, for an archive import restoring its files (H-18). */
    put?(key: string, body: Buffer): Promise<unknown>;
  };
  /**
   * Language for the agents, when the host has a provider to give (P4-T05c-b).
   *
   * Absent is the normal case and means the AI provider is off. Every trigger,
   * ladder, gate and corridor works without it; it adds wording to a proposal
   * and never decides that the proposal should exist.
   */
  readonly drafter?: AgentDrafter;
  /**
   * Why the host could build no drafter, when it tried and could not (plan
   * 0.8.0 O1, `ai/off-reason.ts`).
   *
   * Absent means the host did not say, which reads as no provider at all, the
   * one sentence every surface used before. A host that walked the provider
   * chain names the step that stopped it, so the reader is told to choose a
   * plan rather than that nothing is configured.
   */
  readonly aiOff?: AIOffReason;
  /**
   * Runs a prompt key's evaluation set over a new version, for
   * `ai.updatePrompt` (plan 0.7.0 A9, docs/design/ai-evaluation.md §7).
   *
   * Absent on almost every call, which means the one the host installed at
   * boot. A caller that names its own wins, which is how a test gates a save
   * without touching the process. With neither, a save is refused.
   */
  readonly evaluatePrompt?: PromptEvaluator;
  /**
   * The instance's own address, for the links inside a message an action
   * sends (completeness review H-12). The scheduler and the web host pass it;
   * absent, a message goes without its links rather than not at all.
   */
  readonly baseUrl?: string;
  /**
   * Talks to FlowyTeam for the connect flow (docs/design/flowyteam-connect.md
   * §4.1): the token exchange, the company read and the revocation.
   *
   * Structural, like `dns` and `billing`: the driver lives in
   * `packages/adapters`, which this package may not import, and every request
   * goes through the outbound guard there. Absent, finishing a connection is
   * refused rather than attempted without the guard.
   */
  readonly flowyteam?: FlowyteamGateway;
  /**
   * What the instance calls itself, for the text an action writes that names
   * it (completeness review M-33): a nudge's subject and button, a channel
   * test message. Resolved by the host with `resolveInstanceName`, which is
   * the one reader. Absent, the text says "OpenOKR", as it always did.
   */
  readonly instanceName?: string;
  /**
   * How to turn text into a vector, when the host has a provider that can
   * (P4-T14a-a).
   *
   * Separate from `drafter` because they fail separately. Without this,
   * retrieval takes the full-text path, which is AI-NATIVE-PLAN §2.4's own
   * degradation and still answers. Without the drafter there is no prose. A
   * workspace can have one and not the other.
   */
  readonly embed?: EmbedFunction;
  /**
   * Where this call came from, when it did not come from the browser
   * (P5-T06a).
   *
   * Set by every surface that is not the browser: the chat router, the REST
   * surface (`api`) and the agent endpoint (`mcp`). It reaches the audit row
   * through the Operation pipeline, in one place, so that every inbound action
   * is answerable a quarter later without each action having to remember.
   * Minting a token reads it too, to refuse any caller that arrived holding a
   * credential already (completeness review M-12).
   */
  readonly channel?: string;
  /**
   * This call is one of many in a bulk load, so no notification is
   * dispatched (TECHNICAL-PLAN §7.1 step 3, P6-T01a).
   *
   * Set by the importer and by nothing else. An import writes a quarter of
   * somebody else's history in one run, and fanning that out would mean
   * every member who subscribes to an imported goal reads a hundred
   * notifications about work that was already finished. The activity row is
   * still written, so the feed still shows what the import did, and so are
   * the audit and outbox rows, because the import is a real thing this
   * instance performed.
   *
   * It suppresses the fan-out and nothing else, and an action cannot set it:
   * it comes from the caller, in one place, the way the channel does.
   */
  readonly bulk?: boolean;
  /**
   * The proposal this call applies, when a person applies one (P4-T05c).
   * Set by the actions that apply proposals and by nothing else, so a write
   * can say in its audit row whether a person made it or accepted it.
   */
  readonly proposalId?: string;
  /**
   * Where to record that this call happened, when the host has a meter to
   * give (P7-T06a).
   *
   * Structural, like `storage` above and for the same reason: the driver
   * lives in `packages/adapters`, which this package may not import, so the
   * shape is declared in `../telemetry/recorder.ts` and the app passes the
   * one it already built.
   *
   * Absent is a working instance that is not measuring itself. Nothing in
   * the product's behaviour may depend on this being present, and a reader
   * who finds a branch that does should treat it as the bug it is.
   */
  readonly metrics?: MetricRecorder;
  /**
   * The tenant's admission limits and the counters that enforce them, when
   * the host has them to give (P8-T06a).
   *
   * Structural, like `storage` and `metrics` above and for the same
   * reason: the cache driver lives in `packages/adapters`, which this
   * package may not import, so the two methods are declared in
   * `../tenancy/admission.ts` and the app passes the driver it already
   * built.
   *
   * Absent means unlimited, which is every self-hosted instance and every
   * test that does not care. Present with both limits at zero means the same
   * thing and costs two comparisons: `admit` returns before any round trip.
   */
  readonly admission?: Admission;
  /**
   * The payment provider, when this instance has one (docs/design/billing.md).
   *
   * Structural, like `storage` and `metrics` above and for the same reason. Absent is
   * every self-hosted instance, and each billing action refuses in words.
   */
  readonly billing?: BillingGateway;
  /**
   * Looks up a DNS TXT record, for proving that a workspace owns an email
   * domain (docs/design/sso-domain-verification.md, rule 5).
   *
   * One method rather than the whole `DnsResolver` port, because
   * `packages/core` does not depend on `packages/adapters` and the driver
   * satisfies this structurally. Absent means the host has no resolver, and
   * `sso.verifyDomain` says so rather than pretending the record is missing.
   */
  readonly dns?: {
    resolveTxt(name: string): Promise<string[][]>;
  };
  /**
   * Checks an address before it is stored as somewhere this server will
   * send to: a webhook's URL (docs/design/outbound-webhooks.md W7).
   *
   * Structural, like `storage` and `billing` above and for the same reason:
   * the outbound guard lives in `packages/adapters`, which this package may
   * not import, so the host passes its `checkUrl`. Absent, a webhook cannot
   * be saved, and the action says so rather than storing an address nobody
   * checked.
   */
  readonly checkOutboundUrl?: (
    url: string,
    options: {
      readonly allowPrivate: boolean;
      /** Accept a name that does not resolve yet. Save-time checks only. */
      readonly allowUnresolved?: boolean;
    },
  ) => Promise<
    { readonly ok: true } | { readonly ok: false; readonly detail: string }
  >;
}

export interface ActionDefinition<TInput = unknown, TOutput = unknown> {
  readonly name: string;
  readonly summary: string;
  readonly input: ZodType<TInput>;
  readonly output: ZodType<TOutput>;
  readonly access: AccessLevel;
  readonly safety: SafetyClass;
  /** Set when this action takes a cursor. Reads only. */
  readonly page?: PageContract;
  /** True when the handler is built from an operation spec. */
  readonly runsThroughPipeline: boolean;
  /**
   * The write run as a dry run (plan D4): parsed, loaded, authorised and
   * checked exactly as the handler would, then rolled back. Answers the parsed
   * input with its defaults filled in and what the write would have returned,
   * or throws what the write would have thrown. Present only on writes built
   * from an operation spec, because only those run wholly inside one
   * transaction.
   */
  readonly validate?: (
    context: ActionCallContext,
    input: unknown,
  ) => Promise<{ readonly input: TInput; readonly result: TOutput }>;
  /** The role domain a write is measured on (workspace-roles.md §11). */
  readonly domain?: RoleDomain;
  /**
   * False for an action no agent should be offered: the importer's, the
   * scheduler's, the copilot's own bookkeeping, or one every token is refused
   * (docs/design/mcp-toolsets.md §2.2). It stays on REST and the command line.
   */
  readonly agentSurface?: false;
  /**
   * An instance setting, written by `writeSettings` and recorded on the
   * instance audit chain rather than through the Operation pipeline (plan
   * 0.12.0 S8, `actions/instance.ts`). The one reviewed exception; the
   * registry test admits it only for the names `INSTANCE_WRITE_ACTIONS` lists.
   */
  readonly instanceWrite?: true;
  handler(context: ActionCallContext, input: TInput): Promise<TOutput>;
}

/**
 * A read action. Its handler may query, and the mutation lint stops it
 * writing.
 *
 * The input is parsed before the handler runs, the same way the write builder
 * parses before its operation opens a transaction (§8.2, "validate at the
 * boundary"). Until P5-T16 it was not, and the asymmetry was invisible because
 * the typed internal client keeps its own callers honest at compile time. The
 * other callers are text: REST assembles a read's input out of query strings,
 * the agent transport out of a tool call, the chat router out of a message.
 * Each of those could hand a read a number where it declared a string, or a
 * key it never declared, and the handler would carry it into SQL.
 */
export function defineReadAction<TInput, TOutput>(definition: {
  name: string;
  summary: string;
  input: ZodType<TInput>;
  output: ZodType<TOutput>;
  access?: AccessLevel;
  /** Declare this only if the input really takes a cursor. */
  page?: PageContract;
  /** See `ActionDefinition.agentSurface`. */
  agentSurface?: false;
  handler(context: ActionCallContext, input: TInput): Promise<TOutput>;
}): ActionDefinition<TInput, TOutput> {
  return {
    ...definition,
    access: definition.access ?? ACCESS_LEVELS.view,
    safety: "read",
    runsThroughPipeline: false,
    // Declared after the spread, so it wraps the handler the caller passed
    // rather than being replaced by it.
    async handler(context, rawInput) {
      // A short identifier anywhere an address is taken becomes the UUID it
      // names before the handler sees it (docs/design/short-ids.md S5).
      const input = await resolveAddresses(
        context,
        definition.input,
        definition.input.parse(rawInput),
      );
      const required = definition.access ?? ACCESS_LEVELS.view;
      // **The declared level is enforced here, once, for every read** (P6-G31).
      // It used to be recorded and never checked: twenty-nine reads declared
      // above `view` and two of them enforced it by hand, so over REST an
      // ordinary member's token reached the AI budgets, the channel message
      // log, every agent run, the nudge volume and the import history. In the
      // browser the admin layout refuses first, which is why the screens looked
      // right while the surface underneath did not.
      //
      // Only above `view`. A read at `view` is either open to every member of
      // the workspace or scoped row by row through `getAccessScoped`, and
      // opening a transaction to confirm that a member is a member would cost
      // every read in the product a round trip for nothing.
      if (required > ACCESS_LEVELS.view) {
        await requireDeclaredAccess(context, required, definition.name);
      }
      return definition.handler(context, input);
    },
  };
}

/**
 * Enforces an action's declared workspace level before its handler runs.
 *
 * The read builder calls it, and so must every action declared by hand rather
 * than through a builder. A hand-written handler skips both builders, so its
 * `access` is otherwise a label nobody checks: that is how `workspace.provision`
 * answered an ordinary member's token on every surface (MCP UAT BUG-001).
 */
export async function requireDeclaredAccess(
  context: ActionCallContext,
  required: AccessLevel,
  action: string,
): Promise<void> {
  const db = drizzle(context.pool);
  await withWorkspace(db, context.workspaceId, (tx) =>
    requireWorkspaceLevel(
      tx as WorkspaceTx,
      context.workspaceId,
      context.actor,
      required,
      action,
    ),
  );
}

/**
 * A write action, built from an operation spec rather than a handler.
 *
 * The input is parsed before the operation opens its transaction, so invalid
 * input never reaches a write path (§8.2, "validate at the boundary").
 */
export function defineWriteAction<
  TInput,
  TOutput,
  TLoaded = undefined,
>(definition: {
  name: string;
  summary: string;
  input: ZodType<TInput>;
  output: ZodType<TOutput>;
  access?: AccessLevel;
  safety?: Extract<SafetyClass, "write" | "destructive">;
  /**
   * The role domain this write creates or changes something in. Without it a
   * write that names no subject is measured on the workspace, where every
   * member holds `edit` for self-service (docs/design/workspace-roles.md §11).
   */
  domain?: RoleDomain;
  /** See `ActionDefinition.agentSurface`. */
  agentSurface?: false;
  operation(
    context: ActionCallContext,
    input: TInput,
  ): Omit<OperationSpec<TOutput, TLoaded>, "action" | "workspaceId" | "actor">;
}): ActionDefinition<TInput, TOutput> {
  return {
    name: definition.name,
    summary: definition.summary,
    input: definition.input,
    output: definition.output,
    access: definition.access ?? ACCESS_LEVELS.edit,
    safety: definition.safety ?? "write",
    runsThroughPipeline: true,
    ...(definition.domain ? { domain: definition.domain } : {}),
    ...(definition.agentSurface === false
      ? { agentSurface: false as const }
      : {}),
    async handler(context, rawInput) {
      const input = await resolveAddresses(
        context,
        definition.input,
        definition.input.parse(rawInput),
      );
      return run(context, input, false);
    },
    async validate(context, rawInput) {
      const input = await resolveAddresses(
        context,
        definition.input,
        definition.input.parse(rawInput),
      );
      return { input, result: await run(context, input, true) };
    },
  };

  function run(
    context: ActionCallContext,
    input: TInput,
    dryRun: boolean,
  ): Promise<TOutput> {
    const spec = definition.operation(context, input);
    return runOperation<TOutput, TLoaded>(
      { pool: context.pool },
      {
        ...spec,
        ...(dryRun ? { dryRun: true } : {}),
        // The level this action was declared with is the level
        // `runOperation` actually enforces. Before this line it fell back
        // to its own `edit` default instead, silently under-enforcing
        // every write action across Phase 2 that declares `full` (rename,
        // suspend, restore, convert-to-guest, erase, invitation create and
        // revoke) — an `edit`-level member could reach all of them. An
        // `operation()` callback that sets `requires` itself, for a
        // resource-level rule finer than one flat number, still wins.
        requires: spec.requires ?? definition.access ?? ACCESS_LEVELS.edit,
        action: definition.name,
        workspaceId: context.workspaceId,
        actor: context.actor,
        ...(definition.domain ? { domain: definition.domain } : {}),
        // Carried from the call context, so an action reached from chat is
        // audited with the channel on it without the action knowing there
        // are channels (P5-T06a). Absent for a browser call.
        ...(context.channel ? { channel: context.channel } : {}),
        // Threaded rather than read inside the pipeline, so that a bulk
        // load is a property of the call and not of a global the next
        // caller inherits (P6-T01a).
        ...(context.bulk ? { suppressNotifications: true } : {}),
      },
    );
  }
}
