# Plan: release 0.12.0

Written on 18 December 2026, from a review of `main` at `f860f30a` (release 0.11.0) and a second reading of a hosted instance. Release owner: Akmal.

Status on 23 December 2026: **every decision is answered, and fourteen rows are left to build, in twelve steps. Start at section 0.** PR #269 is merged (`a21a7077`). It built Q2, Q5, Q6, Q11, W1, W2, W4, W5, T1 to T5, H1 to H3, S1 (the design), S1-Q4 (instance settings for the first workspace's full members only) and S2 to S9. Akmal answered D1 to D6, W-Q1, H6, B-Q3, B-Q5 and W6 on 23 December 2026, several of them with a condition (sections 6.2 and 6.3).

Earlier: Akmal answered N1 to N11 on 18 December 2026, each as recommended (section 6.1), and on the same day folded the [0.11.1 plan](release-0.11.1.md) into this release, so there is no 0.11.1. Agung approved the designs S1, W2, Q9 and H3 on 21 December 2026 with every open question as recommended. Follow-ups found while building, not yet rows, are listed at the end of the file.

This release does two things.

**A workspace nobody is using costs nothing and says nothing.** These are the eleven rows of the 0.11.1 plan, Q1 to Q11. They are built first.

**A person can sign up and run their OKRs from their own AI agent, without opening the product in a browser.** Today an agent that holds only the instance address can find the endpoint and register itself, and then stops, because every credential is handed out by a signed-in browser.

The release also carries what earlier plans held for 0.12.0.

Each numbered row is one change in the CLAUDE.md change loop. **S** is under a day, **M** is a few days, **L** is about a week or more. Line numbers are those of `main` at `f860f30a` and will drift, so every row also names the function.

The two halves belong in this order. An agent that creates a workspace and then goes quiet would otherwise add to exactly the noise the Q rows remove. Folding them in has one cost: a hosted instance keeps writing that noise until 0.12.0 is deployed, where a patch would have stopped it sooner. Section 7 says where the release can be cut early so that cost stays small.

## 0. Continue here

**Built on 23 December 2026, on `agung`:** Q1 with W3, Q3, Q4, Q7, Q8, Q9, Q10, Q12, W6, W7, H4 and H6. Agung approved the designs of Q9, H6, W6, Q12 and H4 the same day.

| Left | What it waits for |
|---|---|
| H5 | Measured and built. PR #277, the objective draft prompt, waits for Akmal's written yes. PR #278, the language check, waits for review |
| Section 8 | Done, see [the report](../report/release-checks-0.12.0.md). Findings 3 and 5 are settled. Finding 9 moves to 0.13.0 |

The table below is the order the rows were built in.

What is left, in the order to build it. Each row is one change in the CLAUDE.md change loop.

| Order | Row | Size | Can it start? | Where the detail is |
|---|---|---|---|---|
| 1 | H5, the AI prompts | M | **Now, and first.** The drafting key result it serves closes with the quarter, on 31 December. Each prompt change waits for Akmal's yes before it merges | Section 4, H5 |
| 2 | Q1 with W3 | S | Now | [0.11.1](release-0.11.1.md) Q1, and W3 in section 4 |
| 3 | Q3, then H4 | M, S | Now. H4 follows on the same lines | 0.11.1 Q3. H4 in section 4 |
| 4 | Q4 | M | After Q1 and Q3 are merged | 0.11.1 Q4 |
| 5 | Q7 | S to M | Now | 0.11.1 Q7 |
| 6 | Q8 | M | After Q7, because it uses Q7's test of who can receive a nudge | 0.11.1 Q8 |
| 7 | Q10 | M | Now | 0.11.1 Q10 |
| 8 | W7, the untouched confidence | S | Now | Section 4, W7 |
| 9 | Q9 | M | After Agung reads the rows that changed in `agents.md` §15 and says "design approved" again. Decision and METHOD.md text are both approved | [agents.md](../design/agents.md) §15 |
| 10 | H6 | S to M | After its design section and "design approved". The METHOD.md text is approved | Section 4, H6 |
| 11 | W6 | S | After a short design and "design approved": it is a migration | Section 4, W6 |
| 12 | Q12, the duplicate items already written | S | After Q3 and Q10 are merged, a short design and "design approved": it changes stored user data | Section 4, Q12 |

| Also worth knowing | |
|---|---|
| Rows that changed on 23 December | **Q1, Q3, Q8, Q9 and Q10 are not what they were on 21 December.** Build from the amended tables, not from an older copy |
| Rows that do not hold the release | H5, Q9, H6, W6 and Q12. A row that is not ready moves to the next release |
| METHOD.md | Not edited yet. The approved text for §7.4 and §11 lands with Q9, and for §7.1 with H6, because `pnpm method:check` compares the document with the code |
| Next free numbers on 23 December | Migration 0182, data change 0040. Check again before using one |

## 1. What the reading showed

Read on 18 December 2026 through read-only transactions, on a hosted instance running 0.10.0. Counts of people and workspaces are kept out of this file on purpose. What follows is shape, not size.

| Finding | What it means for this release |
|---|---|
| Almost every workspace has one person in it, and that person was active on one or two days | The product is met alone, once. Whatever a person does not do in the first sitting, they do not do |
| The first objective, its key results and the first KPI are written by the welcome wizard in under a minute. Most workspaces hold nothing a person wrote afterwards | "Created an objective" is not a sign of use. The wizard did it |
| The check-in composer was opened many times and a check-in was published a handful of times. Outside the team's own test workspaces, the one published check-in was a draft the OKR Champion wrote and the person approved | The step the whole rhythm rests on is the step people leave at. Rows W3 and W4 |
| No inbox item created by a reminder has ever been marked read, and every one of them is filed as `check_in` | Rows Q3 and Q10. Row H4 for the reason |
| Outside agents registered themselves and connected: three different clients, by OAuth and by agent token. The people who connected an agent are the people who stayed longest | The agent surface is where the interest is |
| One agent has called the same two read tools a few times a day for over two weeks, against a workspace that holds no objectives. Nothing in any answer tells it the workspace is empty or what to do first | Row T1 |
| One hosted chat client opened a session on most days for a week and made eight calls in total, all reads | Reading works. Nothing leads an agent from reading to writing |
| `mcp_sessions.client_name` is null on every row | Row Q11. Row S5 records it for the new path as well |
| No account has a passkey or a second factor. Every account signs in with a password | A password is the only way in today. Row S7 removes the need for one on the agent path |
| `kpi_shares` holds 0 rows and `cycle_calibrations` holds 0 rows | The condition for both drops is met for that instance. Rows H1 and H2 |

## 2. What stands between an agent and a workspace today

An agent has the instance address and nothing else. Read from the code, not run.

| Step | Without a browser today? | Where |
|---|---|---|
| Find the endpoint and how to sign in | Yes | The six discovery documents, `apps/web/app/.well-known/[[...path]]/route.ts`. The 401 challenge on `/api/mcp`. `/agent-setup/prompt.md` |
| Register as an OAuth client | Yes | `apps/web/app/api/mcp/register/route.ts` |
| Learn which tools exist | **No.** `/api/mcp` resolves the token before it reads the body, so `initialize` and `tools/list` answer 401 | `apps/web/app/api/mcp/route.ts`, about 153 to 183 |
| Create an account | Only by posting to the web sign-up endpoint with a password, where the registration policy allows | `POST /api/auth/sign-up/email`, policy in `packages/core/src/workspaces/registration.ts` |
| Confirm the address | Only by opening the mailed link. There is no code | `packages/core/src/auth/verification-links.ts` |
| Get a credential `/api/mcp` accepts | **No.** Three ways exist and each needs a signed-in browser: the consent screen S-40, the device approval page, and Your account > API tokens. A token may not mint a token | `apps/web/app/oauth/authorize/page.tsx`, `apps/web/app/account/device/page.tsx`, `packages/core/src/actions/api-tokens.ts` about 163 to 249 |
| Return to the consent screen after signing in | **No. This is a defect.** The proxy adds `?next=` to the sign-in address and nothing reads it. A person sent to sign in lands on home and the agent's request is lost | `apps/web/proxy.ts` about 303 to 305. `pathAfterSignIn` in `apps/web/app/(auth)/sign-in/deletion-actions.ts` returns `/` |
| Claim a fresh self-hosted instance | Yes, with the setup code, as one HTTP request. The deployment scripts already do it | `deploy/demo/reset.sh` about 105 to 119, `docs/design/setup-code.md` |
| Finish the instance's setup | **No.** A server action, with no registry action behind it | `apps/web/app/setup/account/actions.ts` |
| Set up the workspace | Partly. Name, timezone, rhythm, invitation and "finish" are tools, but none is in the default toolset. The starting template has no action at all | `apps/web/app/welcome/actions.ts`, `packages/core/src/api/mcp/toolset-data.ts` |
| Join as an invited person | **No.** The invitation is carried by a browser cookie, and an agent connected to one workspace cannot accept an invitation to another | `apps/web/app/join/[token]/actions.ts`, `packages/core/src/api/mcp/dispatch.ts` about line 373 |
| Pay, on a cloud | **No.** All six billing actions are off the agent surface | `packages/core/src/actions/billing.ts` |

