import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import type pg from "pg";
import { expect, test } from "./fixtures.ts";
import {
  applySettings,
  clearSettings,
  instancePool,
  MailCatcher,
} from "./hosting.ts";
import { goTo, INSTANCE_ACCOUNT, signIn } from "./instance-account.ts";

/**
 * A signed-in agent asks for more scope and a person grants it for an hour
 * (docs/design/agent-sign-up.md section 14 and 17, plan 0.12.0 T5).
 *
 * The agent signs in with read and write, is refused `goals.delete` with a
 * message that says how to ask, asks through `account.startSignIn` with the
 * three scopes, and the person approves on the step-up page. Admin >
 * Connections then shows "May delete until", and the same session deletes.
 * The address is the claim's own account, so the spec relies on the claim and
 * nothing else. The token's own scopes and a second session are the service's
 * suite's (`packages/core/test/agent-step-up.test.ts`).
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
let goalId = "";

// goals.delete lives in the work toolset, so the address chooses it.
const SIGN_IN = "/api/mcp?signin=email&toolsets=core,setup,work";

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

test("the agent signs in with read and write", async () => {
  const init = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "e2e step-up agent", version: "1.0.0" },
  });
  expect(init.status()).toBe(200);
  sessionId = init.headers()["mcp-session-id"] ?? "";
  expect(sessionId).not.toBe("");

  const started = await tool("account.startSignIn", {
    email: INSTANCE_ACCOUNT.email,
  });
  expect(started.isError, JSON.stringify(started.value)).toBe(false);
  requestId = String(started.value.requestId);
  shownNumber = Number(started.value.number);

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

  await expect(async () => {
    const answer = (await tool("account.signInStatus", { requestId })).value;
    expect(answer.state).toBe("signed_in");
    expect(answer.scopes).toEqual(["read", "write"]);
  }).toPass({ intervals: [5_500], timeout: 30_000 });
});

test("a delete is refused, and the answer says how to ask for more", async () => {
  const cycle = await tool("cycles.current", { mode: "quarterly" });
  expect(cycle.isError, JSON.stringify(cycle.value)).toBe(false);
  const cycleId = String(
    (cycle.value.data as { id?: string } | undefined)?.id ?? cycle.value.id,
  );
  const created = await tool("goals.create", {
    title: `Deleted after step-up ${Date.now()}`,
    cycleId,
    level: "company",
  });
  expect(created.isError, JSON.stringify(created.value)).toBe(false);
  goalId = String(
    (created.value.data as { id?: string } | undefined)?.id ?? created.value.id,
  );
  expect(goalId).not.toBe("undefined");

  const refused = await tool("goals.delete", { id: goalId });
  expect(refused.isError).toBe(true);
  const message = JSON.stringify(refused.value);
  expect(message).toContain("destructive");
  expect(message).toContain("account.startSignIn");
});

test("the agent asks for destructive, and the person reads what it grants", async () => {
  const started = await tool("account.startSignIn", {
    scopes: ["read", "write", "destructive"],
  });
  expect(started.isError, JSON.stringify(started.value)).toBe(false);
  requestId = String(started.value.requestId);
  shownNumber = Number(started.value.number);

  // Only the step-up mail carries this sentence, so the sign-in mail caught
  // earlier is not picked.
  const text = await mail.waitFor(
    INSTANCE_ACCOUNT.email,
    /Only this connection gets it/,
  );
  const link = text.match(/\/agent-approval\?k=[A-Za-z0-9_%-]+/)?.[0];
  expect(link, "the step-up mail carries the approval link").toBeTruthy();
  await page.goto(link as string);

  await expect(page.getByTestId("agent-approval-what")).toContainText(
    "Your agent is already connected to",
  );
  await expect(page.getByTestId("agent-approval-what")).toContainText(
    "and asks for more. Only this connection gets it, for 60 minutes.",
  );
  await expect(
    page.locator('[data-scope="destructive"]').getByText("Cannot be undone"),
  ).toBeVisible();

  await page
    .getByRole("textbox", { name: "The number your agent shows" })
    .fill(String(shownNumber));
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByTestId("agent-approval-outcome")).toContainText(
    "Go back to your agent",
  );
});

test("the next poll answers stepped_up with the scopes and the end time", async () => {
  let answer: Record<string, unknown> = {};
  await expect(async () => {
    answer = (await tool("account.signInStatus", { requestId })).value;
    expect(answer.state).toBe("stepped_up");
  }).toPass({ intervals: [5_500], timeout: 30_000 });
  expect(answer.scopes).toEqual(["read", "write", "destructive"]);
  expect(answer.until).toBeTruthy();
});

test("Admin > Connections shows when the connection may delete until", async () => {
  const owner = await context.browser()?.newContext();
  if (!owner) {
    throw new Error("No browser to open the administrator's page in.");
  }
  try {
    const adminPage = await owner.newPage();
    await signIn(adminPage);
    await goTo(adminPage, "/admin/connections");
    await expect(
      adminPage.getByTestId("admin-connection-step-up").first(),
    ).toContainText(/May delete until \d{2}:\d{2}/);
  } finally {
    await owner.close();
  }
});

test("the same session now deletes the goal", async () => {
  const deleted = await tool("goals.delete", { id: goalId });
  expect(deleted.isError, JSON.stringify(deleted.value)).toBe(false);
});
