/**
 * Instance-wide settings as registry actions (plan 0.12.0 S8,
 * docs/design/agent-sign-up.md §12), so the screens, REST, the command line
 * and an agent call one thing.
 *
 * **The one reviewed exception to the Operation pipeline.** An instance
 * setting is not workspace data: it is written by `writeSettings` and
 * recorded on the instance audit chain, which is how every instance setting
 * has been written since P1 (`secrets/instance-settings.ts`,
 * `audit/instance-chain.ts`). These actions call those same setters, so they
 * do not run through `runOperation`, and say so with `instanceWrite: true`.
 * The registry test admits exactly the names in `INSTANCE_WRITE_ACTIONS` and
 * no other write that bypasses the pipeline.
 *
 * **Who may call them is one rule** (§19 Q4 "a"): a live `full` member of the
 * instance's first workspace, on a self-hosted instance, with the call made
 * in that workspace. Anybody else, and anybody on a cloud, gets not-found.
 */
import { isShippedLocale } from "@openokr/formats";
import { z } from "zod";
import { ACCESS_LEVELS } from "../access/levels.ts";
import {
  EMAIL_VERIFICATION_MODES,
  setEmailVerificationMode,
} from "../auth/signup-policy.ts";
import { OperationError } from "../operations/errors.ts";
import {
  INSTANCE_NAME_MAX_LENGTH,
  InstanceNameError,
  instanceNameToStore,
  renameInstance,
  resolveInstanceName,
} from "../secrets/instance-name.ts";
import { writeSettings } from "../secrets/instance-settings.ts";
import type { KeyRing } from "../secrets/key-ring.ts";
import { completeSetup } from "../setup/complete.ts";
import { readSetupState } from "../setup/state.ts";
import {
  type InstanceAdministrator,
  resolveInstanceAdministrator,
} from "../workspaces/instance-administrator.ts";
import {
  REGISTRATION_POLICIES,
  setRegistrationPolicy,
} from "../workspaces/registration.ts";
import type { ActionCallContext, ActionDefinition } from "./define.ts";

/**
 * Every action that writes an instance setting outside the pipeline. The
 * registry test compares this list with the registry both ways, so a new one
 * cannot slip in without being named here.
 */
export const INSTANCE_WRITE_ACTIONS = [
  "instance.finishSetup",
  "instance.setRegistrationPolicy",
  "instance.setEmailVerification",
  "instance.rename",
  "instance.setLanguage",
  "instance.setAgentSignIn",
] as const;

const NO_SUCH_SETTING = "No such setting.";

/** The caller as the instance administrator, or not-found. */
async function requireInstanceAdministrator(
  context: ActionCallContext,
): Promise<InstanceAdministrator> {
  const userId =
    context.actor.kind === "human" ? context.actor.userId : undefined;
  const administrator = userId
    ? await resolveInstanceAdministrator(context.pool, userId)
    : null;
  // The call must be made in the first workspace, so the token or session
  // that carries it is one that workspace issued.
  if (
    administrator === null ||
    administrator.workspaceId !== context.workspaceId
  ) {
    throw new OperationError("not_found", NO_SUCH_SETTING);
  }
  return administrator;
}

function requireRing(context: ActionCallContext): KeyRing {
  if (!context.ring) {
    throw new Error(
      "This host built an ActionCallContext with no key ring, but reached " +
        "an action that writes an instance setting.",
    );
  }
  return context.ring;
}

/**
 * An instance write: parsed at the boundary, the caller checked, then the
 * setter. `full` is declared so every projection shows the level; the rule
 * above is what is enforced, and it is stricter.
 */
function defineInstanceWriteAction<TInput, TOutput>(definition: {
  name: (typeof INSTANCE_WRITE_ACTIONS)[number];
  summary: string;
  input: z.ZodType<TInput>;
  output: z.ZodType<TOutput>;
  run(
    context: ActionCallContext,
    input: TInput,
    administrator: InstanceAdministrator,
  ): Promise<TOutput>;
}): ActionDefinition<TInput, TOutput> {
  return {
    name: definition.name,
    summary: definition.summary,
    input: definition.input,
    output: definition.output,
    access: ACCESS_LEVELS.full,
    safety: "write",
    runsThroughPipeline: false,
    instanceWrite: true,
    async handler(context, rawInput) {
      const input = definition.input.parse(rawInput);
      const administrator = await requireInstanceAdministrator(context);
      return definition.run(context, input, administrator);
    },
  };
}

const changed = z.object({ changed: z.boolean() });