Three written rules say an agent must not do this. They are the decision N1 asks for:

| Where | What it says |
|---|---|
| AI-NATIVE-PLAN §8 | "One grant is one user and one workspace, chosen at a consent and workspace-picker screen." |
| `docs/design/hosting-profiles.md`, about line 94 | "`agentSurface` stays false, so an agent cannot create a workspace." |
| `docs/design/agent-surface.md`, about line 119 | "Login is a browser device flow, not a pasted token by default." |

One rule points the other way. PLAN.md, about line 22: "There is no capability a human has that an agent cannot be granted, and no path an agent takes that skips a permission check."

AI-NATIVE-PLAN §8 also says "Admin tools need admin scope", and the code has no admin scope: the scopes are `read`, `write` and `destructive` (`packages/core/src/api/oauth/discovery.ts`, about line 27). S1 corrects the sentence whichever way N1 goes.

## 3. The rows

### 3a. A quiet workspace, carried from the 0.11.1 plan

The detail of each row, with its files, tests and documents, is in [release-0.11.1.md](release-0.11.1.md) §3 and is built from there. Q1, Q3, Q8, Q9 and Q10 were amended there on 23 December 2026, with Akmal's answers. What changes by being in this release is in section 4. Q12 is new and its detail is in section 4.

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| Q1 | Nothing visible. An idle workspace stops gaining audit rows | The four housekeeping sweeps record nothing when they changed nothing, and say so | No | S | D1, answered |
| Q2 | Nothing visible. AI credits are not spent on drafts nobody sees | The Champion drafts a check-in once for each due date, not once an hour | No | S to M | None |
| Q3 | The inbox holds one item for an overdue check-in, not one an hour | A held or deduplicated nudge is recorded once in the deduplication window, and makes one inbox item for each subject | No | M | D2, answered |
| Q4 | Nothing visible. Admin > Agents lists runs that did something | A scheduled agent run that did nothing leaves no run row, activity, audit row or outbox row. `runId` becomes nullable | No | M | Q1, Q3 |
| Q5 | The activity feed no longer shows housekeeping | Housekeeping kinds and scheduled run completions stay out of the feed and send no live ping | No | S | None |
| Q6 | Nothing visible. A scheduler log where "failed" means something | The scheduler skips a workspace that is not active, and its log names the workspace by id | No | S | None |
| Q7 | A sample person or an agent is never "reminded" | Nudge recipients are people with somebody behind them | No | S to M | D3, answered |
| Q8 | In a workspace of one, a late check-in is one reminder a day, and it says "overdue" | A check-in ladder step past the owner's own counts only when it reaches somebody new | No | M | D4, answered. Q7 |
| Q9 | Somebody who stopped using the product stops getting mail from it | Mail and chat are held for a member with no activity for 14 days or two check-in periods, whichever is longer. The weekly digest is not held | **Yes.** `agents.md` §15, approved 21 December and changed 23 December. A METHOD.md §11 threshold, a new suppression reason, a migration | M | D5, answered. The changed design |
| Q10 | A reminder goes away when the check-in is published | Publishing the check-in a period owed marks its reminders acted and their inbox items read | No | M | D6, answered |
| Q11 | Admin sees which agent client connected | The MCP session records the client's name and version | No | S | None |
| Q12 | An inbox full of old reminders shows one for each subject | A data change marks the duplicate unread items read, keeping the newest for each subject | **Yes, short.** It changes stored user data | S | D6, answered. Q3, Q10 |

### 3b. Repairs to what is already there

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| W1 | Somebody who is sent to sign in comes back to where they were going. An agent's connection request survives the sign-in | Sign-in, the link to sign-up, the sign-up form and the welcome wizard carry `next` and return to it | No. The rule for a safe return address is written into the design that owns the sign-in page in the same change | S to M | None |
| W2 | `okr login` can give `okr mcp` its token. Nobody copies a token by hand | The device login can ask for an agent token as well as a script token | Yes, short. It changes what a device approval may mint | S to M | None |
| W3 | Nothing visible. Looking at a check-in again is not an audited write | `goals.startCheckIn` records nothing when it reopened a draft that already exists | No | S | D1, answered. Q1 |
| W4 | A person who opens the check-in composer can finish | Find out why opened check-ins are not published, report it, then fix what the report names | Not for the finding | S to find | None |
| W5 | The composer says what it needs before Publish, and a goal with no key results points to adding one | The narrative is marked required and checked before submit. The no-key-results note links to adding a key result | No | S | W4 |
| W6 | Nothing visible. Spent device requests are removed | An hourly purge for spent, refused and expired `device_authorisations` rows, found while designing S1 (agent-sign-up.md §0) | **Yes, short.** A migration with a delete policy | S | Answered: build it |
| W7 | A check-in never records a confidence nobody gave | In the composer, a key result never rated starts empty, and the objective's own dial starts at the last check-in's confidence | No | S | W-Q1, answered. W5 |

### 3c. Sign-up and sign-in from an agent

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| S1 | Nothing yet | The design, `docs/design/agent-sign-up.md`, and the specification sentences it changes | It is the design | M | N1 to N6 |
| S2 | Nothing visible | The migration for the sign-in request record, with its policy | Yes, S1 | S | S1 approved |
| S3 | Nothing visible | The request service in `packages/core`: start, status, cancel, decide, complete. The mail | Yes, S1 | M to L | S2 |
| S4 | The page a person opens from the mail to approve or refuse | A new public screen | Yes, S1 | M | S3 |
| S5 | An agent with only the address can ask to sign somebody up | `/api/mcp` answers `initialize`, `ping`, `tools/list` and three sign-in tools with no token. Everything else answers 401 as it does today | Yes, S1 | M | S3, S4 |
| S6 | An invited person joins from their own agent with only their email address | The request recognises an open personal invitation. The invitation mail says so | Yes, S1 | S to M | S5 |
| S7 | Somebody adding the connector in a hosted chat client signs up inside the consent step, with their email and no password | The consent screen offers the same email sign-in when nobody is signed in | Yes, S1 | M | S4, W1 |
| S8 | The first administrator of a fresh self-hosted instance sets it up from an agent, with the setup code | The request accepts the setup code on an unclaimed instance. Instance settings get registry actions | Yes, S1 | M | S5, N6 |
| S9 | A person finds out they can do this | `/agent-setup/prompt.md`, the sign-up page, the invitation mail and the documentation | No | S | S5 |

### 3d. Running the workspace from the agent

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| T1 | The agent knows what to do first, and says so | A read tool that answers what is left to set up and which tool does each step. A server `instructions` string at `initialize` | No | S to M | None |
| T2 | A new owner's agent can name the workspace, set the rhythm and invite people without anybody editing the server address | A `setup` toolset, offered by default | No. Updates `mcp-toolsets.md` in the same change | S | None |
| T3 | The starting template can be applied from the agent | The template becomes a registry action, and the welcome wizard calls it | No | S to M | None |
| T4 | On a cloud, the agent can say what the plan is and hand over the link to pay | The read, and the three actions that only return a hosted payment address, come onto the agent surface | No. Updates `billing.md` and `mcp-toolsets.md` | S | N7 |
| T5 | An agent that needs to delete something asks, and the person approves it the same way they approved the sign-in | A connection asks for a wider scope through the same request | Yes, a section of S1 | S to M | S5 |

### 3e. Held for this release by earlier plans

