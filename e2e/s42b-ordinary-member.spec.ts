/**
 * The product as somebody who did not create the workspace (P8-G05, P8-G05a).
 *
 * **Every other spec in this suite signs in as the founding member**, who holds
 * `full` on the workspace context. Provisioning gives everybody else `edit`. So
 * a screen that reaches for an admin-only read works in all 325 of them and
 * fails for every colleague who was invited, and that is exactly what happened:
 * eight screens refused an ordinary member on every instance ever created, and
 * nothing in this repository could see it. It was found by signing in as a demo
 * persona by hand.
 *
 * This file is the standing version of that. It invites a member through the
 * product's own invitation flow, signs in as them, and opens the screens.
 *
 * **It sets `onboardingDone` to false on purpose.** The redirect loop this also
 * guards against only exists while the workspace is unfinished: the front door
 * sent everybody to the setup screen, the setup screen refuses anybody below
 * `full` and sent them back. By the time this file runs the flag is usually
 * true, so a test that did not set it would pass without ever reaching the
 * condition it is named for.
 *
 * **Named `s42b` to sit beside `s42-route-coverage`**, its closest relative:
 * that file checks every route exists, this one checks an ordinary member can
 * open it. The name also has to sort after `registration-to-dashboard.spec.ts`,
 * which is the one spec allowed to claim the instance.
 */
import { connectionOptions, testDbEnv } from "@openokr/test-support/db";
import type { BrowserContext, Page } from "@playwright/test";
import pg from "pg";
import { expect, test } from "./fixtures.ts";
import { getStarted, INSTANCE_ACCOUNT } from "./instance-account.ts";

const { email: OWNER_EMAIL, password: OWNER_PASSWORD } = INSTANCE_ACCOUNT;

const MEMBER_EMAIL = "ordinary-member@example.com";
const MEMBER_PASSWORD = "correct-horse-battery-staple-42";
const MEMBER_NAME = "Ordinary Member";

/** The error boundary every one of these screens rendered before P8-G05. */
const COULD_NOT_LOAD = /We could not load/;

const CONNECTION = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : connectionOptions(
      process.env.E2E_DATABASE ?? "openokr_e2e",
      testDbEnv.superuser,
    );

test.describe.configure({ mode: "serial" });

let owner: BrowserContext;
let ownerPage: Page;
let member: BrowserContext;
let memberPage: Page;
let pool: pg.Pool;
let token: string;

test.beforeAll(async ({ browser }) => {
  pool = new pg.Pool(CONNECTION);
  owner = await browser.newContext();
  ownerPage = await owner.newPage();
  member = await browser.newContext();
  memberPage = await member.newPage();
});

test.afterAll(async () => {
  // Left as this spec found it. A workspace stuck at `onboardingDone: false`
  // would send the founder to the setup screen in every later spec.
  await pool
    ?.query(
      `update workspaces
          set settings = jsonb_set(settings, '{onboardingDone}', 'true'::jsonb)`,
    )
    .catch(() => undefined);
  await pool?.end();
  await owner?.close();
  await member?.close();
});

test("the owner invites somebody", async () => {
  await ownerPage.goto("/");
  if (ownerPage.url().includes("/sign-in")) {
    await ownerPage.getByLabel("Email").fill(OWNER_EMAIL);
    await ownerPage.getByLabel("Password").fill(OWNER_PASSWORD);
    await ownerPage
      .getByRole("button", { name: "Sign in", exact: true })
      .first()
      .click();
  }
  await expect(
    ownerPage.getByRole("navigation", { name: "Primary" }),
  ).toBeVisible({ timeout: 15_000 });

  // Retried rather than asserted after, for the reason `s35-join` records: a
  // document navigation issued into a settling client transition is aborted.
  await expect(async () => {
    await ownerPage.goto("/admin/invitations");
    await expect(ownerPage.getByLabel("Email address", { exact: true })).toBeVisible({
      timeout: 5_000,
    });
  }).toPass({ timeout: 30_000 });

  await ownerPage.getByLabel("Email address", { exact: true }).fill(MEMBER_EMAIL);
  await ownerPage
    .getByRole("button", { name: "Create the invitation" })
    .click();

  const link = ownerPage.getByTestId("invite-link");
  await expect(link).toBeVisible({ timeout: 15_000 });
  const url = (await link.textContent())?.trim() ?? "";
  token = url.slice(url.lastIndexOf("/") + 1);
  expect(token.length).toBeGreaterThan(20);
});

