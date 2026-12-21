import { loadEnv } from "@openokr/config";
import type { AgentSignInDeps } from "@openokr/core";
import { getCache } from "./cache";
import { getPool } from "./pool";
import { getKeyRing } from "./secrets";

/**
 * What the agent sign-in service needs from this process
 * (docs/design/agent-sign-up.md, plan 0.12.0 S4). One place, so the approval
 * page and the agent endpoint hash and seal with the same secret and count
 * against the same shared cache.
 */
export function agentSignInDeps(): AgentSignInDeps {
  const env = loadEnv();
  return {
    pool: getPool(),
    ring: getKeyRing(),
    authSecret: env.BETTER_AUTH_SECRET,
    baseUrl: env.BETTER_AUTH_URL,
    limiter: getCache(),
    // The claim by setup code reads the deployment's own code as the sign-up
    // hook does (plan 0.12.0 S8, setup-code.md D7).
    setupCode: {
      ...(env.OPENOKR_SETUP_CODE
        ? { environmentCode: env.OPENOKR_SETUP_CODE }
        : {}),
    },
  };
}
