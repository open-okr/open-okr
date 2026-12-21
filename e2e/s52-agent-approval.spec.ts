// By path, like the other specs that reach into core: the root workspace does
// not depend on @openokr/core, so the package name does not resolve here.
import {
  type AgentSignInDeps,
  startAgentSignIn,
} from "../packages/core/src/auth/agent-sign-in.ts";
import { parseKeyRing } from "../packages/core/src/secrets/key-ring.ts";
import { connectionOptions, testDbEnv } from "@openokr/test-support/db";
import type { BrowserContext, Page } from "@playwright/test";
import pg from "pg";
import { expect, test } from "./fixtures.ts";
import { INSTANCE_ACCOUNT } from "./instance-account.ts";
import { E2E_ENCRYPTION_KEY } from "./root-key.ts";

/**
 * S-52, the agent approval page (docs/design/agent-sign-up.md §8 and §17 S4,
 * plan 0.12.0 S4).
 *
 * The request is started through the service itself, because the agent
 * endpoint's sign-in tools are S5 and this spec is about the page. The link
 * is read from the outbox row the mail would be sent from, exactly as the
 * person would read it from the mail. The claim's own account is the
 * address, so the spec relies on the claim and nothing else.
 *
 * Every test runs in a fresh browser context with no cookie, because the
 * page must work for somebody who is not signed in and must leave them so.
 */

const CONNECTION = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : connectionOptions(
      process.env.E2E_DATABASE ?? "openokr_e2e",
      testDbEnv.superuser,
    );

/** `AGENT_SIGN_IN_MAIL_TOPIC` in core's agent sign-in mail. */
const MAIL_TOPIC = "agentSignIn.request";

test.describe.configure({ mode: "serial" });

let pool: pg.Pool;
let context: BrowserContext;
let page: Page;

/** Fresh counts each start, so the instance's real limits are not spent. */
function memoryLimiter(): AgentSignInDeps["limiter"] {
  return {
    async rateLimit(_key, _limit, windowSeconds) {
      return { allowed: true, resetSeconds: windowSeconds };
    },
  };
}

/** Starts a request for the claim's account and answers its link and number. */
async function startRequest(
  holder: string,
): Promise<{ link: string; number: number; requestId: string }> {
  const started = await startAgentSignIn(
    {
      pool,
      ring: parseKeyRing({ current: E2E_ENCRYPTION_KEY }),
      authSecret: "e2e-secret-of-sufficient-length-for-signing-32",
      baseUrl: "http://localhost",
      limiter: memoryLimiter(),
      canSendMail: async () => true,
    },
    {
      email: INSTANCE_ACCOUNT.email,
      clientName: "Claude Desktop",
      holder,
      callerAddress: "203.0.113.52",
    },
  );
  const { rows } = await pool.query<{ payload: { url?: string } }>(
    "select payload from outbox where topic = $1 order by created_at desc limit 1",
    [MAIL_TOPIC],
  );
  const url = rows[0]?.payload.url;
  expect(url, "the mail carries an approval link").toBeTruthy();
  const link = new URL(url as string).searchParams.get("k") as string;
  return { link, number: started.number, requestId: started.requestId };
}

const requestRow = async (id: string) =>
  (
    await pool.query<{
      approved_at: Date | null;
      refused_at: Date | null;
      wrong_numbers: number;
    }>(
      "select approved_at, refused_at, wrong_numbers from agent_sign_in_requests where id = $1",
      [id],
    )
  ).rows[0];

test.beforeAll(async () => {
  pool = new pg.Pool(CONNECTION);
});

test.beforeEach(async ({ browser }) => {
  context = await browser.newContext();
  page = await context.newPage();
});

test.afterEach(async () => {
  await context?.close();
});

test.afterAll(async () => {
  await pool?.end();
});

test("a person approves their agent with the number it shows, and is not signed in", async () => {
  const { link, number, requestId } = await startRequest(
    `s52-happy-${Date.now()}-0123456789abcdef`,
  );

  const response = await page.goto(
    `/agent-approval?k=${encodeURIComponent(link)}`,
  );
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response?.headers()["x-robots-tag"]).toBe("noindex");

  await expect(
    page.getByRole("heading", { name: "Approve your AI agent" }),
  ).toBeVisible();
  await expect(page.getByText("calls itself Claude Desktop")).toBeVisible();
  await expect(page.getByTestId("agent-approval-guard")).toContainText(
    "Only approve if your own AI agent is showing you this number right now",
  );
  // A GET changes nothing (mail scanners open links).
  expect((await requestRow(requestId))?.approved_at).toBeNull();

  await page
    .getByRole("textbox", { name: "The number your agent shows" })
    .fill(String(number));
  await page.getByRole("button", { name: "Approve" }).click();

  await expect(page.getByTestId("agent-approval-outcome")).toHaveText(
    "Done. Go back to your agent; it will carry on by itself.",
  );
  expect((await requestRow(requestId))?.approved_at).not.toBeNull();
  const cookies = await context.cookies();
  expect(cookies.filter((cookie) => cookie.name.includes("session"))).toEqual(
    [],
  );

  // The link is spent.
  await page.reload();
  await expect(page.getByTestId("agent-approval-outcome")).toHaveText(
    "This link has already been used.",
  );
});

test("a wrong number says how many tries are left, and the link still works", async () => {
  const { link, number, requestId } = await startRequest(
    `s52-wrong-${Date.now()}-0123456789abcdef`,
  );
  const wrong = number === 99 ? 98 : number + 1;

  await page.goto(`/agent-approval?k=${encodeURIComponent(link)}`);
  const field = page.getByRole("textbox", {
    name: "The number your agent shows",
  });
  await field.fill(String(wrong));
  await page.getByRole("button", { name: "Approve" }).click();

  await expect(
    page.getByText("That is not the number your agent shows."),
  ).toBeVisible();
  await expect(page.getByText("2 tries left.")).toBeVisible();
  const row = await requestRow(requestId);
  expect(row?.wrong_numbers).toBe(1);
  expect(row?.refused_at).toBeNull();
  expect(row?.approved_at).toBeNull();

  await page.reload();
  await expect(page.getByTestId("agent-approval-form")).toBeVisible();
  await expect(page.getByText("2 tries left.")).toBeVisible();
});