| # | What a person meets | Change | Design first | Size | Depends on |
|---|---|---|---|---|---|
| H1 | Nothing visible | K13: the migration drops `kpi_shares` | Designed, `kpi-access.md` | S | None |
| H2 | Nothing visible. An API client no longer receives `calibration` | The migration drops `cycle_calibrations`. `workflow.read` loses the key. The person export stops reading the table | Designed, `adaptable-practice.md` §3.1 | S | None |
| H3 | An owner who loaded the sample company can remove it | A removal path for sample data | Yes. It deletes stored data | M | N9 |
| H4 | A session reminder is filed as a session reminder | An inbox item a nudge creates carries the reason of its own rule | No | S | Q3 |
| H5 | An AI reply comes back in the member's language, and more drafts pass the quality checks | The built-in prompts, with B4 of the 0.11.0 plan | No | M | B-Q3 and B-Q5, answered. Akmal's yes on each change |
| H6 | The first check-in is due when the cycle is running, not while it is being planned | A METHOD.md change. It was D7 of the 0.11.1 plan and is N10 here | Yes. Practice | S to M | N10 and the METHOD.md §7.1 text, both approved. The design |

## 4. Each row in detail

Read the row, then the files it names, before restating the change. Where a row says "stop and report", do that instead of improvising.

### Q1 to Q11. The quiet workspace

Each row is built from its own table in [release-0.11.1.md](release-0.11.1.md) §3: the branch, what is wrong, the change, the tests to write first, the documents to update in the same change, and when it is done. Nothing there is restated here. Being part of 0.12.0 changes only what this table lists.

| What | In the 0.11.1 plan | In this release |
|---|---|---|
| Line numbers | Those of `main` at `b4a7f65e` | The same commits are on `main`, with later ones on top. Find each function by name |
| Changesets | "Patch" on every row | Still a patch changeset for each row. The release is a minor because other rows are |
| Q4's contract change | Named in the 0.11.1 upgrade notes | Named in "0.11 to 0.12.0", with H2's: a scheduled run with nothing to do answers `runId: null` |
| Q9 | "Moves to 0.12.0 if it would hold the patch" | It is here. The design changed on 23 December, so it needs "design approved" once more, then code. It does not hold the release |
| Q11 | Its own row | Still its own row, and S5 widens it. Build Q11 first |
| The checks before the release | 0.11.1 §6 | Section 8 of this plan, which carries them |

### W1. Sign-in returns to where the person was going

| | |
|---|---|
| Branch | `fix/sign-in-returns-to-next` |
| What is wrong | `apps/web/proxy.ts`, about 303 to 305, sends a signed-out visitor to `/sign-in?next=<path>` with the comment "Where to return to once they are in, so a shared link still works". No file under `apps/web/app` or `apps/web/lib` reads `next`. `pathAfterSignIn` in `apps/web/app/(auth)/sign-in/deletion-actions.ts`, about 16 to 28, returns `/` or `/account?deletion=kept`. The link to sign-up drops it (`sign-in/page.tsx`, about line 335) and "Get started" goes to `/` (`sign-up/sign-up-form.tsx`, about line 129) |
| Why it matters here | The consent screen `/oauth/authorize` and the device page `/account/device` both need a session. A person who starts from their agent while signed out is sent to sign in and never sees either. The agent waits for an answer that cannot come |
| Change | Sign-in returns to `next` when it is safe, and to today's answer otherwise. The link to sign-up keeps it. After sign-up the person goes to `next` before the welcome wizard, and the wizard is still waiting on their next visit to home |
| The whole risk | An open redirect. A safe value starts with exactly one `/`, holds no backslash and no control character, and is a path on this instance. Anything else is ignored, never repaired. One function, in `apps/web/lib`, with a test for each refusal: `//host`, `/\host`, `https://host`, an encoded form of each |
| Tests first | A unit test of the function. In `e2e/s41-mcp-transport.spec.ts`, which today signs in first and then opens `/oauth/authorize`: open it signed out, sign in, and expect the consent screen. The same for `/account/device?code=` |
| Documents, same change | The design that owns the sign-in page. Find it with `grep -rl "sign-in" docs/design`. If none states where sign-in goes afterwards, add the rule to `account-self-service.md` |
| Changeset | Patch, `@openokr/web` |
| Done when | The two specs pass, `pnpm check:fast` and `pnpm test:changed` are green |

### W2. The device login can mint an agent token

| | |
|---|---|
| Branch | `feat/device-login-agent-token` |
| What is wrong | `packages/core/src/api/device.ts`, about 312 to 327, mints a `rest` token and nothing else. `okr mcp` refuses to start without an agent token and tells the person to make one by hand (`packages/cli/src/run.ts`, about 198 to 201). `okr login --mcp-token` only stores a token somebody already copied |
| Design first | A short section in `docs/design/agent-stdio.md`: the request names an audience, the approval page says which kind of token is being asked for, and one approval may mint both. Wait for "design approved" |
| Change | `POST /api/v1/cli/device` accepts the audience. The page at `/account/device` shows it. `okr login --mcp` asks for both and stores both |
| Must not change | A token-authenticated caller still cannot mint a token (TECHNICAL-PLAN, about line 642). The mint happens on a signed-in person's approval, as it does today |
| Tests first | `packages/core/test/device-login.test.ts`: a request for the `mcp` audience, approved, yields a token `/api/mcp` accepts and `/api/v1` refuses |
| Contract | `pnpm gen:contract` if the command line's flags move. `pnpm check:contract` green |
| Changeset | Minor, `@openokr/core`, `@openokr/web`, `@openokr/cli` |

### W3. Reopening a check-in draft records nothing

| | |
|---|---|
| Branch | `fix/reopened-draft-records-nothing` |
| Needs | D1, answered. Build it with Q1: it is the same rule applied to a fifth action |
| What is wrong | `apps/web/app/check-in/page.tsx`, about 320 to 326, calls `goals.startCheckIn` whenever a due goal's composer is rendered. The action (`packages/core/src/actions/check-ins.ts`, about 138 to 187) returns an activity and an audit row even when `draft.reopened` is true. So reading a page writes two rows, every time |
| Change | When `reopened` is true, return the result with Q1's marker, and no activity or audit |
| Tests first | In the check-in tests of `packages/core/test/`: open a draft, count `activities` and `audit_events`, open it again, count again. The first opening still records one of each |
| Changeset | Patch, `@openokr/core` and `@openokr/web` |

### W4. Why a started check-in is not finished

| | |
|---|---|
| Branch | None until the report is read |
| What was seen | Composer openings outnumber published check-ins several times over. One owner opened the composer on objective after objective in one sitting and published nothing. Their objectives had no key results |
| Find out first | Run `./lean-dev.sh start`, seed with `pnpm db:seed --quarter`, and walk `/check-in` as a member who champions: an objective with key results, an objective with none, and an objective whose key results are all binary. Write down, for each, what the composer asks for and what "Publish" answers. Read `apps/web/app/check-in/composer.tsx` and `goals.publishCheckIn` beside it |
| Report | What a person with no key results is shown, whether they can publish, and what the screen says if they cannot. **Stop and report.** The fix is a second row, sized after the report |
| Not this row | Changing a publish gate. The gates are METHOD.md's |

### W5. The composer says what it needs

| | |
|---|---|
| Branch | `fix/check-in-composer-finishable` |
| The W4 finding, 21 December 2026, read from code | `goals.publishCheckIn` refuses only an empty narrative or a check-in already published. No METHOD.md gate refuses a goal with no key results. The narrative is the only field a person must write, its label does not say so, and its error appears only after Publish. A goal with no key results shows a note that sounds finished and names no next step. Opening the composer creates a draft on render (`check-in/page.tsx`, `goals.startCheckIn`), so "opened" counts page views, not attempts |
| Change | The narrative field is marked required and Publish says what is missing before it submits, through the kit's field error. The no-key-results note links to adding a key result to that goal. Copy through the catalogue |
| Not this row | Drafts made on render: W3, after D1. Per-key-result confidence posted at 0.5 when untouched: it is W7. Any publish gate: METHOD.md's |
| Tests | A component or unit test for the empty-narrative message before submit. `e2e` spec that reads the composer, if one exists, updated for the new copy |
| Changeset | Patch, `@openokr/web` |

### W6. Spent device logins are removed

