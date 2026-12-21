"use server";

import {
  type AgentSignInDecision,
  callerAddress,
  decideAgentSignIn,
  readAgentSignInSettings,
} from "@openokr/core";
import { headers } from "next/headers";
import { agentSignInDeps } from "../../../lib/agent-sign-in-deps";
import type { ApprovalResult } from "./approval-state.ts";

/**
 * The approval page's POST (S-52, docs/design/agent-sign-up.md §8).
 *
 * **Nobody is signed in and nobody is signed in by it** (D17). The link in
 * the form is the only credential, and the service spends it whatever the
 * answer, except a wrong number before the third.
 *
 * **Validated here, at the boundary**, before the service sees anything: the
 * link's length, one of two intents, a number of exactly two digits from 10
 * to 99, a workspace id shaped like one, and names no longer than the
 * service keeps. A malformed number is answered without counting as a try,
 * because a typo of three digits is not a guess.
 *
 * **Counted per caller address** under `auth.agentSignIn.anonymousCallsPerMinute`,
 * the same allowance the agent endpoint gives an anonymous caller. A link is
 * 32 random bytes and dies after three wrong numbers, so this guards the
 * database rather than the secret.
 */

const LINK_MIN = 16;
const LINK_MAX = 512;
const NAME_MAX = 120;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(form: FormData, name: string): string | undefined {
  const value = field(form, name);
  return value === "" ? undefined : value.slice(0, NAME_MAX);
}

export async function decideApproval(
  _previous: ApprovalResult,
  form: FormData,
): Promise<ApprovalResult> {
  const link = field(form, "k");
  const intent = field(form, "intent");
  if (
    link.length < LINK_MIN ||
    link.length > LINK_MAX ||
    (intent !== "approve" && intent !== "refuse")
  ) {
    return { kind: "expired" };
  }

  const deps = agentSignInDeps();
  const settings = await readAgentSignInSettings(deps.pool);
  const limited = await deps.limiter.rateLimit(
    `agentSignIn:approval:${callerAddress(await headers())}`,
    settings.anonymousCallsPerMinute,
    60,
  );
  if (!limited.allowed) {
    return { kind: "limited" };
  }

  let decision: AgentSignInDecision;
  if (intent === "refuse") {
    decision = { kind: "refuse" };
  } else {
    const typed = field(form, "number");
    if (!/^\d{2}$/.test(typed) || Number(typed) < 10) {
      return { kind: "invalid_number" };
    }
    const workspaceId = field(form, "workspaceId");
    if (workspaceId !== "" && !UUID.test(workspaceId)) {
      return { kind: "choose_workspace" };
    }
    const name = optionalText(form, "name");
    const workspaceName = optionalText(form, "workspaceName");
    decision = {
      kind: "approve",
      number: Number(typed),
      ...(workspaceId !== "" ? { workspaceId } : {}),
      ...(name ? { name } : {}),
      ...(workspaceName ? { workspaceName } : {}),
    };
  }

  try {
    const decided = await decideAgentSignIn(deps, { link, decision });
    switch (decided.outcome) {
      case "wrong_number":
        return { kind: "wrong_number", triesLeft: decided.triesLeft };
      case "blocked":
        return {
          kind: "blocked",
          reason:
            decided.reason === "second_factor" || decided.reason === "sso"
              ? decided.reason
              : "other",
        };
      default:
        return { kind: decided.outcome };
    }
  } catch {
    // Nothing about why reaches the page: the link is a secret and the
    // reason may name the address's case. The form stays for another try.
    return { kind: "failed" };
  }
}
