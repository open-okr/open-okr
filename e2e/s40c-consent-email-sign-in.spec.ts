import { createHash, randomBytes } from "node:crypto";
import type {
  APIRequestContext,
  BrowserContext,
  Page,
  Request,
} from "@playwright/test";
import type pg from "pg";
import { expect, test } from "./fixtures.ts";
import {
  applySettings,
  clearSettings,
  instancePool,
  MailCatcher,
} from "./hosting.ts";
import { goTo, INSTANCE_ACCOUNT } from "./instance-account.ts";

/**
 * The consent screen signs in by email (docs/design/agent-sign-up.md §13 and
 * §17 S7, plan 0.12.0 S7).
 *
 * A signed-out visitor at `/oauth/authorize` with a registered client types
 * an address, opens the mail, types the number the waiting tab shows, and
 * the waiting tab ends at the client's redirect with a code. No password is
 * typed and no browser session exists. The mail is caught by the suite's own
 * SMTP stand-in, which is also what makes the instance able to send mail;
 * without it the email option is not drawn, which the last test checks.
 *
 * The address is the claim's own account, so the spec relies on the claim
 * and nothing else. A new person's account is the service suite's
 * (`packages/core/test/agent-consent-sign-in.test.ts`).
 */

test.describe.configure({ mode: "serial" });

const REDIRECT = "http://127.0.0.1:7789/callback";
const verifier = randomBytes(48).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const AUTHORIZE = `/oauth/authorize?${new URLSearchParams({
  client_id: "openokr-cli",
  redirect_uri: REDIRECT,
  response_type: "code",
  code_challenge: challenge,
  code_challenge_method: "S256",
  scope: "read",
  state: "s40c-state",
}).toString()}`;

let api: APIRequestContext;
let context: BrowserContext;
let page: Page;
let pool: pg.Pool;
let mail: MailCatcher;

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL });
  // No cookie at all: the visitor has never signed in on this browser.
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

test("a broken request never sends a signed-out visitor to the client's address", async () => {
  const broken = new URL(AUTHORIZE, "http://instance.invalid");
  broken.searchParams.set("response_type", "token");
  const toTheClient: string[] = [];
  const watch = (request: Request) => {
    if (request.url().startsWith(REDIRECT)) {
      toTheClient.push(request.url());
    }
  };
  page.on("request", watch);
  await goTo(page, `${broken.pathname}${broken.search}`);
  // The page has started streaming by then, so the browser follows the
  // redirect rather than the response carrying a 307.
  await expect(page).toHaveURL(/\/sign-in\?next=/, { timeout: 15_000 });
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  page.off("request", watch);
  expect(toTheClient).toEqual([]);
});

test("a signed-out visitor continues with their email and ends at the client's redirect with a code, with no password", async () => {
  await goTo(page, AUTHORIZE);
  await expect(page).toHaveURL(/\/oauth\/authorize\?/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Connect an agent" }),
  ).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("consent-password-instead")).toHaveText(
    "Sign in with a password instead",
  );
  await expect(page.getByLabel("Password")).toHaveCount(0);

  await page.getByLabel("Email").fill(INSTANCE_ACCOUNT.email);
  await page.getByRole("button", { name: "Continue with your email" }).click();
  await expect
    .poll(() => new URL(page.url()).pathname, { timeout: 15_000 })
    .toBe("/oauth/authorize/email");
  const shown = Number(
    await page.getByTestId("consent-email-number").textContent(),
  );
  expect(shown).toBeGreaterThanOrEqual(10);
  expect(shown).toBeLessThanOrEqual(99);

  // The person opens the mail in another tab and approves with the number.
  const text = await mail.waitFor(INSTANCE_ACCOUNT.email, /agent-approval/);
  const link = text.match(/\/agent-approval\?k=[A-Za-z0-9_%-]+/)?.[0];
  expect(link, "the mail carries the approval link").toBeTruthy();
  const approval = await context.newPage();
  await approval.goto(link as string);
  await approval
    .getByRole("textbox", { name: "The number your agent shows" })
    .fill(String(shown));
  await approval.getByRole("button", { name: "Approve" }).click();
  await expect(approval.getByTestId("agent-approval-outcome")).toBeVisible();
  await approval.close();

  // The waiting tab moves itself to the client's own address.
  const arrived = await page.waitForRequest(
    (candidate) => candidate.url().startsWith(REDIRECT),
    { timeout: 30_000 },
  );
  const answer = new URL(arrived.url());
  expect(answer.searchParams.get("state")).toBe("s40c-state");
  const code = answer.searchParams.get("code") ?? "";
  expect(code).not.toBe("");

  // No browser session was made on the way (D17).
  const cookies = await context.cookies();
  expect(cookies.filter((cookie) => cookie.name.includes("session"))).toEqual(
    [],
  );

  // The client redeems the code as it would any consent's.
  const tokens = await api.post("/api/mcp/token", {
    form: {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: REDIRECT,
    },
  });
  expect(tokens.status()).toBe(200);
  expect(
    ((await tokens.json()) as Record<string, string>).access_token,
  ).toBeTruthy();
});

test("an instance that cannot send mail draws no email option and sends the visitor to sign in, as before", async () => {
  await clearSettings(pool, Object.keys(mail.settings()));
  const browser = context.browser();
  if (!browser) {
    throw new Error("no browser");
  }
  const visitor = await browser.newContext();
  const fresh = await visitor.newPage();
  await goTo(fresh, AUTHORIZE);
  await expect(fresh).toHaveURL(/\/sign-in\?next=/, { timeout: 10_000 });
  await expect(
    fresh.getByRole("button", { name: "Continue with your email" }),
  ).toHaveCount(0);
  await visitor.close();
});
