import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import type pg from "pg";
import { expect, test } from "./fixtures.ts";
import {
  applySettings,
  clearSettings,
  instancePool,
  MailCatcher,
} from "./hosting.ts";
import { INSTANCE_ACCOUNT } from "./instance-account.ts";

/**
 * An agent holding only a person's address signs them in through the agent
 * endpoint (docs/design/agent-sign-up.md sections 2 and 7, plan 0.12.0 S5).
 *
 * The whole path a person sees: the agent initializes at `?signin=email` with
 * no token, starts a sign-in, the person opens the mail and types the number
 * the agent shows, and the same session, still with no `Authorization`
 * header, then creates an objective. The mail is caught by the suite's own
 * SMTP stand-in, because the link exists nowhere else a person could read it.
 *
 * The address is the claim's own account, so the spec relies on the claim and
 * nothing else; a new account under the registration policy is the service's
 * suite's (`packages/core/test/agent-sign-in.test.ts`).
 */

test.describe.configure({ mode: "serial" });

let api: APIRequestContext;
let context: BrowserContext;
let page: Page;
let pool: pg.Pool;
let mail: MailCatcher;
let sessionId = "";
let requestId = "";
let shownNumber = 0;

const SIGN_IN = "/api/mcp?signin=email";

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL });
  context = await browser.newContext();
  page = await context.newPage();
  pool = instancePool();
  mail = await MailCatcher.start();
  await applySettings(pool, mail.settings());
});

test.afterAll(async () => {
  await clearSettings(pool, Object.keys(mail.settings()));
  await mail?.close();
  await pool?.end();
  await api?.dispose();
  await context?.close();
});

/** One JSON-RPC call with no token, as an agent before sign-in makes it. */
async function rpc(
  method: string,
  params: Record<string, unknown> = {},
  path = SIGN_IN,
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2025-06-18",
  };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
  }
  return api.post(path, {
    headers,
    data: { jsonrpc: "2.0", id: Math.floor(Math.random() * 1e9), method, params },
  });
}

const bodyOf = async (response: Awaited<ReturnType<typeof rpc>>) => {
  const text = await response.text();
  const line = text
    .split("\n")
    .find((candidate) => candidate.startsWith("data:"));
  return JSON.parse(line ? line.slice(5).trim() : text) as {
    result?: Record<string, unknown>;
  };
};

/** A tool's answer, parsed from the text the protocol carries it in. */
async function tool(
  name: string,
  args: Record<string, unknown>,
): Promise<{ isError: boolean; value: Record<string, unknown> }> {
  const response = await rpc("tools/call", { name, arguments: args });
  expect(response.status(), name).toBe(200);
  const result = (await bodyOf(response)).result as {
    content: { text: string }[];
    isError?: boolean;
  };
  const text = result.content[0]?.text ?? "{}";
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(text) as Record<string, unknown>;
  } catch {
    value = { text };
  }
  return { isError: result.isError === true, value };
}

test("plain /api/mcp still refuses a caller with no token, and says where to sign in", async () => {
  const response = await rpc("initialize", {}, "/api/mcp");
  expect(response.status()).toBe(401);
  expect(response.headers()["www-authenticate"]).toContain(
    "resource_metadata=",
  );
  expect((await response.json()).error_description).toContain(
    "/api/mcp?signin=email",
  );
});

test("initialize at ?signin=email answers with a session and the sign-in steps", async () => {
  const response = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "e2e desktop agent", version: "1.0.0" },
  });
  expect(response.status()).toBe(200);
  sessionId = response.headers()["mcp-session-id"] ?? "";
  expect(sessionId).not.toBe("");
  const result = (await bodyOf(response)).result as { instructions?: string };
  expect(result.instructions).toContain("account.startSignIn");

  const listed = (await bodyOf(await rpc("tools/list"))).result as {
    tools: { name: string }[];
  };
  expect(listed.tools.slice(0, 3).map((one) => one.name)).toEqual([
    "account.startSignIn",
    "account.signInStatus",
    "account.cancelSignIn",
  ]);
});

test("a data tool is refused before sign-in", async () => {
  const response = await rpc("tools/call", {
    name: "cycles.list",
    arguments: {},
  });
  expect(response.status()).toBe(401);
});

test("the agent starts a sign-in and gets a number to show", async () => {
  const started = await tool("account.startSignIn", {
    email: INSTANCE_ACCOUNT.email,
  });
  expect(started.isError, JSON.stringify(started.value)).toBe(false);
  requestId = String(started.value.requestId);
  shownNumber = Number(started.value.number);
  expect(shownNumber).toBeGreaterThanOrEqual(10);
  expect(shownNumber).toBeLessThanOrEqual(99);
  expect((await tool("account.signInStatus", { requestId })).value.state).toBe(
    "pending",
  );
});

test("the person approves from the mail with the number", async () => {
  const text = await mail.waitFor(INSTANCE_ACCOUNT.email, /agent-approval/);
  const link = text.match(/\/agent-approval\?k=[A-Za-z0-9_%-]+/)?.[0];
  expect(link, "the mail carries the approval link").toBeTruthy();
  await page.goto(link as string);
  await page
    .getByRole("textbox", { name: "The number your agent shows" })
    .fill(String(shownNumber));
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByTestId("agent-approval-outcome")).toContainText(
    "Go back to your agent",
  );
});

test("the next poll signs the session in, once, and hands over the token", async () => {
  let answer: Record<string, unknown> = {};
  await expect(async () => {
    answer = (await tool("account.signInStatus", { requestId })).value;
    expect(answer.state).toBe("signed_in");
  }).toPass({ intervals: [5_500], timeout: 30_000 });
  expect(String(answer.token)).toMatch(/^okr_mcp_/);
  expect(answer.scopes).toEqual(["read", "write"]);
  // Handed over once. A signed-in session is offered the sign-in tools again
  // only to ask for more (agent-sign-up.md §14, T5), so a second poll reads
  // the spent request as expired and carries no token.
  await new Promise((resolve) => setTimeout(resolve, 5_500));
  const again = await tool("account.signInStatus", { requestId });
  expect(again.value.state).toBe("expired");
  expect(again.value.token).toBeUndefined();
});

test("the same session, with no header, creates an objective as that person", async () => {
  const cycle = await tool("cycles.current", { mode: "quarterly" });
  expect(cycle.isError, JSON.stringify(cycle.value)).toBe(false);
  const cycleId = String(
    (cycle.value.data as { id?: string } | undefined)?.id ?? cycle.value.id,
  );
  const created = await tool("goals.create", {
    title: `Signed in by email ${Date.now()}`,
    cycleId,
    level: "company",
  });
  expect(created.isError, JSON.stringify(created.value)).toBe(false);
});