| | |
|---|---|
| Branch | `fix/purge-device-logins` |
| What is wrong | Nothing removes a `device_authorisations` row. `POST /api/v1/cli/device` answers a caller with no account, limited by address only, so anybody can add rows that stay for good |
| Design first | The table forces row-level security, and no policy lets a purge that holds no code delete anything. So this is a migration and a new policy. A short section in `docs/design/agent-stdio.md`, then "design approved" |
| Starting point | What migration 0178 did for `agent_sign_in_requests`: a `for delete` policy under a key of its own, which admits only a row that was consumed, refused or expired more than an hour ago. Hard delete. Run it hourly beside `auth.purgeAgentSignInRequests` in `apps/web/lib/scheduler.ts` |
| The design must say | What the person export shows afterwards. `packages/core/src/people/export.ts` lists the device logins a person approved. The token and the audit event of the approval both stay |
| Tests first | A live request is never deleted, whatever the statement says. The purge without its key deletes nothing. A row consumed, refused or expired two hours ago is gone after one run |
| Run | `pnpm --filter @openokr/db test` and `pnpm db:lint` |

### W7. A confidence nobody gave is not saved

| | |
|---|---|
| Branch | `fix/untouched-confidence-saves-nothing` |
| Decided | W-Q1, 23 December 2026, widened to the objective's own dial |
| What is wrong | `apps/web/app/check-in/composer.tsx`. A key result's slider starts at `keyResult.confidence ?? 0.5` and is always posted, so one that was never rated is saved as 0.5. On a committed objective 0.5 is under the METHOD.md §3.2 floor, so the owner is sent `quality.committed_floor` about a number nobody gave. The objective's own dial starts at a fixed 0.5, whatever the last check-in said |
| Change, key results | One never rated starts empty and posts nothing until somebody sets it. One already rated starts at its own confidence, as today. `composerValues` in `apps/web/app/check-in/actions.ts` already skips an empty field |
| Change, the objective | The dial starts at the last published check-in's confidence. With no earlier check-in it starts at 0.5, as the goal drawer does. The contract needs a value here, so it cannot be left out |
| Copy from | The goal drawer, `apps/web/app/goals/okr-check-in.tsx`, which already does both |
| Not this row | The vote panel and the correction form in `timeline.tsx`. Asking for a confidence on every key result stays: METHOD.md §3.2 |
| Tests first | A key result with no confidence, published untouched, still has none, and a committed objective raises no `quality.committed_floor`. A key result at 0.8, published untouched, is still at 0.8. An objective last checked in at 0.8 opens the composer at 0.8 |
| Changeset | Patch, `@openokr/web` |

### S1. The design

| | |
|---|---|
| Branch | `docs/agent-sign-up-design` |
| Needs | N1 to N6, answered on 18 December 2026 |
| Deliver | `docs/design/agent-sign-up.md`. Section 5 of this plan is its starting point, not its text. Acceptance criteria as Given, When, Then |
| It must answer | Every row of the table in section 5.4 |
| Specification, same change | AI-NATIVE-PLAN §8: who may sign up through an agent, and the "admin scope" sentence. `hosting-profiles.md` about line 94. `agent-surface.md` about line 119. `mcp-toolsets.md` about lines 57 to 75, the "Registration" row. `registration-policy.md`: the policy now governs the agent path too. `email-verification.md`: an approved request proves the address. TECHNICAL-PLAN §4 for the new record and §4.14 for the new settings. UIUX-PLAN §6 for the new screen |
| Then | Stop. Wait for an explicit "design approved" |

### S2. The request record

| | |
|---|---|
| Branch | `feat/agent-sign-in-requests` |
| Read first | `packages/db/src/schema/device-authorisations.ts`. It is the same idea, already built: a request, two hashed secrets, a client name, the scopes asked for, who approved, an expiry, the last poll. It has no workspace until somebody approves |
| Change | S1 decides between new columns on `device_authorisations` and a table of its own. Either way: hashes only, no address in clear text beyond what the mail needs, and the row is removed by the existing sweep once it is spent or expired |
| Same change | The row-level security policy in the same migration. TECHNICAL-PLAN §4 and §7.2 ("no legacy source"). DATABASE.md. The archive policy entry, because `portability-policy.test.ts` refuses a table with none |
| Run | `pnpm --filter @openokr/db test` and `pnpm db:lint`, as well as the local tier. `pnpm test:changed` cannot see SQL |

### S3. The request service