test("they accept it and land in the workspace", async () => {
  // Longer than the suite's default for the reason `s35-join` records: one
  // test here drives the join page, a server action that stores the token and
  // redirects, a sign-up, a registration that provisions and accepts the
  // invitation inside its own hooks, and the first render of the shell.
  test.setTimeout(120_000);

  await memberPage.goto(`/join/${token}`);
  // **The join page does not redirect, and assuming it did is what made the
  // first version of this spec time out here.** It renders the invitation and
  // waits: pressing the button is what stores the token, because Next forbids
  // a cookie write during render.
  await expect(
    memberPage.getByRole("heading", { name: /You have been invited/ }),
  ).toBeVisible({ timeout: 15_000 });
  await memberPage
    .getByRole("button", { name: "Create an account" })
    .click();

  await memberPage.getByLabel("Name").fill(MEMBER_NAME);
  await memberPage.getByLabel("Email").fill(MEMBER_EMAIL);
  await memberPage
    .getByLabel("Password", { exact: true })
    .fill(MEMBER_PASSWORD);
  await memberPage.getByRole("button", { name: "Create account" }).click();
  await getStarted(memberPage);

  await expect(
    memberPage.getByRole("navigation", { name: "Primary" }),
  ).toBeVisible({ timeout: 30_000 });
});

test("they hold edit and not full, which is what makes this spec worth having", async () => {
  // Asserted rather than assumed. If provisioning ever gave an invited member
  // `full`, every screen below would pass for the wrong reason and this file
  // would quietly stop testing anything.
  const { rows } = await pool.query<{ level: number; kind: string }>(
    `select b.level, g.kind
       from access_bindings b
       join access_groups g on g.id = b.group_id
       join access_contexts c on c.id = b.context_id
       join workspace_members m on m.workspace_id = c.workspace_id
       join users u on u.id = m.user_id
      where c.resource_type = 'workspace'
        and b.deleted_at is null
        and u.email = $1
        and (g.kind = 'workspace_standard' or g.member_id = m.id)`,
    [MEMBER_EMAIL],
  );
  const levels = rows.map((row) => row.level);
  expect(levels.length).toBeGreaterThan(0);
  expect(Math.max(...levels)).toBe(70);
  expect(levels).not.toContain(100);
});

test("the front door renders for them, and does not bounce to the setup screen", async () => {
  // The loop only exists while the workspace is unfinished, so this is the
  // condition rather than an accident of whatever ran before.
  await pool.query(
    `update workspaces
        set settings = jsonb_set(settings, '{onboardingDone}', 'false'::jsonb)`,
  );

  await memberPage.goto("/");
  // An ordinary member's front door is their week since the role homes
  // (OKRGoal UX review, backlog 12); the Work Map is the cockpit's.
  await expect(
    memberPage.getByRole("heading", { level: 1, name: "My week" }),
  ).toBeVisible({ timeout: 20_000 });
  // Still on the front door a moment later. A client-side redirect loop leaves
  // 200s and no `Location` header, so the URL after it settles is the evidence.
  await memberPage.waitForTimeout(1_500);
  expect(new URL(memberPage.url()).pathname).toBe("/");
  await expect(memberPage.getByText(COULD_NOT_LOAD)).toHaveCount(0);
});

test("the setup screen still sends them home rather than serving them", async () => {
  await memberPage.goto("/welcome");
  await memberPage.waitForURL((url) => url.pathname === "/", {
    timeout: 20_000,
  });
});

const SCREENS = [
  ["/", "Work map"],
  ["/activity", null],
  ["/kpis", null],
  ["/goals", null],
  ["/people", null],
  ["/spaces", null],
  // Their own AI keys (completeness review M-36). The read behind it is at
  // `view` and names no admin table, which is the thing this file guards.
  ["/account/ai", null],
] as const;