export const finishInstanceSetup = defineInstanceWriteAction({
  name: "instance.finishSetup",
  summary:
    "Finish setting up a new instance, as the setup wizard's last step does, optionally naming it. Only the instance's first administrator, and only once.",
  input: z.object({
    instanceName: z
      .string()
      .max(INSTANCE_NAME_MAX_LENGTH)
      .optional()
      .describe(
        "What the instance is called. Leave it out to keep the name the deployment gave it.",
      ),
  }),
  output: z.object({ completedAt: z.string() }),
  async run(context, input) {
    const state = await readSetupState(context.pool);
    if (state.configured) {
      throw new OperationError("conflict", "This instance is already set up.");
    }
    // Stored only when it differs from the name the instance already has, as
    // the wizard does (completeness review M-33).
    const name = instanceNameToStore(
      input.instanceName ?? "",
      await resolveInstanceName(context.pool),
    );
    const result = await completeSetup(context.pool, requireRing(context), {
      settings: name === null ? [] : [{ key: "instance.name", value: name }],
    });
    if (!result.claimed) {
      throw new OperationError("conflict", "This instance is already set up.");
    }
    return { completedAt: result.completedAt };
  },
});

export const setInstanceRegistrationPolicy = defineInstanceWriteAction({
  name: "instance.setRegistrationPolicy",
  summary:
    "Choose who may create an account on this instance: only people who are invited, people with a company email address, or anyone.",
  input: z.object({
    policy: z
      .enum(REGISTRATION_POLICIES)
      .describe(
        "invite_only: only invited people. company_domains: people with a company email address. open: anyone.",
      ),
  }),
  output: changed,
  async run(context, input, administrator) {
    const result = await setRegistrationPolicy(
      context.pool,
      requireRing(context),
      {
        policy: input.policy,
        userId: administrator.userId,
        workspaceId: administrator.workspaceId,
      },
    );
    return { changed: result === "changed" };
  },
});

export const setInstanceEmailVerification = defineInstanceWriteAction({
  name: "instance.setEmailVerification",
  summary:
    "Choose whether a new account must confirm its email address before it signs in: auto asks for it when the instance can send mail, off never does.",
  input: z.object({
    mode: z
      .enum(EMAIL_VERIFICATION_MODES)
      .describe(
        "auto: confirm when the instance can send mail. off: never ask.",
      ),
  }),
  output: changed,
  async run(context, input, administrator) {
    const result = await setEmailVerificationMode(
      context.pool,
      requireRing(context),
      {
        mode: input.mode,
        userId: administrator.userId,
        workspaceId: administrator.workspaceId,
      },
    );
    return { changed: result === "changed" };
  },
});

export const renameInstanceAction = defineInstanceWriteAction({
  name: "instance.rename",
  summary:
    "Rename the instance, the name every screen, mail and agent connection shows. An empty name goes back to the one the deployment gave it.",
  input: z.object({
    name: z
      .string()
      .max(INSTANCE_NAME_MAX_LENGTH)
      .describe("The new name. Empty to use the deployment's name again."),
  }),
  output: z.object({ result: z.enum(["renamed", "cleared", "unchanged"]) }),
  async run(context, input, administrator) {
    try {
      return {
        result: await renameInstance(context.pool, requireRing(context), {
          name: input.name,
          userId: administrator.userId,
          workspaceId: administrator.workspaceId,
        }),
      };
    } catch (error) {
      if (error instanceof InstanceNameError) {
        throw new OperationError("conflict", error.message);
      }
      throw error;
    }
  },
});

export const setInstanceLanguage = defineInstanceWriteAction({
  name: "instance.setLanguage",
  summary:
    "Choose the language a new workspace and a person with no language of their own start in.",
  input: z.object({
    language: z
      .string()
      .refine(isShippedLocale, "That language is not one this release ships.")
      .describe("A language code this release ships, such as en or id."),
  }),
  output: z.object({ language: z.string() }),
  async run(context, input, administrator) {
    await writeSettings(
      context.pool,
      requireRing(context),
      [{ key: "instance.language", value: input.language, source: "admin" }],
      {
        action: "instance.language_set",
        payload: {
          userId: administrator.userId,
          workspaceId: administrator.workspaceId,
          language: input.language,
          source: "admin",
        },
      },
    );
    return { language: input.language };
  },
});

export const setInstanceAgentSignIn = defineInstanceWriteAction({
  name: "instance.setAgentSignIn",
  summary:
    "Turn signing up and signing in from an AI agent on or off for this instance. The registration policy still decides who may have an account.",
  input: z.object({
    enabled: z
      .boolean()
      .describe("true lets people sign in from their agent; false stops it."),
  }),
  output: z.object({ enabled: z.boolean() }),
  async run(context, input, administrator) {
    const value = input.enabled ? "on" : "off";
    await writeSettings(
      context.pool,
      requireRing(context),
      [{ key: "auth.agentSignIn", value, source: "admin" }],
      {
        action: "instance.agent_sign_in_set",
        payload: {
          userId: administrator.userId,
          workspaceId: administrator.workspaceId,
          to: value,
        },
      },
    );
    return { enabled: input.enabled };
  },
});