| | |
|---|---|
| Branch | `feat/agent-sign-in-service` |
| Where | `packages/core/src/auth/`, beside `signup-policy.ts`. No framework, no route |
| Functions | `start` (limits, classify, record, queue the mail), `status` (answer, and complete on the first poll after approval), `cancel`, `decide` (the page's POST), `complete` (create or find the account, mint the token, bind the session) |
| Creating the account | Through Better Auth, never beside it. `user.create.before` in `packages/core/src/auth/auth.ts`, about 1346 to 1491, already admits three provisioning authorities: the unclaimed-instance claim, SCIM, and the demo personas. Add one for an approved request. The address arrives verified, as it does for a personal invitation (about 1480 to 1489). The workspace is made by the same `user.create.after` hook the web uses, so the two paths cannot drift |
| The password | The account gets a random one that is never sent. A person who later wants the browser uses "Forgot password". Say so in the mail |
| The mail | Through the outbox, with the kit in `docs/design/email-templates.md`, in every shipped language. `pnpm i18n:check` refuses a missing key |
| Settings | Each limit is a setting in the TECHNICAL-PLAN §4.14 map with a default a fresh instance resolves. None is a METHOD.md threshold: they are security limits, not practice |
| Audit | Start, approval, refusal and completion go to the instance audit chain with the acting address hashed or the member id, never the mail address in a log line |
| Tests first | One file, `packages/core/test/agent-sign-in.test.ts`, written from S1's acceptance criteria. At least: the answer to `start` is the same for a new address, an existing account and a refused one. A request approved from another session cannot be completed. A spent link does nothing. The fifth request from one caller in the window is refused. Setup uses the test-support factory |
| Changeset | Minor |

### S4. The approval page

| | |
|---|---|
| Branch | `feat/agent-approval-page` |
| Screen | A new entry in UIUX-PLAN §6, numbered by S1. Public, so it is added to `PUBLIC_PREFIXES` in `apps/web/proxy.ts` |
| What it shows | Which agent asked, when, for which address, what it will be able to do in plain words (the scope sentences already exist in `packages/core/src/api/oauth/consent.ts`, about 266 to 271), whether a new workspace will be made or which workspace it joins, and a workspace picker when the person belongs to more than one. One field for the number, "Approve", and "This was not me" |
| Rules | A GET changes nothing, because mail scanners open links. The POST decides and spends the link whatever the answer. The page signs nobody into the browser. Headers: no referrer, no store, no index, no framing |
| States | Waiting, approved, refused, expired, already used. Each is a sentence and a next step, not an error code |
| Fields | From `packages/ui`. `pnpm check:boundaries` refuses a raw `<input>` |
| Tests | An end-to-end spec that reads the mail from the outbox, opens the link, enters the number and sees "approved". The accessibility scan finds the page by itself, because its screen list is derived from `apps/web/app` |

### S5. `/api/mcp` answers before sign-in

| | |
|---|---|
| Branch | `feat/mcp-sign-in-tools` |
| What changes | `apps/web/app/api/mcp/route.ts`, the order of checks, about 146 to 352. Today the token is step 2. The new order reads the body first and lets four things through with no token: `initialize`, `ping`, `tools/list`, and `tools/call` naming one of the three sign-in tools. Every other request with no token answers 401 with the same `WWW-Authenticate` header as today |
| Why 401 and not a tool error | A hosted client starts its OAuth sign-in only on a transport-level 401 carrying `resource_metadata`, and then repeats the call. A 200 with an error inside is handed to the model as an answer. So the same endpoint serves both kinds of client: one that can keep a session signs in with the tools, and one that cannot is sent to OAuth and meets S7 |
| The comment to correct | The route's header, about lines 9 to 14, says the order "stops an unauthenticated caller from learning which tools exist". `contract/mcp.json` is in a public repository, so the names were never secret. Say what the order protects instead: the data |
| What `tools/list` answers with no token | S1 decides. Recommended: the three sign-in tools and the default toolsets, because most clients list tools once and never again |
| The session | Today a session row exists only for OAuth grants. A session that has signed in is bound to the token it was given, and stays signed in until it has been idle for the time S1 names or the token is revoked |
| Rate limit | Today the limit is keyed on the grant or the token (about 226 to 246). A request with no token is keyed on the caller address, with its own lower number |
| Catalogue | The three tools are outside the registry, like `search` and `fetch` (`packages/core/src/api/mcp/catalogue.ts`, about 503 to 508). `pnpm gen:contract`, commit `contract/mcp.json`, `pnpm check:contract` green |
| Also | Read `params.clientInfo` at `initialize` for every connection, token or grant, which is Q11 widened. If Q11 is merged first, this row only adds the connections Q11 did not cover |
| Tests | `apps/web/test/`: each of the four requests with no token. A protected tool with no token answers 401 with the header. End to end, the happy path of this release: a client that holds only the address signs up, the test approves from the outbox mail, and the same session creates an objective |
| AI off | Nothing here calls a model. The spec runs with no provider configured |

### S6. An invited person joins from their agent

| | |
|---|---|
| Branch | `feat/agent-join-by-invitation` |
| Today | `invitations.createPersonalLink` is a tool. The invited person can only use the link in a browser, where a cookie carries the token into sign-up (`packages/core/src/invitations/pending.ts`, about 21 to 41) |
| Change | When `start` is given an address with an open personal invitation, the request is a join. On approval the invitation is accepted in the same transaction as the account, through the code `invitations.acceptLink` already runs. The seat limit applies as it does on the web, and a full workspace tells both the invited person and the inviter by mail |
| The mail | The invitation mail gains one paragraph: how to join from an agent, and the instance address to give it |
| Tests first | An invited address joins and lands in the inviting workspace with the invitation's role and space. The same address with the invitation revoked gets what any uninvited address gets under the instance's policy |

### S7. The consent screen signs in by email

| | |
|---|---|
| Branch | `feat/consent-email-sign-in` |
| Why | A hosted chat client cannot send a header or keep a token. It can only do OAuth. Today that means a password, and for a new person the whole of sign-up and the welcome wizard, before consent. After this row it means an email address, a number, and consent |
| Change | `/oauth/authorize` with nobody signed in offers "Continue with your email", which starts the same request with its origin marked as the consent screen. A waiting page shows the number and polls. On approval the request issues no token of its own: it lets this one consent proceed, for a few minutes, and the consent screen issues the code as it does today |
| Keep | "Sign in with a password instead", for the people who have one, and for an instance that cannot send mail |
| Tests | An end-to-end spec: a signed-out visitor at `/oauth/authorize` with a registered client ends at the client's redirect address with a code, having typed an email address and a number and no password |

### S8. The first administrator of a fresh instance

| | |
|---|---|
| Branch | `feat/agent-claim-and-instance-settings` |
| Today | The claim is one HTTP request with the header `x-openokr-setup-code`, checked in `auth.ts` about 1365 to 1391. The wizard's last step is a server action, and so are the registration policy, the email confirmation mode, the instance name and the instance language (`apps/web/app/setup/account/actions.ts`, `apps/web/app/admin/general/registration-card.tsx`, `apps/web/app/admin/general/email-confirmation-actions.ts`, `apps/web/lib/instance-name-action.ts`, `apps/web/lib/instance-language-action.ts`) |
| Change, part 1 | `start` accepts the setup code on an unclaimed instance. The code proves control of the deployment, so no mail is needed, and the first account is created as it is today |
| Change, part 2 | The instance settings become registry actions with a required access level, so the screens, REST, the command line and the agent all call one thing. S1 says who may call them, which today is whoever the server actions allow |
| Stop and report if | The server actions disagree with each other about who may change an instance setting. That is a finding, not something to settle in code |
| Tests | The deployment scripts keep working unchanged. A new spec in the wizard project claims an instance through `/api/mcp` and sets the registration policy |

### S9. People find out

| | |
|---|---|
| Branch | `docs/agent-sign-up-guides` |
| `/agent-setup/prompt.md` | `apps/web/lib/agent-setup-prompt.ts`, about 58 to 252, assumes an account and tells the agent to ask the user to approve "in their browser". Lead with the path that needs neither. Keep OAuth and the token variant below it |
| Sign-up page | One block: "Sign up from your AI agent", with the sentence to paste. Hidden when the instance's settings refuse the agent path |
| Documentation | A page under `docs/` reachable from `docs/README.md`, or `pnpm check:docs` refuses it. `docs/api/reference.md` is generated, so `pnpm gen:docs` |
| Outside this repository | The commercial site's copy. Not a row here |

### T1. The agent is told what to do first

| | |
|---|---|
| Branch | `feat/workspace-setup-tool` |
| What is wrong | No `initialize` answer carries an `instructions` string (`packages/adapters/src/drivers/agent/mcp.ts`). `workspace.overview` describes a workspace and does not say that it is empty. An agent that connects to a new workspace has 63 tools and no first step |
| Change, part 1 | A read action, in `core`, that answers the checklist: workspace name and timezone, rhythm, the current cycle, the first objective a person wrote, the first key result, the first check-in, a second person, and on a cloud the plan. Each item is done or not, with the tool that does it. It reads what exists. It stores nothing, so there is no "skipped" state to keep |
| Change, part 2 | A short `instructions` string at `initialize`, generated like the catalogue so it cannot name a tool that does not exist: call the checklist first, check a draft with `goals.checkDraft` before creating an objective, never ask the person for a password |
| Rule keys | Any coaching sentence in the answers cites a rule key from `packages/method`, as every coaching message must |
| Tests first | A fresh workspace answers every item not done except the cycle. After the welcome wizard's writes, the items it covers are done |
| Contract | `pnpm gen:contract`, drift gate green |

### T2. A `setup` toolset in the default

| | |
|---|---|
| Branch | `feat/mcp-setup-toolset` |
| What is wrong | `DEFAULT_TOOLSETS` is `["core"]` (`packages/core/src/api/mcp/toolset-data.ts`). `workspace.rename`, `settings.updateWorkspaceGeneral`, `rhythm.update`, `invitations.createPersonalLink`, `practice.applyProfile`, `people.updateOwnProfile` and `workspace.finishOnboarding` are in `admin` or `facilitation`. A connection made by sign-up cannot have chosen `?toolsets=` in advance |
| Change | A seventh toolset, `setup`, holding those tools and T1's and T3's, offered by default beside `core`. Every one is permission-checked already, so a member who may not rename the workspace is refused as today |
| Tests | `packages/core/test/mcp-toolsets.test.ts`, the placement test that fails for an action in no toolset. Extend it for the new name |
| Documents, same change | `docs/design/mcp-toolsets.md`: the table of toolsets and the count of each |

### T3. The starting template is an action

| | |
|---|---|
| Branch | `refactor/template-as-action` |
| What is wrong | `apps/web/app/welcome/actions.ts`, about 174 to 190, calls `applyTemplate()` directly. No registry action exists, so REST, the command line and an agent cannot do what the wizard does |
| Change | One write action with a schema and an access level. The wizard calls it. It joins the `setup` toolset |
| Check first | That `applyTemplate()` writes through the Operation pipeline today. **If it does not, stop and report**: that is a hard-rule defect and wants its own row |
| Not this row | The sample company. `buildDemoWorkspace()` is also called directly (about 132 to 149). It stays that way until H3 decides what sample data is |

### T4. Billing, as links

| | |
|---|---|
| Branch | `feat/billing-links-for-agents` |
| Needs | N7 |
| Today | `packages/core/src/actions/billing.ts`, about line 4: "An agent does not spend somebody's money." All six actions carry `agentSurface: false` |
| Change | The read, `billing.summary`, comes onto the surface, and so do the three actions whose whole result is the address of a hosted payment page: `billing.startCheckout`, `billing.openPortal`, `billing.buyCredits`. The agent hands the person the address. The person pays on the payment provider's page. Nothing is spent by a tool call, so the sentence in the file stays true and is rewritten to say why |
| Stays off | `billing.changePlan`, `billing.settleEnded`, `workspace.changePlan` and `workspace.setLifecycle` |
| Self-hosted | No billing provider, so the tools answer as the screens do: there is nothing to pay |

### T5. Asking for more

| | |
|---|---|
| Branch | `feat/agent-scope-step-up` |
| Today | A connection is given its scopes once. The device login asks for `read` and `write` and never `destructive` (`packages/cli/src/run.ts`, about line 218) |
| Change | A sign-in request may name the scopes it wants. The default is `read` and `write`. Asking for `destructive` is shown on the approval page in its own sentence. A signed-in session that calls a tool above its scopes is told which scope it lacks, and for an OAuth client that is a 403 with `error="insufficient_scope"`, which is what makes a hosted client ask again |
| Read first | `docs/design/token-scope-ceiling.md` and `docs/design/irreversible-scope.md`. Nothing here may raise a ceiling either sets |

### H1 and H2. The two drops

| | |
|---|---|
| Branches | `chore/drop-kpi-shares`, `chore/drop-cycle-calibrations` |
| Designed in | `docs/design/kpi-access.md` (K13) and `docs/design/adaptable-practice.md` §3.1 ("0.12.0, recorded here, built there") |
| The count both designs ask for | On the hosted instance, 18 December 2026: `kpi_shares` 0 rows, `cycle_calibrations` 0 rows. Count again on the day the release is cut and put both numbers in the release notes |
| H2 also | `workflow.read` loses the `calibration` key, which has been always null since 0.11.0. A contract change: `pnpm gen:contract`, and the upgrade notes name it. The person export stops reading the table and the Drizzle definition goes |
| Rolling upgrade | 0.11.0 reads neither table outside the person export, which reads `cycle_calibrations`. Check that a 0.11 pod answering a person export during the upgrade fails cleanly, or say in the upgrade notes that it may |
| Run | `pnpm --filter @openokr/db test` and `pnpm db:lint` |

### H3. Removing sample data

| | |
|---|---|
| Needs | N9, then a design, then "design approved" |
| Evidence | An owner loaded the sample company, erased its people one at a time, and then closed the workspace. A second workspace loaded it and holds it still |
| The design must say | What counts as sample data and how a row is known to be sample, what happens to something a real person wrote on a sample objective, whether removal is one step or a choice, and what the audit trail records |

### H4

| Row | Where it is written |
|---|---|
| H4 | [release-0.11.1.md](release-0.11.1.md) §7. `packages/core/src/nudges/deliver.ts` about line 378 and `held.ts` about line 85. After Q3, which rewrites the same lines |

### H5. The built-in prompts

Two changes, each its own branch and commit.

| | Writing language | Drafting (B4) |
|---|---|---|
| Branch | `fix/ai-writing-language` | `feat/objective-draft-prompt` |
| Where | `withWritingLanguage` and `copilotMessages` in `packages/agents/src/drafter.ts` | The `draft.objective` text in `packages/core/src/ai/prompts.ts` |
| Baseline | 20 of 285 fixtures fail, every one because the reply is not in the language asked for. Worst in Indonesian and Malay | 14 of 30 requests pass. KR-1, the number of key results, fails 11 of them |
| Measure with | `pnpm ai:evaluate --provider openrouter --model openai/gpt-6-luna` | `pnpm ai:benchmark --provider openrouter --model openai/gpt-6-luna` |
| Reaches | Every workspace. The sentence is added to whichever prompt is sent | Every workspace that has not saved a version of its own |
| Aim | No language failure | 24 of 30, the 80% of the key result |

| | |
|---|---|
| Approval (B-Q3) | Each prompt change that reaches `main` needs Akmal's yes, written in its pull request before the merge. The merge itself is not that yes. Trials on a branch need no approval |
| The pull request shows | The old text, the new text, and the numbers before and after on the same model |
| Both baselines | [ai-live-runs-0.11.0.md](../report/ai-live-runs-0.11.0.md) |
| Must stay green | `pnpm ai:evaluate` against the mock, which the unit suite runs |
| Changeset | Patch for each |

### H6. The first check-in waits for the cycle

| | |
|---|---|
| Branch | `feat/first-check-in-when-running` |
| Approved text, METHOD.md §7.1 | "An objective's first check-in is counted from the day its cycle is running, not from the day it was written. A cycle is running once it has started and the objective's set is published (§2.2) or, where nobody publishes it, once the team publication window (§11) has closed. An objective written after that, or outside any cycle, is counted from the day it is written. *Source:* OpenOKR default." Akmal, 23 December 2026. It goes after the paragraph that begins "A check-in may be posted on any day" |
| Do not use the cycle's status | A cycle turns `active` only when somebody publishes it (`packages/core/src/cycles/service.ts` and `generation.ts`). One nobody publishes stays `planning` all quarter, so a rule read from the status would stop its check-ins for good |
| Design first | `docs/design/cadence-engine.md` §3 and the table in §8. Then stop for "design approved" |
| Starting point | No new sweep. When the objective is written in an unpublished cycle, count from the later of today and the last day of the window, which `planningWindow` in `packages/method/src/policy.ts` already works out. When the set is published, count again for its objectives that have no published check-in, from the later of that day and the cycle's first day |
| The design must answer | The company set, which is published on its own first (`companyPublishedAt`). Every caller of `stampFirstDue`, so that a reopened, carried or re-paced objective is not brought forward. The case where the only check-in is deleted. An objective moved to another cycle. A cycle whose dates change. Objectives that already have a due date at the upgrade (recommended: leave them) |
| Tests first | Given a cycle that starts in three weeks, when an objective is written, then nothing is due before it starts. Given an unpublished cycle on its second day, then the first check-in is the first anchor day after the window closes. Given it is then published on day five, then it is the first anchor day after day five. Given a cycle in its sixth week that nobody published, then it is the next anchor day, as today |
| Run | `pnpm method:check` as well as the local tier |

### Q12. The duplicate reminders already written

| | |
|---|---|
| Branch | `fix/duplicate-reminders-read` |
| Decided | The second half of D6, 23 December 2026 |
| Design first | A short section in `docs/design/agents.md`, then "design approved" |
| Change | A script for the data-change runner. Among unread inbox items that a nudge made (`nudge_id` is set), for one recipient and one subject, the newest stays unread and the rest are marked read. Mentions, comments and every other item are left alone |
| After | Q3 and Q10, so no new duplicates arrive behind it |
| The design must say | How it opens each workspace under its own tenant setting, as data change 0038 does. That it writes no activity row, so Q9 does not read it as somebody being active. Its batches, and that a second run changes nothing |
| Ask first | Marking read the newest item too, where the objective has since been checked in or closed. The decision keeps the newest for every subject |

## 5. Starting point for the design in S1

Not the design. What the review found a design has to hold, so S1 starts from it and not from nothing.

### 5.1 The sequence

| Step | Who | What happens |
|---|---|---|
| 1 | Agent | `initialize` with no token. The answer carries the `instructions` and a session |
| 2 | Agent | Asks the person for their email address, and for a new workspace their name and what to call it. Never for a password or a code |
| 3 | Agent | Calls the start tool |
| 4 | Server | Checks the limits. Decides privately which case this is. Stores hashes. Queues one mail. Answers the same shape whatever the address: a request id, a two-digit number, when it expires, how often to ask |
| 5 | Agent | Tells the person the number |
| 6 | Person | Opens the mail, opens the link, reads what is being asked, enters the number, approves |
| 7 | Agent | Asks for the status from the same session. The first answer after approval creates or finds the account, mints the token, signs the session in, and shows the token once |
| 8 | Agent | Calls the checklist |

### 5.2 The cases, decided on the server and never told to the agent before approval

| The address | Registration policy | Result on approval |
|---|---|---|
| Has no account | Admits it | A new account and a new workspace, by the same hook as the web |
| Has no account, has an open personal invitation | Any | Joins the inviting workspace |
| Has an account | Any | Signs in. A person in several workspaces chooses one on the approval page |
| Has no account | Refuses it | No request is approvable. The person, not the agent, is told why, by mail |
| Suspended, or a member with nobody behind them | Any | The same |
| Anything, with the setup code, on an unclaimed instance | Not yet set | The first account. No mail |

### 5.3 What keeps it safe

| Control | Why |
|---|---|
| The same answer for every address | The start tool must not say whether an address has an account |
| The number travels from the agent to the person, and the secret stays in the mailbox | A code read aloud to an agent passes through a model and a transcript, and a person can be talked into reading one out. Nothing the person types on the approval page is useful to anybody else |
| The person enters the number and does not pick it from a short list | With three buttons, a careless tap approves a stranger's request one time in three |
| Only the session that started a request may complete it | A request id seen elsewhere is useless |
| One use, a short life, hashes at rest | As the device login and the OAuth codes already are |
| A GET changes nothing | Mail scanners open links |
| Limits by caller address, by mail address, by session, and for the whole instance by hour | The start tool sends mail to an address its caller chose. There is no captcha, by an earlier decision, because an air-gapped instance cannot load one |
| The registration policy is the only rule about who may have an account | One rule, read by both paths. `invite_only` and `company_domains` mean on the agent path what they mean on the web |
| The token is an ordinary agent token | It appears in Your account > Connections and Admin > Connections, and is revoked there, with the tools that already exist |
| The mint is the person's approval | "A token-authenticated caller cannot administer tokens" stays true |

### 5.4 What the design must decide

| Question | Recommended |
|---|---|
| New columns on `device_authorisations`, or a table | Decide after reading both shapes. The device login is the same flow with a different proof |
| How long a link lives, and how long an approved request waits to be collected | 15 minutes each |
| The limits and their setting keys | Start from: 5 requests an hour for one caller address, 3 open for one mail address, 3 open for one session, and an hourly ceiling on new workspaces for the instance |
| How long a signed-in session lasts idle | 24 hours |
| The token's life | A year, or 90 days unused, whichever comes first |
| What `tools/list` shows with no token | The sign-in tools and the default toolsets |
| The instance without mail | N6 |
| Whether a workspace may turn agent connections off, and what a request for it answers | Find out whether such a switch exists today before proposing one |
| Who may change an instance setting through an action | What the server actions enforce today, written down once |
| What the instance audit chain records | Start, approve, refuse, complete, with no mail address in clear text in any log line |

### 5.5 What still needs a browser afterwards

| Thing | Why |
|---|---|
| The approval page | It is opened from the mail, on any device, and is the proof. It is not the product. N2 offers the alternative |
| Paying | A card is entered on the payment provider's page |
| A password, a passkey, a second factor | Only wanted by somebody who wants the browser |
| SSO and directory sync, webhooks, the operator console | Off the agent surface on purpose. Not this release |

## 6. Decisions for Akmal

### 6.1 Answered

Answered by Akmal on 18 December 2026: every row as recommended.

| # | Context | Question | Options | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|---|---|
| N1 | AI-NATIVE-PLAN §8, `hosting-profiles.md` and `agent-surface.md` all say an agent connects as somebody who already has an account, and that an agent cannot create a workspace. PLAN.md says an agent can be granted anything a human can. This is an AI-NATIVE-PLAN decision, so it is yours | May a person create their account and their first workspace through their own agent, and sign in to an existing one the same way? | a) Yes to both. b) Sign-in and joining only, no new workspaces. c) No | **a)**. The person is the same person, proving the same mailbox. The registration policy still decides who may have an account | Every S row | As recommended, 18 December 2026 |
| N2 | The person has to prove the mailbox is theirs. Two ways are known. In the first they open a link from the mail and enter a number their agent is showing. In the second the mail holds a six-digit code they read to the agent. The second needs no page at all. The first keeps the secret away from the agent | Which proof? | a) The link and the number. b) The typed code. c) Both, chosen by an instance setting | **a)**. A code passes through the model and its transcript, and people can be talked into reading one out. The page is one tap from the mail and is not the product | S1, S4 | As recommended, 18 December 2026 |
| N3 | On the approval page the person can be shown three numbers to pick from, or one field to type two digits into | Pick or type? | a) Type. b) Pick from three | **a)**. A random tap on three buttons approves a stranger's request one time in three. A typed number does not | S4 | As recommended, 18 December 2026 |
| N4 | An approved request has to leave the agent holding something | What does approval grant? | a) The session is signed in, and an agent token is shown once so the agent can connect again later. Scopes `read` and `write` unless more was asked for and shown. b) The session only, so every new conversation is a new mail | **a)** | S3, S5 | As recommended, 18 December 2026 |
| N5 | An instance needs a way to say no | Is the agent path on by default, and where is the switch? | a) On wherever the registration policy admits the address, with one instance setting to turn it off. b) Off until an administrator turns it on. c) On for a cloud, off for self-hosted | **a)**. The registration policy already says who may have an account. A second rule with a different default surprises people. A fresh self-hosted instance is `auto`, which is invitation-only once claimed, so it is closed to strangers already | S1, S3 | As recommended, 18 December 2026 |
| N6 | The proof is a mail. A self-hosted instance may have no mail transport | What can an agent do there? | a) Claim with the setup code, and join with an invitation's own token, which the inviter's agent can read out. Nothing else: an existing member connects through OAuth or the device page as today. b) Refuse the agent path entirely without mail | **a)** | S6, S8 | As recommended, 18 December 2026 |
| N7 | `billing.ts` says "An agent does not spend somebody's money", and all six billing actions are off the agent surface. Three of them only return the address of a hosted payment page | May an agent read the plan and hand the person the payment link? | a) Yes: `billing.summary` and the three link actions. b) The read only. c) Neither | **a)**. Nothing is spent by the call. Without it "from your agent" ends at the first invoice | T4 | As recommended, 18 December 2026 |
| N8 | The sign-up form shows a line of terms with links when the instance has them. Nothing records that anybody accepted, on any path | What does the approval page do? | a) Shows the same line, records nothing, as the web does. b) Shows it and records the time of acceptance on the account, on both paths. c) Nothing | **a)** for this release, and b) is worth asking whoever advises on the terms. It adds a column, so it is a migration | S4 | As recommended, 18 December 2026 |
| N9 | Sample data cannot be removed. One owner erased the sample people by hand and closed the workspace | Build removal in this release? | a) Yes, design first. b) Stop offering the sample company until removal exists. c) Leave | **a)**. If the design runs long, do b) in the meantime: it is one step of the wizard | H3 | As recommended, 18 December 2026 |
| N10 | D7 of the 0.11.1 plan: the first check-in is due from the day an objective is created, whatever the cycle's phase | Should the first due date wait for the cycle to be running? | a) Yes, with a METHOD.md change. b) Leave | **a)**. It is practice, so it needs your sentence for METHOD.md §7.1 before anybody touches the cadence engine | H6 | As recommended, 18 December 2026 |
| N11 | The 0.11.0 plan also held two larger items for 0.12.0: the KPI tree edit panel on S-18, and workspace archives over 512 MB | Do they stay in this release? | a) Both move to 0.13.0. b) Both stay. c) Name one | **a)**. Nothing in the reading asks for either, and each is a week or more | Scope | As recommended, 18 December 2026 |