for (const [path] of SCREENS) {
  test(`${path} opens for an ordinary member`, async () => {
    await memberPage.goto(path);
    await expect(
      memberPage.getByRole("navigation", { name: "Primary" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(memberPage.getByText(COULD_NOT_LOAD)).toHaveCount(0);
  });
}

test("a goal detail opens for them, which had two separate causes", async () => {
  // **The goal screen, specifically.** It failed twice over: once on the
  // settings read every one of these screens made, and again on an admin-only
  // read of the AI provider table that only this screen made.
  //
  // Reached by following a link rather than by guessing an id, so it does not
  // depend on the seed's own identifiers. **It requires a goal to exist rather
  // than skipping when none does**: a test that quietly asserts nothing when
  // the fixture changes is worse than no test, because it keeps reporting
  // green.
  // **The open control on the editable list, not the Work Map's `OBJ` chip.**
  // P8-G12 made the editable set the default rendering of `/goals`, and the
  // chip it used to click is now on the `display=tree` table. Following the
  // control this screen actually offers is also the stronger test: it proves
  // an ordinary member can reach a goal from the screen they are given.
  //
  // **Through the drawer since P9-T08a.** A plain click on the row's open
  // link puts the objective in the drawer beside the list, and the drawer
  // links to the page, so the path is one press longer and still the
  // screen's own.
  await memberPage.goto("/goals");
  const open = memberPage
    .getByRole("link", { name: "Open this objective" })
    .first();
  await expect(open).toBeVisible({ timeout: 20_000 });

  await open.click();
  await memberPage
    .getByTestId("okr-drawer")
    .getByRole("link", { name: "Open the full page" })
    .click();
  await memberPage.waitForURL(/\/goals\/[0-9a-f-]{20,}/, { timeout: 20_000 });
  await expect(memberPage.getByText(COULD_NOT_LOAD)).toHaveCount(0);
  await expect(
    memberPage.getByRole("heading", { name: /Key results/ }),
  ).toBeVisible({ timeout: 20_000 });
});

test("the admin section is absent for them, which is the level working", async () => {
  await memberPage.goto("/");
  await expect(
    memberPage
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Admin" }),
  ).toHaveCount(0);
});

/**
 * An agent's proposal, decided by the member it was for (completeness review
 * M-08).
 *
 * The review row linked to `/admin/agents`, which refuses this member, so they
 * were told they owed a decision and had nowhere to make it. A KPI they own is
 * the Champion's recovery proposal in its ordinary form: raised by a run and
 * carried by the owner's own nudge.
 *
 * **Written with SQL, for the reason `s39b-copilot-proposals` records.** The
 * Champion raises a recovery only after two unhealthy periods of recorded
 * history, which a browser cannot produce here, and that path is proved in
 * `packages/core/test/proposal-decisions.test.ts`. What only a browser can
 * prove is that this member sees the row and both buttons do what they say.
 */
const RECOVERY_KPI = "Weekly active teams";
const DISMISSED_KPI = "Support first response";
let recoveryProposalId = "";
let dismissedProposalId = "";

/** A KPI this member owns, and the Champion's recovery proposal for it. */
async function proposeRecoveryTo(title: string): Promise<string> {
  const member = (
    await pool.query<{ id: string; workspace_id: string }>(
      `select m.id, m.workspace_id
         from workspace_members m
         join users u on u.id = m.user_id
        where u.email = $1
        limit 1`,
      [MEMBER_EMAIL],
    )
  ).rows[0];
  if (!member) {
    throw new Error("The invited member is not in the workspace.");
  }
  // The cycle running today, as the Champion's own run resolves it.
  const cycle = (
    await pool.query<{ id: string }>(
      `select id from cycles
        where workspace_id = $1 and deleted_at is null
        order by (current_date between starts_on and ends_on) desc, starts_on desc
        limit 1`,
      [member.workspace_id],
    )
  ).rows[0];
  if (!cycle) {
    throw new Error("No cycle for a recovery objective to live in.");
  }
  const kpi = (
    await pool.query<{ id: string }>(
      // Unhealthy, as every KPI the Champion proposes a recovery for is, so
      // it is on the recovery board the proposal links to (P9-T18b).
      `insert into kpis (id, workspace_id, short_id, title, owner_kind, member_id, frequency, state)
       values (gen_random_uuid(), $1, $2, $3, 'member', $4, 'monthly', 'unhealthy')
       returning id`,
      [
        member.workspace_id,
        `m08-${Math.random().toString(36).slice(2, 10)}`,
        title,
        member.id,
      ],
    )
  ).rows[0];
  if (kpi) {
    // Its access context with the standard and owner bindings, as kpis.create
    // writes them: since 0.11.0 (K10) a KPI with no context is not found for
    // everybody, so the recovery could not be accepted.
    const context = (
      await pool.query<{ id: string }>(
        `insert into access_contexts (id, workspace_id, resource_type, resource_id)
         values (gen_random_uuid(), $1, 'kpi', $2) returning id`,
        [member.workspace_id, kpi.id],
      )
    ).rows[0];
    let group = (
      await pool.query<{ id: string }>(
        `select id from access_groups
          where workspace_id = $1 and kind = 'member' and member_id = $2
            and deleted_at is null`,
        [member.workspace_id, member.id],
      )
    ).rows[0];
    if (!group) {
      group = (
        await pool.query<{ id: string }>(
          `insert into access_groups (id, workspace_id, kind, member_id)
           values (gen_random_uuid(), $1, 'member', $2) returning id`,
          [member.workspace_id, member.id],
        )
      ).rows[0];
    }
    await pool.query(
      `insert into access_bindings (id, workspace_id, group_id, context_id, level, tag)
       select gen_random_uuid(), $1::uuid, g.id, $2::uuid, 10, null::text
         from access_groups g
        where g.workspace_id = $1::uuid and g.kind = 'workspace_standard' and g.deleted_at is null
       union all
       select gen_random_uuid(), $1::uuid, $3::uuid, $2::uuid, 100, 'owner'`,
      [member.workspace_id, context?.id, group?.id],
    );
  }
  const run = (
    await pool.query<{ id: string }>(
      `insert into agent_runs (id, workspace_id, agent_id, trigger, status)
       select gen_random_uuid(), workspace_id, id, 'schedule', 'completed'
         from agents
        where workspace_id = $1 and kind = 'champion' and deleted_at is null
        limit 1
       returning id`,
      [member.workspace_id],
    )
  ).rows[0];
  if (!kpi || !run) {
    throw new Error("The KPI or the Champion's run was not written.");
  }
  const proposal = (
    await pool.query<{ id: string }>(
      `insert into proposed_changes
         (id, workspace_id, run_id, action, payload, subject_type, subject_id, status)
       values (gen_random_uuid(), $1, $2, 'kpis.launchRecovery', $3::jsonb, 'kpi', $4, 'pending')
       returning id`,
      [
        member.workspace_id,
        run.id,
        JSON.stringify({ kpiId: kpi.id, cycleId: cycle.id }),
        kpi.id,
      ],
    )
  ).rows[0];
  if (!proposal) {
    throw new Error("The proposal was not written.");
  }
  // The nudge is what makes it theirs: `nudges.proposal_id` names the member
  // the Champion asked. Already sent, so the delivery worker leaves it alone.
  await pool.query(
    `insert into nudges
       (id, workspace_id, rule_key, kind, subject_type, subject_id,
        recipient_member_id, channel, scheduled_for, sent_at, proposal_id)
     values (gen_random_uuid(), $1, 'kpi.recovery_proposed', 'rhythm', 'kpi', $2,
             $3, 'in_app', now(), now(), $4)`,
    [member.workspace_id, kpi.id, member.id, proposal.id],
  );
  return proposal.id;
}

test("a recovery proposal addressed to them is decided on the review screen", async () => {
  recoveryProposalId = await proposeRecoveryTo(RECOVERY_KPI);
  dismissedProposalId = await proposeRecoveryTo(DISMISSED_KPI);

  await memberPage.goto("/review");
  const card = memberPage.locator(`#proposal-${recoveryProposalId}`);
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(
    card.getByText(`Launch a recovery objective for "${RECOVERY_KPI}"`),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: "Apply" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Dismiss" })).toBeVisible();
  // One link, to the other two responses on the KPI's own card (METHOD.md
  // §6.5, P9-T18b), and nothing to a screen that would refuse them: this
  // member holds edit, and the board offers them all three.
  const links = card.getByRole("link");
  await expect(links).toHaveCount(1);
  const href = (await links.getAttribute("href")) ?? "";
  expect(href).toMatch(/^\/kpis\/recovery#kpi-/);
  await memberPage.goto(href);
  await expect(
    memberPage.locator(href.slice(href.indexOf("#"))).getByTestId(
      "kpi-responses",
    ),
  ).toBeVisible({ timeout: 20_000 });
  await memberPage.goto("/review");
  await expect(card).toBeVisible({ timeout: 20_000 });
});

test("applying it launches the recovery in their name", async () => {
  const card = memberPage.locator(`#proposal-${recoveryProposalId}`);
  await card.getByRole("button", { name: "Apply" }).click();
  await expect(card).toHaveCount(0, { timeout: 20_000 });

  const { rows } = await pool.query<{
    status: string;
    decider: string | null;
    recovery_goal_id: string | null;
  }>(
    `select p.status, u.email as decider, k.recovery_goal_id
       from proposed_changes p
       join kpis k on k.id = p.subject_id
       left join workspace_members m on m.id = p.decided_by_member_id
       left join users u on u.id = m.user_id
      where p.id = $1`,
    [recoveryProposalId],
  );
  expect(rows[0]?.status).toBe("applied");
  expect(rows[0]?.decider).toBe(MEMBER_EMAIL);
  expect(rows[0]?.recovery_goal_id).not.toBeNull();
});

test("dismissing the other one changes nothing but the proposal", async () => {
  const card = memberPage.locator(`#proposal-${dismissedProposalId}`);
  await expect(card).toBeVisible({ timeout: 20_000 });
  await card.getByRole("button", { name: "Dismiss" }).click();
  await expect(card).toHaveCount(0, { timeout: 20_000 });

  const { rows } = await pool.query<{
    status: string;
    recovery_goal_id: string | null;
  }>(
    `select p.status, k.recovery_goal_id
       from proposed_changes p
       join kpis k on k.id = p.subject_id
      where p.id = $1`,
    [dismissedProposalId],
  );
  expect(rows[0]?.status).toBe("dismissed");
  expect(rows[0]?.recovery_goal_id).toBeNull();
});

/**
 * Who else has the board open (UIUX-PLAN §3 "Presence", completeness review
 * M-02).
 *
 * The one file with two people signed in at once, which is what presence
 * needs: a face on somebody's board is only ever somebody else's. Both open
 * `/board`, which is the first space's board for each of them, so they are on
 * the same board. Each sees the other by name, and the founder's avatar goes
 * when the member leaves.
 */
test("the board shows who else has it open, and forgets them when they go", async () => {
  await ownerPage.goto("/board");
  await expect(
    ownerPage.getByRole("heading", { level: 1, name: "Tasks" }),
  ).toBeVisible({ timeout: 20_000 });
  await memberPage.goto("/board");
  await expect(
    memberPage.getByRole("heading", { level: 1, name: "Tasks" }),
  ).toBeVisible({ timeout: 20_000 });

  await expect(memberPage.getByTestId("board-presence")).toContainText(
    `Also looking at this board: ${INSTANCE_ACCOUNT.name}`,
    { timeout: 20_000 },
  );
  await expect(ownerPage.getByTestId("board-presence")).toContainText(
    MEMBER_NAME,
    { timeout: 20_000 },
  );

  await memberPage.goto("/");
  await expect(ownerPage.getByTestId("board-presence")).toHaveCount(0, {
    timeout: 20_000,
  });
});
