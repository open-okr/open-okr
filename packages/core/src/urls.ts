/**
 * Trimming a base URL, where every caller in this package already imports it
 * from.
 *
 * The loop lives in `@openokr/formats`, because a screen in the browser needs
 * it too and this package does not reach the browser. Re-exported rather than
 * moved so OAuth discovery, the consent check, the device login and the
 * outbox's handlers keep their imports. `@openokr/formats` imports nothing, so
 * this cannot pull a cycle in, which is why this file imported nothing before.
 */
export { withoutTrailingSlashes } from "@openokr/formats";