### 6.2 Answered on 23 December 2026, carried from the 0.11.1 plan

The full context of each is in [release-0.11.1.md](release-0.11.1.md) §4. D7 of that plan is N10 above. Where an answer carries a condition, the condition is already written into the row that builds it.

| # | Question | Recommended | Blocks | Akmal's answer |
|---|---|---|---|---|
| D1 | May an operation that changed nothing record nothing, as a stated rule in `operation-pipeline.md`? | **a) Yes.** An audit trail that is 99% "nothing happened" is harder to read, not safer, and it can never be pruned | Q1, Q4, W3 | **Yes, with a condition.** An operation that records nothing says so with a marker. Today one that forgot its audit row looks the same as one that changed nothing |
| D2 | Record a suppressed nudge once in the deduplication window for each reason, and make one inbox item for each subject? | **a) Yes.** It is what "one nudge per subject per member per day" already says | Q3, and H4 after it | **Yes** |
| D3 | Only a human or guest member with an account receives a nudge? | **a) Yes.** A placeholder has nobody to read it | Q7 | **Yes** |
| D4 | Should an escalation step count only when it reaches somebody new? | **a) Yes.** METHOD.md's days and steps do not change, only who a step is recorded for | Q8 | **Yes, changed.** The check-in ladder only, and the owner's own steps stay, so a late check-in stops at step 2, "overdue". Held at step 1 it would say "due today" eight days late |
| D5 | Hold mail and chat for a member with no activity for some days? | **a) After 14 days**, every channel but the inbox, until they do anything. A new METHOD.md §11 threshold | Q9 | **Yes, changed.** 14 days or two check-in periods, whichever is longer, because a person on a monthly rhythm would otherwise be held while on time. The weekly digest is not held |
| D6 | May publishing a check-in settle its reminders? And may a data change mark the existing duplicate unread items read, keeping the newest for each subject? | **a) Yes to both.** The data change touches stored user data, so it also needs a short design | Q10, and the follow-up to Q3 | **Yes to both, changed.** Publishing settles reminders only when it answers the period that was due. It settles "Your check-ins this week" too. Q9 no longer counts a read item as activity, or settling would make people who left look active |
| W-Q1 | A key result's confidence slider left untouched is posted as 0.5 and written on publish (W4). Should an untouched slider record nothing, so the key result keeps its last confidence? | **a) Record nothing when untouched.** 0.5 reads as a judgement nobody made | A row after W5 | **Yes, widened** to the objective's own dial. Row W7 |

