"use server";

import {
  callAction,
  INSTANCE_NAME_MAX_LENGTH,
  OperationError,
  readSetupState,
  resolveInstanceAdministrator,
} from "@openokr/core";
import { getPool } from "../../../lib/auth";
import { getKeyRing } from "../../../lib/secrets";
import { currentSession } from "../../../lib/session";
import { getTranslations } from "../../../lib/translations";

/**
 * Finishing setup, from the browser (P1-T09).
 *
 * A server action rather than a route handler, so the wizard works without a
 * page of its own for the submission and the client keeps its state if this
 * fails.
 *
 * Guarded here as well as in the layout. The layout stops somebody *seeing*
 * the wizard on a configured instance; this stops somebody *calling* it, and a
 * server action is directly reachable whatever the page above it rendered.
 * `completeSetup` refuses a second claim under an advisory lock regardless, so
 * this is the third of three.
 */
export interface FinishSetupInput {
  readonly instanceName: string;
}

export type FinishSetupResult =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

export async function finishSetup(
  input: FinishSetupInput,
): Promise<FinishSetupResult> {
  const { t } = await getTranslations();
  const pool = getPool();

  const state = await readSetupState(pool);
  if (state.configured) {
    return { ok: false, message: t("setup.account.actions.alreadySetUp") };
  }

  // An account must exist before setup can be recorded as done. Without this,
  // a direct call would close registration on an empty instance and lock
  // everybody out, including the person who ran it.
  if (!state.hasUser) {
    return {
      ok: false,
      message: t("setup.account.actions.createTheFirstAccount"),
    };
  }

  // And the caller must be signed in as one. A server action is directly
  // reachable whatever page rendered above it, and without this check an
  // anonymous visitor could finish setup and name the instance during the
  // window between the operator creating their account and clicking finish.
  // The wizard's own flow always has a session here, because signing up
  // signs you in.
  const session = await currentSession();
  if (!session) {
    return {
      ok: false,
      message: t("setup.account.actions.signInAsThatAccount"),
    };
  }
  // **And that account must be the instance's administrator** (plan 0.12.0
  // S8, agent-sign-up.md §19 Q4): a `full` member of the first workspace,
  // which the claiming sign-up's hook made before this runs. A second account
  // that slipped in under a variable that opened registration does not pass.
  const administrator = await resolveInstanceAdministrator(
    pool,
    session.user.id,
  );
  if (administrator === null) {
    return {
      ok: false,
      message: t("setup.account.actions.signInAsThatAccount"),
    };
  }

  // Validated at the boundary like any other external input. The bound is
  // generous; the point is that an unbounded string cannot become a settings
  // row.
  if (
    typeof input.instanceName !== "string" ||
    input.instanceName.length > INSTANCE_NAME_MAX_LENGTH
  ) {
    return {
      ok: false,
      message: t("setup.account.actions.instanceNameTooLong"),
    };
  }

  // The registry action finishes setup, as an agent's call does. It stores
  // the name only when the operator changed it (completeness review M-33),
  // compared against the name resolved on the server.
  try {
    await callAction(
      {
        pool,
        workspaceId: administrator.workspaceId,
        actor: { kind: "human", userId: administrator.userId },
        ring: getKeyRing(),
      },
      "instance.finishSetup",
      { instanceName: input.instanceName },
    );
    return { ok: true };
  } catch (error) {
    if (error instanceof OperationError && error.code === "conflict") {
      return { ok: false, message: t("setup.account.actions.alreadySetUp") };
    }
    // The message reaches a browser, so only the first line, and never a
    // stack. Anything that references a credential is caught upstream by the
    // key ring, which never puts key material in an error.
    return {
      ok: false,
      message:
        error instanceof Error
          ? (error.message.split("\n")[0] ??
            t("setup.account.actions.unknownError"))
          : t("setup.account.actions.unknownError"),
    };
  }
}