### 6.3 The other answers of 23 December 2026

| # | Question | Akmal's answer |
|---|---|---|
| H6 | The sentence for METHOD.md §7.1 | Approved. The text is in section 4, H6 |
| D5, METHOD.md | The text for METHOD.md §7.4 and §11 | Approved. The text is in [agents.md](../design/agents.md) §15.3 |
| B-Q3 (0.11.0 plan) | Does each change to a built-in prompt need Akmal's approval? | **Yes, each one that reaches `main`**, with the scores before and after. Trials on a branch need none |
| B-Q5 (0.11.0 plan) | Does B4 change the built-in prompt or only OKRGoal's own? | **The built-in prompt**, as a normal change |
| W6 | Build a purge for spent and expired device logins? | **Yes**, hourly, after a short design |

## 7. Suggested order

Written before the build. Steps 1, 6, 8, 9 and 10 are done, and W2, T3 and H3 of steps 7 and 11. What is left, and its order, is in section 0.

| Step | Rows | Note |
|---|---|---|
| 1 | Q2, Q5, Q6, Q11, then W1 | No decision needed. One at a time, each its own branch and commit |
| 2 | D1 to D6 | Akmal. N1 to N11 are done |
| 3 | Q1 with W3, then Q3, then H4 | Q3 is the larger. H4 follows it on the same lines |
| 4 | Q4 | After Q2 and Q3 are merged |
| 5 | Q7, Q8, Q10 | As their answers arrive |
| 6 | S1, with W4, T1, T2, H1 and H2 beside it | S1 is the design. Then stop for "design approved". The others need no decision |
| 7 | Q9, W2, T3 | Q9 is design, approval, then code. While the S1 design is read |
| 8 | S2, S3, S4, S5 | In that order. S5's end-to-end spec is the happy path of the second half |
| 9 | S6, S7, T5 | Each stands on S5 |
| 10 | S8, T4, S9 | |
| 11 | H3, H5, H6 | As their answers arrive. None holds the release |
| 12 | Section 8 checks, then the release | Akmal merges and tags |

Steps 1 to 5 are the whole of what 0.11.1 would have been, apart from Q9. They are a few days of work and need nothing from the second half.

There are two places to cut early.

| Cut after | What ships | What follows |
|---|---|---|
| Step 5 | A quiet workspace and the sign-in repair. It can be tagged 0.11.1 after all, because every changeset in it is a patch | The agent half, as 0.12.0 |
| Step 8 | Both halves. A person can sign up and work from an agent that keeps a session or a token | Hosted chat clients (S7), invited people (S6) and a fresh instance (S8), in 0.12.1 |

## 8. Checks before the release

Run on 23 December 2026. The results, the counts and the findings are in [release-checks-0.12.0.md](../report/release-checks-0.12.0.md). Not done: the hosted chat client, a real chat provider, and the Champion's draft, which needs an AI provider.

| Check | How |
|---|---|
| An idle workspace is quiet | Start a fresh instance, run `pnpm db:seed --quarter`, sign nobody in, leave the server and the scheduler running for two hours. Count the seeded workspace's audit rows of those two hours by action. Expect none from `notifications.drainBatches`, the three sweeps or a scheduled `agents.runChampion`, apart from runs that did something. Put the counts in the release pull request |
| The Champion still works | In the same instance let one check-in fall due. Expect one draft, one proposal, one reminder, one inbox item. Publish the check-in. Expect the reminder acted and the item read (Q10) |
| An agent-made workspace is quiet too | Sign up through an agent, write nothing, and leave it for two hours. The same counts as the first check |
| F5, carried from 0.11.0 | Account mail and notification mail in a language other than English, one chat template, and the account export and workspace archive through the background worker. With the relay and the worker on. Record each result in `docs/report/` |
| From an address to an objective | With a real agent that holds only the instance address: paste the sentence from the sign-up page, give an email address, approve from the mail, and ask it to write one objective with two key results. Record what the person was asked for. Expect: an email address, a name, a number. Nothing else |
| The same through a hosted chat client | Add the instance as a connector, with no account. Expect the consent screen to ask for an email address and no password, and the first tool call to be repeated by the client after consent |
| An invited person | Invite a second address from the first agent. Join from a second agent with that address alone |
| A fresh self-hosted instance | `sh deploy/docker/smoke-test.sh` still passes unchanged. Then claim a second fresh instance through `/api/mcp` with the setup code and no mail transport |
| Closed doors stay closed | With `invite_only`: an uninvited address gets no approvable request and the agent's answer is the same as for an invited one. With the instance setting off: the sign-in tools are still listed, and a start is refused with the same sentence for every address (decision D9 in [agent-sign-up.md](../design/agent-sign-up.md); this row said "not listed" until 28 December) |
| Nothing leaks | Call the start tool for an address with an account and one without, a hundred times each. The answers have the same shape and the same range of times |
| A slow rhythm is not held (Q9) | A member whose objectives are checked in monthly, last active 25 days ago, still gets their mail. A member on a weekly rhythm, last active 15 days ago, does not |
| AI off | All of the above with no provider configured |
| The limits | The sixth request in an hour from one caller address is refused, and the refusal does not say why in a way that names the address |
| Air gap | `pnpm check:air-gap`. The approval page loads nothing from another host |
| Upgrade notes | `docs/runbooks/upgrade.md` gets "0.11 to 0.12.0": the housekeeping rows already written stay, a scheduled run with nothing to do answers `runId: null` (Q4), the two dropped tables, the `calibration` key, the new settings and their defaults, and that the agent path follows the registration policy the instance already has. When they are built, also: who mail and chat are held for and how to turn it off (Q9), when a first check-in is due (H6), and the duplicate reminders marked read (Q12) |
| Full suites | CI |

## 9. Not in this release

| Item | Why, and where it is recorded |
|---|---|
| Deleting the no-op rows already written | Audit rows cannot be deleted, by design. Q5 hides the activity rows from the feed. Not worth a data change |
| "No address" recorded as a send | A new suppression reason is a migration. See Q7 in [release-0.11.1.md](release-0.11.1.md) |
| okri.io import (O2 to O4) and the Malay wording (F9) | Wait on people outside this plan |
| The KPI tree edit panel on S-18, and archives over 512 MB | N11. Both L. 0.13.0 |
| What a new owner meets in the browser after the welcome wizard | Still the largest thing the reading shows, and still wants a product brief from the release owner before it has rows ([release-0.11.1.md](release-0.11.1.md) §7). This release answers it for somebody with an agent, and repairs the check-in composer for somebody without |
| A token minted by a token, in any form | TECHNICAL-PLAN, about line 642. Unchanged |
| Changing a plan from an agent | `billing.changePlan` and `workspace.changePlan` stay off the agent surface. T4 hands over a link and nothing more |
| Password, passkey, second factor, email change and account deletion as tools | Each is an account matter Better Auth owns. A person who signed up from an agent has no use for the first three, and the other two can wait for somebody to ask |
| SSO, directory sync, webhooks and the operator console as tools | Off the agent surface by earlier decisions (`mcp-toolsets.md`). Nothing in the reading asks for them |
| A captcha on any path | Refused before, for air-gapped installs (`email-verification.md`, `account-lockout.md`). The limits in section 5.3 stand in for it |
| Signing up from the `okr` command line | The device login already covers a terminal, and W2 completes it. A terminal sign-up can use the same service later |
| Recording acceptance of terms | N8 b), if the answer is yes, is a migration and its own row |
| The sample company as a registry action | Waits for H3 to say what sample data is |
| The commercial site | Another repository |

### Follow-ups found while building (21 December 2026, not yet rows)

| Found in | What | Why it waits |
|---|---|---|
| S7 | The consent-screen sign-in is audited with channel `oauth`, not `mcp` | A naming choice for Akmal |
| Q8 | An objective with no space never reaches its cycle's sponsor, even where the workspace puts the sponsor in the ladder. `memberForRole` in `packages/core/src/nudges/service.ts` returns before it reads the cycle | The fix changes who receives messages. Moved to 0.13.0, row H5 |
| S1-Q4 | If the first workspace is deleted, nobody may change instance settings from the screen | Fails closed on purpose; a recovery path is a product decision |

