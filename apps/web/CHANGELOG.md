# @openokr/web

## 0.12.0

### Minor Changes

- [#269](https://github.com/open-okr/open-okr/pull/269) [`dd66314`](https://github.com/open-okr/open-okr/commit/dd663140907f9cb46f2b0e23ca5db6b9c5586a8b) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `cycle_calibrations` table is dropped (migration 0177). `workflow.read` no longer returns the `calibration` key, which has been `null` since 0.11.0. The person export no longer lists calibration notes, and phase 6 of the cycle screen no longer has a branch for a recorded calibration.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`feb6e41`](https://github.com/open-okr/open-okr/commit/feb6e4148f5865e7a112c86af2ac8cc284ff960d) Thanks [@agungksidik](https://github.com/agungksidik)! - The sample company can be removed. A workspace that loaded it from the setup wizard sees a Sample company card on Admin, General, with a preview of what goes, what people wrote on sample rows that goes with it, and what is kept. Removing it soft-deletes the sample people, spaces, goals, KPIs and sessions in one step and writes one audit row. Real goals are kept, and so is a sample space that holds a real goal, KPI, task, initiative or session; a pointer they held to a sample row is cleared or passed to the person removing it. Migration 0180 adds the sample ledger, and a data change records the sample in workspaces that loaded it before this release, from their audit trail.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`05f97a7`](https://github.com/open-okr/open-okr/commit/05f97a70144a5a5d192882d29b959d311d317971) Thanks [@agungksidik](https://github.com/agungksidik)! - Migration 0178 adds the record an AI agent's sign-in request lives in, `agent_sign_in_requests`, with its row-level security policy. An MCP session may now be bound to an agent token instead of an OAuth grant, and a token may expire after a number of days unused. Every existing session and token keeps its meaning.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462) Thanks [@agungksidik](https://github.com/agungksidik)! - The request service behind signing up and signing in from an AI agent: start, status, cancel and the approval decision, with the mail through the outbox, the instance audit rows, and twelve new instance settings under `auth.agentSignIn` with working defaults (on, a 15-minute link, 5 starts per caller an hour, 3 open per address and per session, 20 new workspaces an hour). A scheduled job removes finished requests every hour.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462) Thanks [@agungksidik](https://github.com/agungksidik)! - An approved agent sign-in now completes on the agent's next poll: the account is made through Better Auth (verified, with no password given), its workspace is made by the same sign-up hook the web uses, and an agent token is minted for a year that stops working after 90 days unused. A token minted before this release never expires for being unused.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`d4fa4cb`](https://github.com/open-okr/open-okr/commit/d4fa4cb3b2796ce07a87bdf42f43f9bb7fb3d483) Thanks [@agungksidik](https://github.com/agungksidik)! - A public approval page at `/agent-approval` (S-52): a person opens it from the mail their AI agent caused, sees which agent asked, when, for which address and what it will be able to do, and approves by typing the two-digit number the agent shows. "This was not me" refuses. A second factor or single sign-on is explained with no Approve button. The page signs nobody in, sends no referrer and is not cached or indexed.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`7780c95`](https://github.com/open-okr/open-okr/commit/7780c95518089643561de6cd8c9609753587a8e2) Thanks [@agungksidik](https://github.com/agungksidik)! - An AI agent that holds only a person's email address can now sign them in at `/api/mcp?signin=email`. With no token, that address answers `initialize`, `ping`, the lists and three tools, `account.startSignIn`, `account.signInStatus` and `account.cancelSignIn`; every other request is refused with the same 401 as before. Once the person approves from the mail, the same session works with no `Authorization` header, through the agent token the sign-in minted, and is refused as soon as that token is revoked or the session sits idle for `auth.agentSignIn.sessionIdleHours`. Plain `/api/mcp` still refuses every request without a token, and its 401 now names the sign-in address. An agent token's `initialize` now opens a recorded session too, with the client's name and version, and session ids are signed so one the server did not issue is refused.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`26d4165`](https://github.com/open-okr/open-okr/commit/26d41655399ebbe3e8b31da0db15a6bc937c9ccf) Thanks [@agungksidik](https://github.com/agungksidik)! - The OAuth consent screen signs a visitor in by email. At `/oauth/authorize` with nobody signed in, "Continue with your email" asks only for an address: the approval mail's link and the number the waiting page shows approve the request, and the waiting page then sends the browser to the client's redirect with an authorisation code. No password is typed and no browser session is created. "Sign in with a password instead" stays below it, and an instance that cannot send mail, or that takes no sign-ins from agents, sends the visitor to sign in as before. A sign-up that waits for its confirmation mail now returns to the page it started from once the address is confirmed.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`1664f1f`](https://github.com/open-okr/open-okr/commit/1664f1fdb2ae9bb27c7af39caf2e60fe11c33863) Thanks [@agungksidik](https://github.com/agungksidik)! - The agent setup instructions at `/agent-setup/prompt.md` lead with the email sign-in address, `/api/mcp?signin=email`, while agent sign-in is on. The sign-up page links to them under "Sign up from your AI agent". The documentation covers signing up from an agent and the `auth.agentSignIn` setting.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`5a5eff9`](https://github.com/open-okr/open-okr/commit/5a5eff9de4786dedfc6b05a70241fc2fd4e10cdc) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent connected to a new workspace is told what to do first. A new read tool, `workspace.setupChecklist`, lists what is left to set up (name and time zone, rhythm, cycle, first objective, first key result, first check-in, a second person, and the plan on a cloud) with the tool that does each step. It stores nothing. The agent server can also send an `instructions` string at `initialize`, built from the tools the connection is offered.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`36ad5a7`](https://github.com/open-okr/open-okr/commit/36ad5a7d61b5f8d498227fb3ed5e25afe13f2df0) Thanks [@agungksidik](https://github.com/agungksidik)! - A seventh MCP toolset, `setup`, is offered by default beside `core`. It holds the first-day tools: `workspace.rename`, `settings.updateWorkspaceGeneral`, `rhythm.update`, `invitations.createPersonalLink`, `practice.applyProfile`, `people.updateOwnProfile`, `workspace.finishOnboarding`, `workspace.setupChecklist` and `workspace.applyStartingTemplate`. A connection that names no toolset now sees 72 tools instead of 63. Naming `?toolsets=` still replaces the default.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`7a5e9a8`](https://github.com/open-okr/open-okr/commit/7a5e9a8f1134ea9d8fc1bf892571d9c01a17f25c) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent can read the plan and hand over the payment address. `billing.summary`, `billing.startCheckout`, `billing.openPortal` and `billing.buyCredits` are on the agent surface, in the `setup` toolset. They return only the address of a page the payment provider hosts, so a call spends nothing. Changing a plan stays off the surface.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`82dc6a1`](https://github.com/open-okr/open-okr/commit/82dc6a1a32f16b7fc16c8febf4bc8ca0e9c3064b) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent signed in with an agent token can ask for more scope for a while. A session bound to an agent token that calls a tool above its scopes is told which scope it lacks and to call `account.startSignIn` with the wider scopes. The person gets a mail at the account's own address and approves on the same page as a sign-in. That one session then holds the approved scopes for `auth.agentSignIn.stepUpMinutes` (60 by default); the token itself never changes. Such a session also lists the tools it would need to ask for, each description beginning "Needs your approval first.". An OAuth grant calling a tool above its scopes now gets HTTP 403 with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…"`, so a hosted client asks again. Admin, Agent connections shows "May delete until HH:MM" on an agent token whose session stepped up, and ending the connection ends it. `account.startSignIn` no longer requires `email` in its schema; signing in still needs it.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`b5348ee`](https://github.com/open-okr/open-okr/commit/b5348ee9592edfbe8d853425c80fcc26a2b4da8f) Thanks [@agungksidik](https://github.com/agungksidik)! - `okr login --url <instance> --mcp` now gets an agent token for `okr mcp` from the same browser approval as the script token, so nobody copies one by hand. The approval page names each kind of token being asked for, and the audit row names them too. A plain `okr login`, and every older `okr`, still receives a script token alone (migration 0179).

### Patch Changes

- [#276](https://github.com/open-okr/open-okr/pull/276) [`be3adf2`](https://github.com/open-okr/open-okr/commit/be3adf29f030c177a526aad01f218e75fe4376ce) Thanks [@agungksidik](https://github.com/agungksidik)! - Mails about your own account are written in your language: confirming your address, changing your sign-in email, and deleting your account. They were always written in the instance's default language. A confirmation mail follows the page you signed up on. English is used when no language is known.

- [#279](https://github.com/open-okr/open-okr/pull/279) [`c6ef29e`](https://github.com/open-okr/open-okr/commit/c6ef29e0c0b69dd532b1fe16059af10a2335480c) Thanks [@agungksidik](https://github.com/agungksidik)! - A mail about an AI agent sign-in that has nothing to approve, such as one to an address that was not invited, no longer has the subject "Approve your AI agent". It says "About a sign-in request on" your instance instead, in every language.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`cc5cf02`](https://github.com/open-okr/open-okr/commit/cc5cf029b3281666a9059864dc5da295bd79b171) Thanks [@agungksidik](https://github.com/agungksidik)! - A wrong password when deleting your account, or when changing your password, now says "That password was not right." instead of showing a server error. The check no longer depends on which copy of the error class the build bundled.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`30cf927`](https://github.com/open-okr/open-okr/commit/30cf927fa201b145adc94526ad9603a25781104e) Thanks [@agungksidik](https://github.com/agungksidik)! - Expired cache rows are deleted every hour. They were skipped on every read and never removed, so the rate limit counters of every address that ever called stayed in the database.

- [#279](https://github.com/open-okr/open-okr/pull/279) [`49c3e43`](https://github.com/open-okr/open-okr/commit/49c3e43f5096b445cb647e1980bd00e642e27787) Thanks [@agungksidik](https://github.com/agungksidik)! - With AI on, the OKR Champion no longer drafts a check-in for an overdue objective whose owner has no account. Nobody could receive the draft, so it was thrown away and paid for again every hour. A Champion run's log now counts only the proposals that run made, not the ones already waiting.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`d00031b`](https://github.com/open-okr/open-okr/commit/d00031b1c519aa89b1b1cafdf80ce85eb9f738da) Thanks [@agungksidik](https://github.com/agungksidik)! - Grouped notifications go by the channel each person chose. They always went by mail. "In the product only" now sends nothing, and Slack, Teams, Telegram and WhatsApp receive the list there. A chat account that cannot be reached falls back to the person's main channel and then to mail, and so does WhatsApp outside its 24-hour window.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`6a53cb1`](https://github.com/open-okr/open-okr/commit/6a53cb17ae309aabc592035a79d633b44a8be7d0) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `kpi_shares` table is dropped (migration 0176). KPI shares have lived in access bindings tagged `share` since 0.10.0, and nothing has read the table since 0.11.0.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`ad02508`](https://github.com/open-okr/open-okr/commit/ad025080ee09d7a71aac79610137f59a4dc86d60) Thanks [@agungksidik](https://github.com/agungksidik)! - A reminder in the inbox says which kind it is. Sessions have their own label and filter, and blocker, KPI and cycle reminders are filed as reminders. They no longer sit under check-ins, whose label now reads "Check-in" rather than "Reminder". A data change files the reminders already in the inbox the same way.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`da36120`](https://github.com/open-okr/open-okr/commit/da36120c586a4379c5f63c3600649ac1db0b749a) Thanks [@agungksidik](https://github.com/agungksidik)! - An objective's first check-in now waits for its cycle to be running: the cycle has started and the set is published, or the team publication window has closed. An objective written weeks before its cycle is no longer overdue when the cycle begins. Publishing a set inside the window counts again for its objectives that have no check-in. After the first check-in nothing changes.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`24f0464`](https://github.com/open-okr/open-okr/commit/24f0464ac17dd100bd2a8725e93990317b986334) Thanks [@agungksidik](https://github.com/agungksidik)! - A mention is mailed at once when the person's settings say "immediate", which is the default. The inbox item was always written, but no mail followed. Somebody mentioned once is now told about later comments on the same subject as a watcher, not as mentioned again. Mentions written before this release are not mailed afterwards.

- [#270](https://github.com/open-okr/open-okr/pull/270) [`24fb46e`](https://github.com/open-okr/open-okr/commit/24fb46e06f82d77e194be348945628c59aae33b8) Thanks [@dependabot](https://github.com/apps/dependabot)! - Next.js moves from 16.5.1 to 16.5.3, which brings the security fixes published with 16.5.2.

- [#277](https://github.com/open-okr/open-okr/pull/277) [`22cff66`](https://github.com/open-okr/open-okr/commit/22cff6629c1e48da2552aa3f9c23acb008f1441d) Thanks [@agungksidik](https://github.com/agungksidik)! - Objectives drafted by AI pass the quality checks more often: an outcome without figures, two to five key results, and effects instead of activities. A long draft is no longer cut off and lost. A workspace with its own version of the prompt keeps it.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`7502d49`](https://github.com/open-okr/open-okr/commit/7502d4985a2c02272ad5db9329f8c8e96303f11d) Thanks [@agungksidik](https://github.com/agungksidik)! - The "your password was changed" mail is written in the person's language. After a reset it follows the page the password was reset on. It was always written in the instance's default language.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`6139d07`](https://github.com/open-okr/open-okr/commit/6139d0788d546633688c44ab31ff40f8f016c3bc) Thanks [@agungksidik](https://github.com/agungksidik)! - An instance stops recording sweeps that did nothing: notification digest drains, blob sweeps, channel log sweeps and agent tool call sweeps. Reopening a check-in draft records nothing either. Rows already written stay.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`1015e65`](https://github.com/open-okr/open-okr/commit/1015e65774459a12c6d9d401115f124f40802a02) Thanks [@agungksidik](https://github.com/agungksidik)! - Publishing the check-in that a period owed now settles its reminders. The reminders about that objective are recorded as acted on and their inbox items are marked read, for everyone who received one. An extra update before the period, or an edit of a published check-in, changes neither.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`48a09bc`](https://github.com/open-okr/open-okr/commit/48a09bc13f7264badcdcc1ba0024e2464051bd35) Thanks [@agungksidik](https://github.com/agungksidik)! - The MCP session now records the client name and version an agent sends in its initialize request, so the admin screen shows which client connected.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`330ec1d`](https://github.com/open-okr/open-okr/commit/330ec1d17fbd4b5904fdf5fd2e04ed5e01e056e9) Thanks [@agungksidik](https://github.com/agungksidik)! - An upgrade marks older duplicate reminders in the inbox as read, keeping the newest one unread for each person, subject and kind of rule. Nothing is deleted. Mentions, comments and snoozed items are left as they are.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`f69b85e`](https://github.com/open-okr/open-okr/commit/f69b85ed083627e73236a4e49b491d462fde8290) Thanks [@agungksidik](https://github.com/agungksidik)! - The Champion drafts a check-in once for each due date. Before, an objective that stayed overdue made one paid model call every hour and discarded the result. A pending draft is reused, and a draft somebody dismissed is not drafted again for that due date.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`62a7757`](https://github.com/open-okr/open-okr/commit/62a77571f86f3110a2f5916ae6ca95b880fd0e3c) Thanks [@agungksidik](https://github.com/agungksidik)! - A held reminder is recorded once. Before, a member past the weekly ceiling gained a held row and an inbox item on every hourly run. Now there is one row in each deduplication window, more only when the escalation step rises, and no second inbox item while an unread one for the same subject exists.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`f7c0186`](https://github.com/open-okr/open-okr/commit/f7c01868df0d872da1de5ad10d132acb3fe3122a) Thanks [@agungksidik](https://github.com/agungksidik)! - A scheduled Champion or Coach run that did nothing no longer records a run, activity, audit or outbox row. Contract change: `agents.runChampion` and `agents.runCoach` answer `runId: null` for such a run.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`0466e01`](https://github.com/open-okr/open-okr/commit/0466e01368198199df485c56f1f5060ad0d1e8c1) Thanks [@agungksidik](https://github.com/agungksidik)! - The activity feed no longer shows housekeeping. Notification digest drains, blob sweeps, channel log sweeps and agent runs the system started stay out of the feed and send no live refresh to open feeds. A scheduled run that reminded somebody, made a proposal or found something still updates the review count and an open OKR tree. A run somebody started by hand still appears. Rows already written disappear from the feed too, because the filter is on the read.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`e2241c8`](https://github.com/open-okr/open-okr/commit/e2241c8356f0476341d4f227c4b3f6045efcb786) Thanks [@agungksidik](https://github.com/agungksidik)! - The scheduler skips a frozen or read-only workspace for the jobs that write, instead of counting them as failed on every tick. The failure log line names the workspace id, not its slug.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`2b0346d`](https://github.com/open-okr/open-okr/commit/2b0346def046ce6ac678502b25e558f6d93f7728) Thanks [@agungksidik](https://github.com/agungksidik)! - Reminders go to people only. An agent, or a member with no user account, is no longer addressed, so no reminder is recorded as sent to somebody who cannot read it. A coordinator or sponsor in that position is skipped, and the space manager covers for the coordinator.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`a24e85a`](https://github.com/open-okr/open-okr/commit/a24e85aedd4af049c1c2bae4a48a9e9abd149db6) Thanks [@agungksidik](https://github.com/agungksidik)! - A late check-in is escalated only when the next step reaches somebody new. Before, a person who also held the reviewer and coordinator roles was told again at each step that the matter had been escalated, and that reminder passed their quiet hours. It now stays at "overdue", once a day.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`ab14fc1`](https://github.com/open-okr/open-okr/commit/ab14fc161fde6685587b95ffacb3d76320b629f6) Thanks [@agungksidik](https://github.com/agungksidik)! - Mail and chat are held for a member who has stopped. After 14 days without activity, or two of their check-in periods where that is longer, reminders reach the inbox only and the daily summary is not sent. The weekly digest still goes. Anything the member does ends it. Set it under the rhythm settings; 0 days turns it off.

- [#273](https://github.com/open-okr/open-okr/pull/273) [`aabc830`](https://github.com/open-okr/open-okr/commit/aabc8304ebedea7b93a6a629898163ee9daf316a) Thanks [@dependabot](https://github.com/apps/dependabot)! - Runtime libraries move to their latest minor and patch releases: the Anthropic, Google, OpenAI and AWS clients, Stripe, Better Auth, TipTap, nodemailer, OpenTelemetry, the agent protocol SDK, pg-boss, mysql2, TanStack Query and the spreadsheet readers. `hono`, which the agent protocol SDK brings, moves past GHSA-fchq-xxfc-3c5m.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`c399375`](https://github.com/open-okr/open-okr/commit/c3993753e65a23fce56e7f363d3935026e208f38) Thanks [@agungksidik](https://github.com/agungksidik)! - On a self-hosted instance, only a member with full access in the instance's first workspace may change instance-wide settings on Admin > General: the instance name, the default language, the registration policy, email confirmation and the update check. Until now the owner of any workspace could, which on an instance open to sign-ups meant anybody who signed up. Other workspace owners no longer see the instance group on that page, and the actions answer them not-found. A managed cloud is unchanged: its operator decides these settings.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`ae3ec27`](https://github.com/open-okr/open-okr/commit/ae3ec279091a78a5a93e75f9861ecb198c62becb) Thanks [@agungksidik](https://github.com/agungksidik)! - An invited person can join from their own AI agent with only their email address. When an agent starts a sign-in for an address with an open personal invitation, the mail asks to join the inviting workspace, and on approval the invitation is accepted as it is on the web. A full workspace refuses the join and tells both the invited person and the inviter by mail. An agent may also pass the invitation's own token to `account.startSignIn`, which joins without a mail when the address has no account yet; an address that has one approves from its mail. An approval holds for the invitation it named and ends when that invitation is revoked. The invitation mail now says how to join from an agent. Migration 0181 adds the address lookup and a new refusal value.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`613740a`](https://github.com/open-okr/open-okr/commit/613740aa76fb93f9a2a9b3037c7b8c6b314d551a) Thanks [@agungksidik](https://github.com/agungksidik)! - A person with an open personal invitation who signs in by email on the OAuth consent screen now joins the inviting workspace instead of getting a workspace of their own, and the client's grant names that workspace. A full workspace refuses the join and mails the invited person and the inviter, as the agent sign-in does.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`8b10f5f`](https://github.com/open-okr/open-okr/commit/8b10f5f10853878fc9cfbc87debc060ea8d10123) Thanks [@agungksidik](https://github.com/agungksidik)! - A fresh self-hosted instance can be set up from an AI agent. `account.startSignIn` takes the deployment's setup code on an instance nobody has claimed: no mail is sent, and the first status poll makes the first account and its workspace. A wrong code answers `SETUP_CODE_WRONG` and counts against the caller's sign-in limit. A claimed instance answers that it is already set up. Instance settings are now registry actions, so REST, the command line and an agent can call them as well as the screens: `instance.finishSetup`, `instance.setRegistrationPolicy`, `instance.setEmailVerification`, `instance.rename`, `instance.setLanguage` and `instance.setAgentSignIn`. Only the instance administrator may call them, which is a member with full access in the instance's first workspace. On a managed cloud they are not offered to agents and are refused. Finishing the setup wizard now also requires that administrator. Admin > General gains an Agent sign-in card beside Registration, for the instance administrator.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`5c10afb`](https://github.com/open-okr/open-okr/commit/5c10afbf14beab76f4dd9e47fc675671d80b02fd) Thanks [@agungksidik](https://github.com/agungksidik)! - Loading the sample company again after removing it no longer fails with "The sponsor must be an active person". The loader now finds the person running it by their account instead of taking the first row of the directory, which could be an agent.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`246fe58`](https://github.com/open-okr/open-okr/commit/246fe58eb7e5b2d3d27838c939ab395c2d3ea3ba) Thanks [@agungksidik](https://github.com/agungksidik)! - Every sign-in now lands through `/sign-in/continue`, which picks the page to go to on the server and answers with a relative redirect. A sign-in behind a proxy whose internal host differs from the browser's address no longer ends back on the sign-in page.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`9d0b281`](https://github.com/open-okr/open-okr/commit/9d0b28164a7ee5c95af3a658a010accf3c1d9ada) Thanks [@agungksidik](https://github.com/agungksidik)! - A starting template makes the person applying it the champion and owner of what it creates. It took the first row of the member directory, which has no order, so an agent or a colleague could be named instead.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`249e2fe`](https://github.com/open-okr/open-okr/commit/249e2fe914ed53687b86382738525c8f8e332400) Thanks [@agungksidik](https://github.com/agungksidik)! - Applying a starting template is now a registry action, `workspace.applyStartingTemplate`, so REST, the command line and an agent can do what the welcome wizard does. The wizard calls it. Behaviour in the browser is unchanged.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`3021561`](https://github.com/open-okr/open-okr/commit/3021561f484900166b19139e73693699e142122f) Thanks [@agungksidik](https://github.com/agungksidik)! - An OAuth grant without the `destructive` scope that calls a write tool whose nested action is destructive, such as `proposals.apply` on a proposal that deletes a goal, now gets HTTP 403 `insufficient_scope` with the `WWW-Authenticate` challenge, the same answer as a direct destructive call, so the client asks the person again. Nothing of the call is committed. Agent tokens keep their tool error.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`593bbc1`](https://github.com/open-okr/open-okr/commit/593bbc14efaa8aae10249a13d81eccdae29189bf) Thanks [@agungksidik](https://github.com/agungksidik)! - The 0.12.0 screens are translated into German, Spanish, French, Italian and Portuguese: approving an AI agent, signing in from one, removing the sample company and the paused mail line.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`9d0a044`](https://github.com/open-okr/open-okr/commit/9d0a04424e439a993ac03cae5d391dc4bd0caf5e) Thanks [@agungksidik](https://github.com/agungksidik)! - Signing in or signing up returns the person to the page they were going to, when it is a path on this instance. A signed-out agent login reaches the consent screen.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`a6d3610`](https://github.com/open-okr/open-okr/commit/a6d36102f7b61025504b62319f21ad1b4437ec4b) Thanks [@agungksidik](https://github.com/agungksidik)! - The check-in composer marks the narrative as required and says so under the field before Publish submits. A goal with no key results links to adding one.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`5b3dd89`](https://github.com/open-okr/open-okr/commit/5b3dd8996206ec8eab3c8ce969a2fea401b49cbc) Thanks [@agungksidik](https://github.com/agungksidik)! - Device logins that were used, refused or expired more than an hour ago are now removed by an hourly job. Tokens already issued and the audit trail stay. A terminal polling an old code is told to start another login.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`aa6c042`](https://github.com/open-okr/open-okr/commit/aa6c04299880d1a2bef6cd477376e90e80aef8a4) Thanks [@agungksidik](https://github.com/agungksidik)! - The check-in composer no longer saves a confidence nobody gave. A key result never rated starts empty and stays unrated until somebody sets it. The objective's confidence starts at what the last published check-in said.
- Updated dependencies [[`be3adf2`](https://github.com/open-okr/open-okr/commit/be3adf29f030c177a526aad01f218e75fe4376ce), [`c6ef29e`](https://github.com/open-okr/open-okr/commit/c6ef29e0c0b69dd532b1fe16059af10a2335480c), [`cc5cf02`](https://github.com/open-okr/open-okr/commit/cc5cf029b3281666a9059864dc5da295bd79b171), [`30cf927`](https://github.com/open-okr/open-okr/commit/30cf927fa201b145adc94526ad9603a25781104e), [`49c3e43`](https://github.com/open-okr/open-okr/commit/49c3e43f5096b445cb647e1980bd00e642e27787), [`d00031b`](https://github.com/open-okr/open-okr/commit/d00031b1c519aa89b1b1cafdf80ce85eb9f738da), [`6a53cb1`](https://github.com/open-okr/open-okr/commit/6a53cb17ae309aabc592035a79d633b44a8be7d0), [`dd66314`](https://github.com/open-okr/open-okr/commit/dd663140907f9cb46f2b0e23ca5db6b9c5586a8b), [`feb6e41`](https://github.com/open-okr/open-okr/commit/feb6e4148f5865e7a112c86af2ac8cc284ff960d), [`ad02508`](https://github.com/open-okr/open-okr/commit/ad025080ee09d7a71aac79610137f59a4dc86d60), [`da36120`](https://github.com/open-okr/open-okr/commit/da36120c586a4379c5f63c3600649ac1db0b749a), [`24f0464`](https://github.com/open-okr/open-okr/commit/24f0464ac17dd100bd2a8725e93990317b986334), [`22cff66`](https://github.com/open-okr/open-okr/commit/22cff6629c1e48da2552aa3f9c23acb008f1441d), [`7502d49`](https://github.com/open-okr/open-okr/commit/7502d4985a2c02272ad5db9329f8c8e96303f11d), [`6139d07`](https://github.com/open-okr/open-okr/commit/6139d0788d546633688c44ab31ff40f8f016c3bc), [`1015e65`](https://github.com/open-okr/open-okr/commit/1015e65774459a12c6d9d401115f124f40802a02), [`330ec1d`](https://github.com/open-okr/open-okr/commit/330ec1d17fbd4b5904fdf5fd2e04ed5e01e056e9), [`f69b85e`](https://github.com/open-okr/open-okr/commit/f69b85ed083627e73236a4e49b491d462fde8290), [`62a7757`](https://github.com/open-okr/open-okr/commit/62a77571f86f3110a2f5916ae6ca95b880fd0e3c), [`f7c0186`](https://github.com/open-okr/open-okr/commit/f7c01868df0d872da1de5ad10d132acb3fe3122a), [`0466e01`](https://github.com/open-okr/open-okr/commit/0466e01368198199df485c56f1f5060ad0d1e8c1), [`2b0346d`](https://github.com/open-okr/open-okr/commit/2b0346def046ce6ac678502b25e558f6d93f7728), [`a24e85a`](https://github.com/open-okr/open-okr/commit/a24e85aedd4af049c1c2bae4a48a9e9abd149db6), [`ab14fc1`](https://github.com/open-okr/open-okr/commit/ab14fc161fde6685587b95ffacb3d76320b629f6), [`aabc830`](https://github.com/open-okr/open-okr/commit/aabc8304ebedea7b93a6a629898163ee9daf316a), [`c399375`](https://github.com/open-okr/open-okr/commit/c3993753e65a23fce56e7f363d3935026e208f38), [`05f97a7`](https://github.com/open-okr/open-okr/commit/05f97a70144a5a5d192882d29b959d311d317971), [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462), [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462), [`d4fa4cb`](https://github.com/open-okr/open-okr/commit/d4fa4cb3b2796ce07a87bdf42f43f9bb7fb3d483), [`7780c95`](https://github.com/open-okr/open-okr/commit/7780c95518089643561de6cd8c9609753587a8e2), [`ae3ec27`](https://github.com/open-okr/open-okr/commit/ae3ec279091a78a5a93e75f9861ecb198c62becb), [`26d4165`](https://github.com/open-okr/open-okr/commit/26d41655399ebbe3e8b31da0db15a6bc937c9ccf), [`613740a`](https://github.com/open-okr/open-okr/commit/613740aa76fb93f9a2a9b3037c7b8c6b314d551a), [`8b10f5f`](https://github.com/open-okr/open-okr/commit/8b10f5f10853878fc9cfbc87debc060ea8d10123), [`1664f1f`](https://github.com/open-okr/open-okr/commit/1664f1fdb2ae9bb27c7af39caf2e60fe11c33863), [`5c10afb`](https://github.com/open-okr/open-okr/commit/5c10afbf14beab76f4dd9e47fc675671d80b02fd), [`9d0b281`](https://github.com/open-okr/open-okr/commit/9d0b28164a7ee5c95af3a658a010accf3c1d9ada), [`5a5eff9`](https://github.com/open-okr/open-okr/commit/5a5eff9de4786dedfc6b05a70241fc2fd4e10cdc), [`36ad5a7`](https://github.com/open-okr/open-okr/commit/36ad5a7d61b5f8d498227fb3ed5e25afe13f2df0), [`249e2fe`](https://github.com/open-okr/open-okr/commit/249e2fe914ed53687b86382738525c8f8e332400), [`7a5e9a8`](https://github.com/open-okr/open-okr/commit/7a5e9a8f1134ea9d8fc1bf892571d9c01a17f25c), [`82dc6a1`](https://github.com/open-okr/open-okr/commit/82dc6a1a32f16b7fc16c8febf4bc8ca0e9c3064b), [`3021561`](https://github.com/open-okr/open-okr/commit/3021561f484900166b19139e73693699e142122f), [`593bbc1`](https://github.com/open-okr/open-okr/commit/593bbc14efaa8aae10249a13d81eccdae29189bf), [`b5348ee`](https://github.com/open-okr/open-okr/commit/b5348ee9592edfbe8d853425c80fcc26a2b4da8f), [`a6d3610`](https://github.com/open-okr/open-okr/commit/a6d36102f7b61025504b62319f21ad1b4437ec4b), [`5b3dd89`](https://github.com/open-okr/open-okr/commit/5b3dd8996206ec8eab3c8ce969a2fea401b49cbc)]:
  - @openokr/core@0.12.0
  - @openokr/adapters@0.12.0
  - @openokr/ui@0.12.0
  - @openokr/method@0.12.0
  - @openokr/agents@0.12.0
  - @openokr/config@0.12.0
  - @openokr/formats@0.12.0

## 0.11.0

### Minor Changes

- [#244](https://github.com/open-okr/open-okr/pull/244) [`f7b9006`](https://github.com/open-okr/open-okr/commit/f7b90069b936a90dbfcb4bbd0dc14f1b37776256) Thanks [@agungksidik](https://github.com/agungksidik)! - Every KPI must now have its own access context. Migration 0175 runs data change 0038 first, which gives any KPI still without one its context and bindings and moves the feed rows 0.10 wrote on the workspace context, then refuses the upgrade while a KPI still has none. 0038 also does the work 0037 skipped on an instance whose data changes run as the table owner rather than a superuser.
  
  Upgrade note: from 0.10 a rolling upgrade is safe. From 0.9, stop the old pods before upgrading (Compose does this already; on Helm scale the deployments to 0 first). See the upgrade runbook, "0.10 to 0.11".

### Patch Changes

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace archive imported into a workspace that already exists now keeps who could see what. Goals, spaces, tasks and KPIs the source shared with everyone stay shared with everyone, and a person matched by email keeps the goals they champion or review and the tasks assigned to them. Before, the import skipped the bindings that named the workspace's standard group or that person's own group, so those objects arrived visible to nobody.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace archive taken before 0.10.0 now imports with every KPI visible to its owner and the workspace's members. The import gives each KPI that arrives without an access context its own, with the standard and owner bindings, adds the two missing bindings to a spaceless KPI that arrives with an agent-only context, and moves the KPI's feed rows onto that context. The import report counts them under `kpiAccess`.

- [#239](https://github.com/open-okr/open-okr/pull/239) [`7128131`](https://github.com/open-okr/open-okr/commit/712813168ce224023f5026f2e8df35a81839001e) Thanks [@agungksidik](https://github.com/agungksidik)! - The avatar menu has a Report a bug row under Source code. It opens the issue tracker at https://github.com/open-okr/open-okr/issues in a new tab, in every language.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`fd324e3`](https://github.com/open-okr/open-okr/commit/fd324e300e3f2245db0d821e261277fb172bc0e4) Thanks [@agungksidik](https://github.com/agungksidik)! - The cycle screen's phase 6 no longer shows a mid-cycle calibration recorded before 0.2.0. `workflow.read` answers `calibration: null`, and the key goes in 0.12.0. A workspace archive leaves the retired `cycle_calibrations` table out. A person's own data export still includes the calibration notes they wrote.

- [#248](https://github.com/open-okr/open-okr/pull/248) [`7140faf`](https://github.com/open-okr/open-okr/commit/7140fafb810f7bfcbaf79141a0df34f50cece084) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Security: cross-spawn, which the agent protocol library brings in, moves to 7.1.2, past three published advisories. No instance was exposed: the advisories concern starting programs on Windows, and OpenOKR never starts a program through this library.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`8930af7`](https://github.com/open-okr/open-okr/commit/8930af7d554da7c2e3a296155b9db448be1ef7fb) Thanks [@agungksidik](https://github.com/agungksidik)! - The `guided` field is gone from the documented input of `goals.create` and `goals.addKeyResult` (REST, command line and agent tools). It had been accepted and ignored since 0.2.0. A client that still sends it is not refused.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - KPI access is decided one way only: by the KPI's own access context. The 0.10.x fallback that let any member read a KPI with no context of its own is gone. Upgrading runs data change 0038 first, which gives every KPI its context, and an archive import does the same for what it brings. A 0.9.x Helm deployment must be scaled to zero before the upgrade (see the upgrade runbook, "0.10 to 0.11").

- [#244](https://github.com/open-okr/open-okr/pull/244) [`2d16b26`](https://github.com/open-okr/open-okr/commit/2d16b268ad05e542be2973612998a41100cf4d8d) Thanks [@agungksidik](https://github.com/agungksidik)! - A person a KPI is shared with now gets an inbox notification, "A KPI was shared with you at view" (or edit), in their own language. It also reaches mail or chat when their notification settings route role notifications there. A repeat share at the same level, a lowered level and an imported share tell nobody. The workspace feed keeps its own wording.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `kpi_shares` table is no longer read. A workspace archive leaves it out, and the personal data export no longer names it. An archive from 0.10.x that still lists the table imports as before. The table stays in the database until 0.12.0 drops it.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`0fbe602`](https://github.com/open-okr/open-okr/commit/0fbe6025720763178e3cd94a62ec18dafc4ca801) Thanks [@agungksidik](https://github.com/agungksidik)! - Every language list is in alphabetical order by the name it shows: the sign-in menu, the account picker and the two language selects on Admin General.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`ea354ed`](https://github.com/open-okr/open-okr/commit/ea354ed227e4c13d5b1a47215253b83e730e58a6) Thanks [@agungksidik](https://github.com/agungksidik)! - The review inbox, the notification list and every signed-in page read the reader's language with fewer database statements. The member's and the workspace's language come back in one statement instead of five, and a page resolves it once per render instead of once per caller. Which language is chosen does not change.

- [#256](https://github.com/open-okr/open-okr/pull/256) [`5022287`](https://github.com/open-okr/open-okr/commit/5022287007a439154ca7df61b1348fba2d8f5c2b) Thanks [@dependabot](https://github.com/apps/dependabot)! - Security: minimatch, which the spreadsheet export's zip library brings in, is held at 11.0.8 or later, past two published advisories. No instance was exposed: the advisories concern matching file patterns, and the export only adds files it names itself.

- [#264](https://github.com/open-okr/open-okr/pull/264) [`6c5bcb4`](https://github.com/open-okr/open-okr/commit/6c5bcb4581765510cbcf70c8ee89eee235988160) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Security: protobufjs, which Google's AI library brings in, moves to 7.6.6, past two published advisories. No instance was exposed: that library loads protobufjs only for its local token counter, which OpenOKR never imports. The Google driver sends and reads JSON over HTTPS, so no model output ever reaches protobufjs.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`3c926f3`](https://github.com/open-okr/open-okr/commit/3c926f3e4aa8987b5f0f462f3ba017d058144f4c) Thanks [@agungksidik](https://github.com/agungksidik)! - A saved title, name or KPI written in a right-to-left language now reads right to left in goal, key result, task, initiative, KPI and space lists and headers, not only in the input fields.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`6004026`](https://github.com/open-okr/open-okr/commit/600402653d79e96f3832a43d56eb4469f3cedb85) Thanks [@agungksidik](https://github.com/agungksidik)! - The sign-up page has the same language picker as the sign-in page. A choice on either page is kept for both.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`1af1e30`](https://github.com/open-okr/open-okr/commit/1af1e30e9c7a5a06f3e8396b5837ae3df4a7000f) Thanks [@agungksidik](https://github.com/agungksidik)! - The horizon note, run and revisit lines on the cycle guidance rail, the AI budget refusals, and the OKR Coach's and the OKR Champion's lines in the agent run log now read in the member's language. Coach and Champion runs written before this release keep their English log. Labels returned through the API stay English.
- Updated dependencies [[`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90), [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90), [`7128131`](https://github.com/open-okr/open-okr/commit/712813168ce224023f5026f2e8df35a81839001e), [`fd324e3`](https://github.com/open-okr/open-okr/commit/fd324e300e3f2245db0d821e261277fb172bc0e4), [`8930af7`](https://github.com/open-okr/open-okr/commit/8930af7d554da7c2e3a296155b9db448be1ef7fb), [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90), [`2d16b26`](https://github.com/open-okr/open-okr/commit/2d16b268ad05e542be2973612998a41100cf4d8d), [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90), [`0fbe602`](https://github.com/open-okr/open-okr/commit/0fbe6025720763178e3cd94a62ec18dafc4ca801), [`ea354ed`](https://github.com/open-okr/open-okr/commit/ea354ed227e4c13d5b1a47215253b83e730e58a6), [`1af1e30`](https://github.com/open-okr/open-okr/commit/1af1e30e9c7a5a06f3e8396b5837ae3df4a7000f)]:
  - @openokr/core@0.11.0
  - @openokr/ui@0.11.0
  - @openokr/formats@0.11.0
  - @openokr/agents@0.11.0
  - @openokr/adapters@0.11.0
  - @openokr/config@0.11.0
  - @openokr/method@0.11.0

## 0.10.1

### Patch Changes

- Security: the XML library the SAML sign-in uses moves to fast-xml-parser 5.12.1. Before it, a crafted SAML response sent to the sign-in endpoint of an instance with a SAML connection could keep the server busy for a long time, because the library checked its attributes in quadratic time (advisory for fast-xml-parser 5.12.0 and earlier). Instances without a SAML connection were not exposed.
- Updated dependencies []:
  - @openokr/adapters@0.10.1
  - @openokr/agents@0.10.1
  - @openokr/config@0.10.1
  - @openokr/core@0.10.1
  - @openokr/formats@0.10.1
  - @openokr/method@0.10.1
  - @openokr/ui@0.10.1

## 0.10.0

### Minor Changes

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e7b8026`](https://github.com/open-okr/open-okr/commit/e7b80262f46e6f5010b2ba53fcd9c6a528ed7a0d) Thanks [@agungksidik](https://github.com/agungksidik)! - The KPI page shows who a KPI is shared with and lets its owner share it.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`21f2ff0`](https://github.com/open-okr/open-okr/commit/21f2ff0d86483c6bd5ad701a6dc5cc4b9e45e7bd) Thanks [@agungksidik](https://github.com/agungksidik)! - The coach skips English word checks on Chinese and Arabic text, says so, and shows its rules in the reader's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`c1cd1c4`](https://github.com/open-okr/open-okr/commit/c1cd1c47a14e844d1686c7856f444f7cb02c95e0) Thanks [@agungksidik](https://github.com/agungksidik)! - Simplified Chinese is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`5641130`](https://github.com/open-okr/open-okr/commit/56411306b4b80572480e1c911fd229174ed1540c) Thanks [@agungksidik](https://github.com/agungksidik)! - Spanish is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`0a4f9d0`](https://github.com/open-okr/open-okr/commit/0a4f9d03acef73c707093910fd3bc174c85cb678) Thanks [@agungksidik](https://github.com/agungksidik)! - Portuguese (Brazil) is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`09adaca`](https://github.com/open-okr/open-okr/commit/09adacaf82896f5569512ef1152ac497806c9e70) Thanks [@agungksidik](https://github.com/agungksidik)! - Arabic is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`8a00967`](https://github.com/open-okr/open-okr/commit/8a009674b49b6d97e69b34f347958d69b2223dda) Thanks [@agungksidik](https://github.com/agungksidik)! - German is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`6fbba1e`](https://github.com/open-okr/open-okr/commit/6fbba1ea9dac74ee7e90f9219396fe5004d23bf4) Thanks [@agungksidik](https://github.com/agungksidik)! - French is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`8208530`](https://github.com/open-okr/open-okr/commit/8208530d535d423cb12bfc0bfe79beb39287e37e) Thanks [@agungksidik](https://github.com/agungksidik)! - Italian is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`06b40b1`](https://github.com/open-okr/open-okr/commit/06b40b1ce9b22435ea13417a63e288ff3f08e18f) Thanks [@agungksidik](https://github.com/agungksidik)! - Indonesian is available as an interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`b64c0ea`](https://github.com/open-okr/open-okr/commit/b64c0ea637c1c7c26a5fafd11bd6a86ecf21006c) Thanks [@agungksidik](https://github.com/agungksidik)! - Members and workspaces can store any of the ten interface languages.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`0ac0204`](https://github.com/open-okr/open-okr/commit/0ac0204c8e60611c9165f671d111ed331ec08cd9) Thanks [@agungksidik](https://github.com/agungksidik)! - Members can follow the workspace language, admins set the instance language, and visitors choose a language before signing in.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`6f96b4b`](https://github.com/open-okr/open-okr/commit/6f96b4b815c0cce015e415f6ac7da0018958f325) Thanks [@agungksidik](https://github.com/agungksidik)! - The topbar has a language switcher. It saves the choice on the member, the same setting as the one under Your account, and "Follow workspace" goes back to the workspace language. Choosing Arabic turns the page right to left.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`a9a048e`](https://github.com/open-okr/open-okr/commit/a9a048ea2ab6f7548a44d9376f18baaa4338fba3) Thanks [@agungksidik](https://github.com/agungksidik)! - Every new KPI gets its own access context, and changing a KPI's owner needs manage access on it.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`fdf0695`](https://github.com/open-okr/open-okr/commit/fdf069573c55c0f070aa00649125fecc347fe184) Thanks [@agungksidik](https://github.com/agungksidik)! - Recording on a KPI follows access on that KPI; deleting readings and recovery actions still need the workspace role.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`00423dc`](https://github.com/open-okr/open-okr/commit/00423dc550b3c7d033813228d477df5dd929c789) Thanks [@agungksidik](https://github.com/agungksidik)! - KPI owners share a KPI with a person at view or edit, and anyone who can view it sees who it is shared with.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`5557516`](https://github.com/open-okr/open-okr/commit/5557516aee0ac8cb18e96600cdbb80ac8cc359d5) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io importer carries per-person KPI shares and refuses to write until broader visibility is accepted.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace admin can connect OKRI.io over OAuth with PKCE, approved by an OKRI.io company admin, and disconnect it again. The access token is envelope-encrypted, re-wrapped by `pnpm keys:rotate`, never logged and never returned, and a disconnect revokes it at OKRI.io. Migration 0174 adds `import_connections` with row-level security. Three new instance settings: `OPENOKR_FLOWYTEAM_URL` (empty means https://okri.io, and `off` hides the connect step), `OPENOKR_FLOWYTEAM_CLIENT_ID` and `OPENOKR_FLOWYTEAM_CLIENT_SECRET`.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`397c1f2`](https://github.com/open-okr/open-okr/commit/397c1f26c66efc7907c9ec6b2290eaf2fbc3276f) Thanks [@agungksidik](https://github.com/agungksidik)! - A connected workspace can preview and run the OKRI.io import from the server: `imports.flowyteamPreview` and `imports.flowyteamRun` record the run and queue a background job, which reads OKRI.io's read-only export over HTTPS (`POST /api/export/v1/query`, `GET /api/export/v1/files/{id}`), runs the same engine as `pnpm import:flowyteam`, and publishes progress per domain. A real run past ten minutes continues in a follow-up job from its next domain. The run is refused before any write when the latest preview named KPIs that will become more visible and the admin did not accept that, when OKRI.io runs another version of the query catalogue, when OKRI.io no longer accepts the token (the connection then reads as revoked), and when `OPENOKR_SCHEDULER=off` means nothing would run the job. `imports.listRuns` gains `via` (`export` for these runs). Every catalogue statement that is read in pages now has a deterministic order, so the catalogue version changes and OKRI.io must deploy the export build that carries it.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`17d9a5c`](https://github.com/open-okr/open-okr/commit/17d9a5c2ae9410720d054b7c8aa57817fdbb5563) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin > Import gains a card for importing from OKRI.io: connect, see what is brought across, preview, import, then invite the people who came across. The preview shows what will be added, what is already here and what is skipped, names KPIs that will become more visible and holds the import until the admin ticks that they accept it, and lists what changed on the way in and what is not brought across. Progress shows live while the background job runs, and the page can be left. After an import, the invite step lists the imported people who have no account; nothing is sent until the admin chooses people and presses Send, and "Not now" sends nothing. A linked workspace offers "Import new data", which adds what is new and changes nothing already imported. Every refusal (OKRI.io unreachable, an older OKRI.io, revoked access, background work off) is said in the reader's language. New read `imports.flowyteamPeople` for the invite step. Connecting is offered on every instance, self-hosted ones too, and nothing is contacted until an administrator presses Connect. Set `OPENOKR_FLOWYTEAM_URL` to `off` on an air-gapped instance to hide the step; the card then shows the command-line import instead.
  
  In Recent runs, a preview now says how many rows it would write rather than "written", for spreadsheet previews too.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`7eff25b`](https://github.com/open-okr/open-okr/commit/7eff25ba464fc4b13db7fae3e2ef2ca6dedcf1f6) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io card on Admin > Import lets an administrator untick kinds of data on the Choose step, as `pnpm import:flowyteam --only` does. Unticking a kind also unticks what needs it, and ticking one ticks what it needs. At least one stays ticked. A preview that covers fewer kinds says "Bringing across" with their names, and Import runs exactly what was previewed. "Import new data" repeats the choice of the last import. `imports.flowyteamPreview` and `imports.flowyteamRun` take an optional `only` list of domain keys, and an unknown key is refused. With no list, every kind of data comes across as before.

### Patch Changes

- [#224](https://github.com/open-okr/open-okr/pull/224) [`bae909c`](https://github.com/open-okr/open-okr/commit/bae909cf0374d94f2b1ca77724b8e02aff64bc60) Thanks [@agungksidik](https://github.com/agungksidik)! - Screen readers now hear which navigation item is the current page, the primary navigation's name in the reader's language, one heading 1 on Home before the section headings, and the command palette's result count once a search settles. An access refusal reads as a plain sentence in the reader's language instead of naming the internal action.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`f5b2ae9`](https://github.com/open-okr/open-okr/commit/f5b2ae982773a27d48e8483580c48d992bd12e82) Thanks [@agungksidik](https://github.com/agungksidik)! - Show activity summaries in the reader's language on the activity feed, the inbox, goal pages and profiles.

- [#229](https://github.com/open-okr/open-okr/pull/229) [`ca761c6`](https://github.com/open-okr/open-okr/commit/ca761c6521aa20f181fd79b1be93aae8e2a9c531) Thanks [@agungksidik](https://github.com/agungksidik)! - Method phases, phase outputs, publish gate titles, session agenda stages, process-health statements in the minutes and the nudge rules' firing and recipient text now show in the reader's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`dcf91d8`](https://github.com/open-okr/open-okr/commit/dcf91d835eb37d34000dc2de228554bb41d1f7c0) Thanks [@agungksidik](https://github.com/agungksidik)! - Fix `openokr erase` failing inside the image: the command loads the settings registry, which needs the formats and method packages that the migrator layer did not ship.

- [#229](https://github.com/open-okr/open-okr/pull/229) [`d761201`](https://github.com/open-okr/open-okr/commit/d761201bea4e3d09d92487998f4fd3d2548bc310) Thanks [@agungksidik](https://github.com/agungksidik)! - The most common "No such ..." refusals and a few others now show in the reader's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`366f7bc`](https://github.com/open-okr/open-okr/commit/366f7bc8d788b2702b437f465071cf4802351fa8) Thanks [@agungksidik](https://github.com/agungksidik)! - Keep inbox rows readable on a phone: the text gets its own line and the row actions wrap below it.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`356a362`](https://github.com/open-okr/open-okr/commit/356a3628e6b4897683f237ee86c20b2125befc59) Thanks [@agungksidik](https://github.com/agungksidik)! - Access bindings accept the owner and share tags used by per-KPI access.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`6352556`](https://github.com/open-okr/open-okr/commit/63525564572542f699c86b1f3afdcdbf2b3e5a80) Thanks [@agungksidik](https://github.com/agungksidik)! - A guest sees only the KPIs shared with them, on every screen, search, export, copilot and MCP path.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`36e111d`](https://github.com/open-okr/open-okr/commit/36e111ddfb45eea2a7d19eb53a04f885d94b05bd) Thanks [@agungksidik](https://github.com/agungksidik)! - The screen-reader name of the Command key in shortcut hints is now translated.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`109e2f4`](https://github.com/open-okr/open-okr/commit/109e2f4bce366ee62b79eb1295bd6030e8cff38f) Thanks [@agungksidik](https://github.com/agungksidik)! - Fix shortcut hints failing to render on server-rendered pages after the Command key name was translated.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`ba96217`](https://github.com/open-okr/open-okr/commit/ba9621728a94972f8aa53f529a87aae046bc93c2) Thanks [@agungksidik](https://github.com/agungksidik)! - The suppression reasons and channel names on the nudge volume page are now translated.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`160753f`](https://github.com/open-okr/open-okr/commit/160753f0548e34d2c0e1ff83f4b386edf2097483) Thanks [@agungksidik](https://github.com/agungksidik)! - Show quality rule titles, conditions and prompts from the language catalogue on the rule page and the goals chips.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`7c7cb9b`](https://github.com/open-okr/open-okr/commit/7c7cb9b7f9ddd38146d369fd36bde8e6f6734db7) Thanks [@agungksidik](https://github.com/agungksidik)! - Add the plural-form key the mail word catalogue checks expect for the review inbox "other" blocker type.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e90e812`](https://github.com/open-okr/open-okr/commit/e90e8123179ee6ee48d3e0cf7a4749384fb4c8e6) Thanks [@agungksidik](https://github.com/agungksidik)! - Text fixed by the release checks is available in every interface language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`2f67bfb`](https://github.com/open-okr/open-okr/commit/2f67bfbf7b2f99f894361a6c66d93414c3f52a85) Thanks [@agungksidik](https://github.com/agungksidik)! - Stored codes such as goal levels, KPI states, verdicts, run and channel statuses now show translated names instead of raw values.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`bfa0371`](https://github.com/open-okr/open-okr/commit/bfa0371482005c4fc460a044c5c70fb88d531b17) Thanks [@agungksidik](https://github.com/agungksidik)! - Review inbox titles, due labels, weekday names and action buttons now appear in the member's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`d34200a`](https://github.com/open-okr/open-okr/commit/d34200ad05c80e4a61ac51021d72da7cd0425432) Thanks [@agungksidik](https://github.com/agungksidik)! - Fix the quarterly review screen failing to render when a stage gap sentence takes no count.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`1891107`](https://github.com/open-okr/open-okr/commit/18911079b3ee39084e01fd796ff0dc75ccc44b47) Thanks [@agungksidik](https://github.com/agungksidik)! - Language resolution falls back to the instance default before English.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`0bde36d`](https://github.com/open-okr/open-okr/commit/0bde36d51f17ff983a41bd6791435ebe9e731f03) Thanks [@agungksidik](https://github.com/agungksidik)! - The layout supports right-to-left languages.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`fd29619`](https://github.com/open-okr/open-okr/commit/fd29619a1f32e8128cedd2fd022f5930b9c55ae0) Thanks [@agungksidik](https://github.com/agungksidik)! - Shared components lay out correctly right to left.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`cf9f39f`](https://github.com/open-okr/open-okr/commit/cf9f39ff1350de08387518cf211ead5afa7b7f69) Thanks [@agungksidik](https://github.com/agungksidik)! - Screens A to K lay out correctly right to left.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`b807391`](https://github.com/open-okr/open-okr/commit/b80739112773550d917463fa053d476325af83b5) Thanks [@agungksidik](https://github.com/agungksidik)! - Every screen lays out correctly right to left.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`c9016fd`](https://github.com/open-okr/open-okr/commit/c9016fd3d9aac70a33856ca76967e711f315d769) Thanks [@agungksidik](https://github.com/agungksidik)! - Arrow keys and charts follow the reading direction.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`f2a2104`](https://github.com/open-okr/open-okr/commit/f2a2104519160b8fbbd484515d9a6d1786297a55) Thanks [@agungksidik](https://github.com/agungksidik)! - Arabic and Simplified Chinese text render with bundled fonts, offline.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e65f3f5`](https://github.com/open-okr/open-okr/commit/e65f3f5f806f88c16b2113d12e6591bb43ee24f9) Thanks [@agungksidik](https://github.com/agungksidik)! - The minutes PDF is in the requester's language, including Chinese and Arabic.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`5476f5c`](https://github.com/open-okr/open-okr/commit/5476f5c48ebda4b5ad2b32cfddfb7b76bce6f2c0) Thanks [@agungksidik](https://github.com/agungksidik)! - Export headers are in the requester's language; values stay machine-readable.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`071b7f3`](https://github.com/open-okr/open-okr/commit/071b7f3e1f1f5cf8ca374dbc885f5ee94eb65bb4) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot and every writing assist answer in the member's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`d61f5a2`](https://github.com/open-okr/open-okr/commit/d61f5a2786785f1d8ea6225cb7978cb6a0a1641b) Thanks [@agungksidik](https://github.com/agungksidik)! - Account mail uses the language of the page it was requested from.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`b670f40`](https://github.com/open-okr/open-okr/commit/b670f4010063c825a048778befc2725f276bcee0) Thanks [@agungksidik](https://github.com/agungksidik)! - Malay covers the new interface text.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`78084c7`](https://github.com/open-okr/open-okr/commit/78084c792ad6a1b6a8702945cf958a017fd142a2) Thanks [@agungksidik](https://github.com/agungksidik)! - Browsers download only the catalogue of the language they use.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`43e2bfe`](https://github.com/open-okr/open-okr/commit/43e2bfe2d579f4f8ef64983a672cf9ca3d0462e4) Thanks [@agungksidik](https://github.com/agungksidik)! - Count messages pick their plural form with the language's own rules.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`afcc3ac`](https://github.com/open-okr/open-okr/commit/afcc3acf134bbe3a782c9fbd3369c74e41090c02) Thanks [@agungksidik](https://github.com/agungksidik)! - Dates, times and numbers follow the reader's language everywhere.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`4e6d0f3`](https://github.com/open-okr/open-okr/commit/4e6d0f3bfe10d255fe2d2fcf7cee3e9a1e31e4e1) Thanks [@agungksidik](https://github.com/agungksidik)! - The scorecard CSV export now has column headers in the member's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`ac43039`](https://github.com/open-okr/open-okr/commit/ac43039b9a80f5ea0189d3ec88ea3e13620ab7da) Thanks [@agungksidik](https://github.com/agungksidik)! - Let the scorecard results table scroll sideways on a phone instead of being cut off.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`60ed959`](https://github.com/open-okr/open-okr/commit/60ed9595d842d0c4abf7950ab153fca199f1d8bc) Thanks [@agungksidik](https://github.com/agungksidik)! - A language chosen on the sign-in page now becomes the member's language when the sign-in succeeds, and the whole app opens in it. Changing the language inside the app keeps the sign-in page in step.

- [#224](https://github.com/open-okr/open-okr/pull/224) [`9910527`](https://github.com/open-okr/open-okr/commit/991052751255ceda8aa8ca99da982dfea396e1b8) Thanks [@agungksidik](https://github.com/agungksidik)! - The sign-in page reads top to bottom: email, password, forgot password, sign in, passkey. Create account and the language select share the last row, and choosing a language applies it at once.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`314188f`](https://github.com/open-okr/open-okr/commit/314188f20c7083ea0a2b5b6879c17cc3f61657fa) Thanks [@agungksidik](https://github.com/agungksidik)! - A guest who can see no KPI in a space now reads "No KPIs here that you can see." on the space home.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`97a935d`](https://github.com/open-okr/open-okr/commit/97a935dec5b970c66b94afd6804c4d9993b83c17) Thanks [@agungksidik](https://github.com/agungksidik)! - Existing KPIs receive their access contexts and owner bindings.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e6b38cb`](https://github.com/open-okr/open-okr/commit/e6b38cbc07f99f238d25c8470180c4b3067af100) Thanks [@agungksidik](https://github.com/agungksidik)! - Mail, notifications and chat render in each recipient's language.

- [#229](https://github.com/open-okr/open-okr/pull/229) [`53cea96`](https://github.com/open-okr/open-okr/commit/53cea964d60466f76f79cd8e4019f31df708ba27) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io importer folds several values of one KPI period into one by the KPI's aggregate, imports KPIs whose owner no longer exists at workspace level, leaves a calculated KPI's typed values to its formula on every run, records each value's source id, and its dry run now counts the same rows as the real run. `kpis.record` takes an optional legacy key.

- [#230](https://github.com/open-okr/open-okr/pull/230) [`83c51d7`](https://github.com/open-okr/open-okr/commit/83c51d7cce2f790d6d8daf416b71fd7d8b6ba9ec) Thanks [@agungksidik](https://github.com/agungksidik)! - The run log on the Agents screen now reads in the member's language for runs written from this release on, while older runs keep their English lines.

- [#230](https://github.com/open-okr/open-okr/pull/230) [`48963e4`](https://github.com/open-okr/open-okr/commit/48963e4a0ae690ac089f490dafafbc99caaa60a7) Thanks [@agungksidik](https://github.com/agungksidik)! - The most common refusals from people, account, admin, session and cycle screens now appear in the reader's language instead of English.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`024894a`](https://github.com/open-okr/open-okr/commit/024894a871c495f4f020621a356a65597e4352d0) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io import maps a source cycle onto the workspace's existing cycle for the same period instead of skipping it. Before, the current quarter, which every new workspace creates for itself, was skipped, and its objectives were left with a custom timeframe and no cycle, so they did not appear on Goals for that quarter. The existing cycle keeps its name and dates. The report lists each merged cycle, and the preview and the import treat it the same way.

- [#235](https://github.com/open-okr/open-okr/pull/235) [`985462e`](https://github.com/open-okr/open-okr/commit/985462e619c69fd5563eb2580b755a744b3f3d5e) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io import now reads key result check-ins that have no objective check-in, and places tasks that have no project. Before, those check-ins were not read and not reported, and every task without a project was skipped. Key result check-ins are grouped into one check-in per objective and period, with the lowest confidence and the latest author. A group with no remark at all has nothing to write a check-in from, so its values are added to the key result history with their own dates instead, and the current value does not move. A task with no project goes to the space of the team that owns its key result's objective, then to its assignee's team, then to a new space "Tasks from OKRI.io" that holds every imported member. The report counts each case. OKRI.io needs the matching export build before this import can connect to it, because the query catalogue changed.

- [#230](https://github.com/open-okr/open-okr/pull/230) [`1cc080c`](https://github.com/open-okr/open-okr/commit/1cc080c505160b9f0e0dcd2d469ed23f2dfaa9dc) Thanks [@agungksidik](https://github.com/agungksidik)! - Root causes, the management retro questions, what each close decision means, the facilitator guidance for each phase, trigger names in rule previews and the trigger lines in the email digest now show in the reader's language.

- [#235](https://github.com/open-okr/open-okr/pull/235) [`647dd08`](https://github.com/open-okr/open-okr/commit/647dd0809160d2a741ce33869f14ee748c476853) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin > Import and the import report name the source OKRI.io, and connecting defaults to https://okri.io. An instance setting, `imports.flowyteam.displayName` (environment `OPENOKR_FLOWYTEAM_NAME`, default OKRI.io), changes the name shown on screen and in reports. Action names, routes, environment variables and stored values are unchanged. The spreadsheet import card now comes first on Admin > Import.

- [#233](https://github.com/open-okr/open-okr/pull/233) [`4655188`](https://github.com/open-okr/open-okr/commit/4655188c3d3a7e9490964c8ed36ea18b1f9f38d7) Thanks [@dependabot](https://github.com/apps/dependabot)! - The OKR diagram draws with React Flow 13, and still opens with room around its cards.

- [#236](https://github.com/open-okr/open-okr/pull/236) [`548966e`](https://github.com/open-okr/open-okr/commit/548966ef9c796fe220f06aaf30c9acb6fe680481) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Security: the web framework the agent protocol library brings in moves to hono 4.13.23 and @hono/node-server 2.1.11, past seven published advisories. An address made mostly of slashes no longer slows the OKRI.io connect step, the agent setup line or the import drivers, because trailing slashes are now trimmed in linear time everywhere.
- Updated dependencies [[`bae909c`](https://github.com/open-okr/open-okr/commit/bae909cf0374d94f2b1ca77724b8e02aff64bc60), `53cea96`, [`a9a048e`](https://github.com/open-okr/open-okr/commit/a9a048ea2ab6f7548a44d9376f18baaa4338fba3), [`6352556`](https://github.com/open-okr/open-okr/commit/63525564572542f699c86b1f3afdcdbf2b3e5a80), [`fdf0695`](https://github.com/open-okr/open-okr/commit/fdf069573c55c0f070aa00649125fecc347fe184), [`00423dc`](https://github.com/open-okr/open-okr/commit/00423dc550b3c7d033813228d477df5dd929c789), [`5557516`](https://github.com/open-okr/open-okr/commit/5557516aee0ac8cb18e96600cdbb80ac8cc359d5), [`e7b8026`](https://github.com/open-okr/open-okr/commit/e7b80262f46e6f5010b2ba53fcd9c6a528ed7a0d), [`bfa0371`](https://github.com/open-okr/open-okr/commit/bfa0371482005c4fc460a044c5c70fb88d531b17), [`c9016fd`](https://github.com/open-okr/open-okr/commit/c9016fd3d9aac70a33856ca76967e711f315d769), [`78084c7`](https://github.com/open-okr/open-okr/commit/78084c792ad6a1b6a8702945cf958a017fd142a2), [`43e2bfe`](https://github.com/open-okr/open-okr/commit/43e2bfe2d579f4f8ef64983a672cf9ca3d0462e4), [`e6b38cb`](https://github.com/open-okr/open-okr/commit/e6b38cbc07f99f238d25c8470180c4b3067af100), [`afcc3ac`](https://github.com/open-okr/open-okr/commit/afcc3acf134bbe3a782c9fbd3369c74e41090c02), [`6f96b4b`](https://github.com/open-okr/open-okr/commit/6f96b4b815c0cce015e415f6ac7da0018958f325), [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7), [`397c1f2`](https://github.com/open-okr/open-okr/commit/397c1f26c66efc7907c9ec6b2290eaf2fbc3276f), [`17d9a5c`](https://github.com/open-okr/open-okr/commit/17d9a5c2ae9410720d054b7c8aa57817fdbb5563), [`7eff25b`](https://github.com/open-okr/open-okr/commit/7eff25ba464fc4b13db7fae3e2ef2ca6dedcf1f6), [`024894a`](https://github.com/open-okr/open-okr/commit/024894a871c495f4f020621a356a65597e4352d0), [`985462e`](https://github.com/open-okr/open-okr/commit/985462e619c69fd5563eb2580b755a744b3f3d5e), [`647dd08`](https://github.com/open-okr/open-okr/commit/647dd0809160d2a741ce33869f14ee748c476853), `548966e`]:
  - @openokr/ui@0.10.0
  - @openokr/core@0.10.0
  - @openokr/method@0.10.0
  - @openokr/formats@0.10.0
  - @openokr/agents@0.10.0
  - @openokr/adapters@0.10.0
  - @openokr/config@0.10.0

### Known issues

Found during the 0.10.0 release checks and left for a later release (`docs/audits/release-0.10.0-checks.md`):

- The horizon note on the cycle guidance rail is still English in every language.
- The 74 most frequent server refusals are translated on every screen. Less common ones still show in English.
- Session labels returned through the API stay English.
- Budget refusals, and the OKR Coach's and the OKR Champion's own lines in the agent run log, stay English. Runs written before this release keep their English run log.
- The translations added late in this release (method texts, refusals and the run log) were written without a native-speaker review.
- The screen-reader run for this release was an automated accessibility-tree check, not a person listening with VoiceOver or NVDA.
- The OKRI.io importer folds several values of a count KPI in one period into the number of values. No tested data had such a case; confirm it before relying on it.

## 0.9.1

### Patch Changes

- [#222](https://github.com/open-okr/open-okr/pull/222) [`4c2a632`](https://github.com/open-okr/open-okr/commit/4c2a6321355cf50d8f39557ca2174290e4d179ac) Thanks [@agungksidik](https://github.com/agungksidik)! - Add per-card move capabilities to task boards and compute them with one batched edit check.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`1043950`](https://github.com/open-okr/open-okr/commit/104395002fefbf98c413bfbffc804ab710ff12cb) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot answers in the chosen English or Malay interface language, presents readable health labels, and separates adjacent citations.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`7bc38a6`](https://github.com/open-okr/open-okr/commit/7bc38a68974c5171b971ea389bcedeb6787b0933) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot can find the objective for a named key result and ask for missing overall confidence before offering a check-in for review.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`d6800b8`](https://github.com/open-okr/open-okr/commit/d6800b848d08930eea529b1da72c38495b1b9985) Thanks [@agungksidik](https://github.com/agungksidik)! - Time copilot answer stages and add narrow fast path for single-record questions on anchored records.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`a484140`](https://github.com/open-okr/open-okr/commit/a484140a6d5d41b4250afd5c6032f87e7535a089) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin AI shows proposal outcomes as proposal activity. Copilot read totals count only reads in Admin AI and in the conversation.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`c9d464e`](https://github.com/open-okr/open-okr/commit/c9d464e1184590afde6afe376812792042b4f3eb) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot's reading status names the record opened by a successful single-record read. List and refused reads use the generic status.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`5029059`](https://github.com/open-okr/open-okr/commit/502905985e8196c1fd019282384af4e0ac46df85) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot can propose standalone tasks. It uses the named or sole eligible space and asks which key result you mean when a requested link is ambiguous.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`132b776`](https://github.com/open-okr/open-okr/commit/132b77662d5f78f4f3a6e5b33429b2292e97e559) Thanks [@agungksidik](https://github.com/agungksidik)! - Self-hosted HTTP instances can load assets and sign in on Safari. The Content Security Policy follows the configured public origin, including when a reverse proxy terminates HTTPS.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`2d6523d`](https://github.com/open-okr/open-okr/commit/2d6523de5333a6571b39a56a19656c1dc8ec82b6) Thanks [@agungksidik](https://github.com/agungksidik)! - Demo preparation assigns the built-in Member role to attached demo personas while preserving existing roles.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`ad0e836`](https://github.com/open-okr/open-okr/commit/ad0e836fe71d239c4c4f4d908ebd11a03116b454) Thanks [@agungksidik](https://github.com/agungksidik)! - Keep unrelated objectives and key results idle while a row saves on the Goals page.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`31d33af`](https://github.com/open-okr/open-okr/commit/31d33afe594e2c63d5db2b02a74d3bf02134d31f) Thanks [@agungksidik](https://github.com/agungksidik)! - Task creation and session scheduling now check the workspace role and the destination space. The role matrix adds a Sessions permission. Viewers who hold edit access to an objective can still add key results to that objective. Creation controls use the same access requirements as the actions behind them.
- Updated dependencies [[`4c2a632`](https://github.com/open-okr/open-okr/commit/4c2a6321355cf50d8f39557ca2174290e4d179ac), [`d6800b8`](https://github.com/open-okr/open-okr/commit/d6800b848d08930eea529b1da72c38495b1b9985)]:
  - @openokr/core@0.9.1
  - @openokr/agents@0.9.1
  - @openokr/adapters@0.9.1
  - @openokr/config@0.9.1
  - @openokr/formats@0.9.1
  - @openokr/method@0.9.1
  - @openokr/ui@0.9.1

## 0.9.0

### Minor Changes

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7599f64`](https://github.com/open-okr/open-okr/commit/7599f640243528646ff03aef0b2965c85daffc0d) Thanks [@agungksidik](https://github.com/agungksidik)! - A member can choose the content width: Compact, the default, caps the page content at 1152 px and centres it, and Full width fills the screen as before. The choice is in the account menu and in Your account, under Appearance, next to Theme, Language and Density, and it follows the member to another machine. Adds the nullable `width` column to `workspace_members` (migration 0171, additive, no backfill; null reads as Compact).

- [#215](https://github.com/open-okr/open-okr/pull/215) [`a01f33b`](https://github.com/open-okr/open-okr/commit/a01f33b38b2844619fa750769c5900ec96b94b45) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot can now also propose a check-in on an objective and a KPI value for a period. The card shows each key result's value as old to new, and Undo removes a check-in while it is still the latest, or puts back or removes the KPI value. Undo is refused when somebody changed the check-in or the period after it was applied.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`c1f6fdd`](https://github.com/open-okr/open-okr/commit/c1f6fdd457d15ad62ca476d70630cde4554c31b1) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot can now propose three edits: an objective's title and description, a task's status and an initiative's status. The card shows the change as before and after, and Undo puts the old values back. Undo is refused when somebody changed the record after it was applied. When the workspace asks for a reason for anything added mid-cycle, the card asks for one before Apply. Adds the `reverse_payload` column to `proposed_changes` (migration 0168, additive).

- [#215](https://github.com/open-okr/open-okr/pull/215) [`2adf98c`](https://github.com/open-okr/open-okr/commit/2adf98cab5590916b118d2bba448cf8485b72f82) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot now reads live data. It calls the product's own read actions as the asking member, so it can say a key result's value, an objective's health and owner, a check-in or a task's status, and cites what it read and links objectives, key results, KPIs, initiatives and tasks. The panel says what it is reading. A provider that cannot call tools, or AI off, still answers from matching passages as before.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`1cbfafe`](https://github.com/open-okr/open-okr/commit/1cbfafec7ea9747a4b813826945bc6bc2320192e) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot's reads are recorded in the agent activity record (migration 0169, additive). An answer keeps its "Searched your workspace, made N reads" line after a reload, and an administrator sees each read with the member it was made for, the tool, the outcome and the time on Admin, AI. Only the tool, the outcome and the record opened are kept, never what was asked or returned.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`6ebdd2a`](https://github.com/open-okr/open-okr/commit/6ebdd2a241ca532aac41b9bd8cd1c44cd1f15561) Thanks [@agungksidik](https://github.com/agungksidik)! - A member can rate a copilot answer with a thumbs up or down, and add a note after a thumbs-down. The note stays private to AI administrators unless the member chooses to share the conversation, and only then do they see the question and the answer. Ratings are kept for the same number of days as the agent activity record (migration 0170, additive, a new table), are deleted with the conversation or the member, and never leave the instance. Hidden while AI is off.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`fd435a2`](https://github.com/open-okr/open-okr/commit/fd435a2a94d4d46f766d39d3ee79bcc3576fbc6f) Thanks [@agungksidik](https://github.com/agungksidik)! - A new instance now needs a setup code before its first account can be created. `./openokr up` generates the code, writes it to `secrets/app.env` and prints it. The Helm chart generates it into its Secret and the install notes say how to read it. With no `OPENOKR_SETUP_CODE`, the server makes a code at first boot and keeps it in `<storage root>/setup-code`, and the setup wizard names that file. The wizard asks for the code on the account step. An instance that is already claimed is unaffected and the code is never asked for again. Scripts that claim an instance send it in the `x-openokr-setup-code` header of the sign-up request. Adds `OPENOKR_SETUP_CODE` (optional) and the internal setting `setup.codeHash`. No migration.

### Patch Changes

- [#215](https://github.com/open-okr/open-okr/pull/215) [`1ef74c7`](https://github.com/open-okr/open-okr/commit/1ef74c71c4801d80a6602ad87e8bc5f9413931be) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot no longer makes a separate model call to decide whether a question asks for a change. The model that chooses what to read may now prepare the change card itself, in its first round, so a question that asks for no change gets its first word sooner. A conversation opened from a page, and a provider that cannot call tools, still ask for the card first, as before.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`d63fcc6`](https://github.com/open-okr/open-okr/commit/d63fcc6d87313ab30f33aa14b342ff996fd001cb) Thanks [@agungksidik](https://github.com/agungksidik)! - The Your AI keys page follows the settings layout. All providers sit in one card with one sticky bar, and Save changes stores every key field that was filled. The bar lists the keys not saved yet and has Discard. Remove my key stays an instant action on each stored provider.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`e58f86c`](https://github.com/open-okr/open-okr/commit/e58f86ce25a8c5b1ddc71a0604d489ca10b88507) Thanks [@agungksidik](https://github.com/agungksidik)! - The API tokens page follows the settings layout. New token comes first, with Create token and any refusal in its footer. Your tokens is one list that scrolls inside the card, with a count of active tokens and Revoke on each row. Connect an agent that cannot sign in comes last. Create token and Revoke still apply at once.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`b6f85e2`](https://github.com/open-okr/open-okr/commit/b6f85e2d9d11896c61d827e3de2d7d03bfe0a383) Thanks [@agungksidik](https://github.com/agungksidik)! - Where to reach you follows the settings page layout. Delivery and How often each have a "Save changes" bar that names what is unsaved and a Discard, the primary channel is a set of tiles, linked accounts are tiles with their button beside the name, and the daily summary time is off until the summary is on.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`21e1bf9`](https://github.com/open-okr/open-okr/commit/21e1bf929baf664808a6ad0984799bc449421f24) Thanks [@agungksidik](https://github.com/agungksidik)! - The Connected agents page follows the settings layout. The heading, the count of live connections and the intro sit above the card, and the card holds only the list. Each connection is one row with its name, status, scopes, last use and a Revoke button that acts at once. The list scrolls inside the card at about five rows, and revoked connections stay listed with their reason.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`3d16d76`](https://github.com/open-okr/open-okr/commit/3d16d76328829118202cca6eb97fd470df32c6b1) Thanks [@agungksidik](https://github.com/agungksidik)! - The device authorisation page follows the settings layout. The title and intro sit above the cards. The terminal's name and scopes show side by side, and Refuse and Authorise this terminal sit in the card footer with Authorise on the right. Nothing changes in what each button does.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`045f4b0`](https://github.com/open-okr/open-okr/commit/045f4b0cda55bdc17249188a13ca0c425c513013) Thanks [@agungksidik](https://github.com/agungksidik)! - The Security page follows the settings layout. It has a header with an intro and two groups, Sign-in and Devices and data. The password button moves to the card footer, passkeys and signed-in devices are bordered lists, the one-time codes card shows an On or Off chip, and the device list scrolls inside its card at about five rows. Nothing about how sign-in, passwords, passkeys, codes, sessions or the data export work has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`3fcb905`](https://github.com/open-okr/open-okr/commit/3fcb905694584968fca581a870a3b228cfef1e11) Thanks [@agungksidik](https://github.com/agungksidik)! - Your account now follows the settings page layout: grouped cards on a 12-column grid, a "Save changes" bar in the name and profile cards that lists what is unsaved, and a danger card for deleting the account.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`c618be3`](https://github.com/open-okr/open-okr/commit/c618be31585c5bee900f81736a16dfaed3e31019) Thanks [@agungksidik](https://github.com/agungksidik)! - The Agents and runs page now groups its cards under Run and review, The agents and History. The agents are a row of tabs that show each agent's state, schedule and write policy, with one agent's cards open at a time. The write policy is three tiles that are saved with a Save changes button (with Discard), and choosing Scoped direct still asks for confirmation. Each instruction stage is its own card with Save a new version, and the proposals, version history and recent runs lists scroll inside their cards. Running an agent, turning it off or on, applying or dismissing proposals, stopping a run and binding a scope still apply at once.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`d60f6b0`](https://github.com/open-okr/open-okr/commit/d60f6b01b53120a36e6d5775dc7c8340096593c4) Thanks [@agungksidik](https://github.com/agungksidik)! - On the AI page, each prompt is its own card with its own footer: Discard, Save a new version, and Restore the built-in on the left. A new version that fails its evaluation set is still refused, and the footer names the checks it failed. Privacy and egress saves through its own footer with Discard. The external agent calls and ratings lists scroll inside their cards, and they sit under a new Usage by agents and members heading. Nothing about how prompts, privacy settings or usage are stored has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`8c69dab`](https://github.com/open-okr/open-okr/commit/8c69dab58529ca766de5752681aaef81cb3b1832) Thanks [@agungksidik](https://github.com/agungksidik)! - The AI page title and intro now sit above the cards. Providers are one row of tabs, each showing whether the provider is on and whether its key works, with one provider card open at a time. In the card, storing, replacing, testing or removing the key applies at once, and the settings (use this provider, members' own keys, base URL) are saved with a Save changes button that lists what is not saved yet. Nothing about how keys or providers are stored has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`f139836`](https://github.com/open-okr/open-okr/commit/f139836ec0c1c9df63ecf9cb5cd56c03186ef0dc) Thanks [@agungksidik](https://github.com/agungksidik)! - On the AI page, the assists (Features) share one Save changes button that lists which ones are not saved yet and saves only the ones that changed. Each tier under Tier routing is its own card with its own Save changes, and Back to the default sits in the card header. The Models and Budgets forms open from an Add a model or Set a budget button in the card header. The cards are grouped under Models, Tier routing, Spend and limits and Behaviour headings. Nothing about how routes, models, budgets or assists are stored has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`3ffc8a7`](https://github.com/open-okr/open-okr/commit/3ffc8a7a0d6f052a127adddac0c9ead1f268090e) Thanks [@agungksidik](https://github.com/agungksidik)! - On the AI page, a provider that has no configuration yet no longer offers a key Store that can only be refused. The key field and Store are disabled with a line telling the administrator to tick "Use this provider" and save first.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`c0337c2`](https://github.com/open-okr/open-okr/commit/c0337c2b303e9148a25c8830f9557ae55a9ea2b8) Thanks [@agungksidik](https://github.com/agungksidik)! - The Audit trail page follows the settings layout. The title and intro sit above three cards: Check the chain with its button in the header, Browse and export the trail with the filters on the 12-column grid and Export and Show in the card footer, and the rows, which scroll inside their card with the column names kept in view. Nothing about verification, filtering or export has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`b600620`](https://github.com/open-okr/open-okr/commit/b6006206f94927aeebe3718923eb95c9449bd4fb) Thanks [@agungksidik](https://github.com/agungksidik)! - Backups has a short intro under its title. The explanations now sit under each card's title, and the guide links sit at the right of the Restoring and This instance's backups headers. The passphrase and Include files each take a full row, and Export workspace is a button in the card footer. The Archives taken list scrolls inside its card.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`4db69fc`](https://github.com/open-okr/open-okr/commit/4db69fc3bde7f437a003d62b75ce98ed801e7fb3) Thanks [@agungksidik](https://github.com/agungksidik)! - The Notifications and channels page follows the settings layout. Each provider is one card with its logo and status, the credential boxes sit on the 12-column grid, and a footer says what is not saved yet, with a Discard button and the Connect button. WhatsApp templates and the reminder mapping are two cards, and the long lists scroll inside their cards. The shared save bar accepts a custom button label. The browser no longer offers saved passwords or earlier entries in the provider credential boxes. Connecting, testing, syncing and mapping work as before.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7595a96`](https://github.com/open-okr/open-okr/commit/7595a960b6c13441404cb63a04de2fa0a4a537b8) Thanks [@agungksidik](https://github.com/agungksidik)! - Agent connections shows its explanation under the page title and keeps one Connections card. The list scrolls inside the card after about five rows, and the Newer and Older links stay. Ending a connection now asks in a panel inside its row instead of a browser dialog, with the same wording.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`b84fcb8`](https://github.com/open-okr/open-okr/commit/b84fcb8d3a67d669f0fe0bffd164f54f6a3364ac) Thanks [@agungksidik](https://github.com/agungksidik)! - The Deleted items page follows the settings layout. The explanation now sits under the page title, and the What can come back card holds one list that scrolls inside the card when it is long. Restore still applies at once on each row, and a refusal still shows under the button and in a toast.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`2074b11`](https://github.com/open-okr/open-okr/commit/2074b11f148b2f54403cf840f4796ff4ee864eef) Thanks [@agungksidik](https://github.com/agungksidik)! - The Directory sync page follows the settings layout. The title and intro sit above the cards, SCIM endpoint is a card of its own, and Generate SCIM token sits in the card footer beside the sentence that it replaces any existing token. The endpoint address now has a copy button at its right end, from a new `CopyField` in the interface kit: a check mark shows when it is copied, and where the browser refuses the clipboard the address is selected for copying by hand. Nothing about SCIM tokens or provisioning has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`96276cb`](https://github.com/open-okr/open-okr/commit/96276cb08a2ebcbd3de84ee8cd62e8bbe0f60231) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin, General follows the settings page layout. It has an intro and three groups, Workspace, This instance and Actions. Each settings card ends in one "Save changes" bar that names what is not saved yet and offers Discard, and Reset to defaults moves to the card header. The fields sit on a 12-column grid, and Close this workspace is drawn as a danger card.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`90b8d35`](https://github.com/open-okr/open-okr/commit/90b8d3532dc6194604641537f2da997e6cba2969) Thanks [@agungksidik](https://github.com/agungksidik)! - The Import page has an intro sentence under its title. The "Workspace archive" heading is gone and the archive card says where to take an archive. The wizard buttons are smaller, and the column list and Recent runs scroll after about five rows. Every step and message is unchanged.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`01d9c95`](https://github.com/open-okr/open-okr/commit/01d9c957d26572a9b7d8cacd52760b248a45031e) Thanks [@agungksidik](https://github.com/agungksidik)! - The Invitations page follows the settings layout. One sentence under the page title says what the page is for. Each of the three create cards has its fields on a grid and its button in a footer, with a refusal shown on the left of the footer. The Issued list shows a count and scrolls inside its card when it is long. Revoke still asks first.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`e857c25`](https://github.com/open-okr/open-okr/commit/e857c25b1fface696aedf6cab91f059fbaa99396) Thanks [@agungksidik](https://github.com/agungksidik)! - Nudge volume now has two groups: The last 30 days, and Controls. The noisiest rules list scrolls inside its card after about five rows, and each rule's switch, channel, quiet mode setting and ladder sit on an aligned grid.
  
  Every control still applies at once, with its own spinner and no Discard.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`d74f59a`](https://github.com/open-okr/open-okr/commit/d74f59ab430f10b2803e1dec8247d83f5321c6ae) Thanks [@agungksidik](https://github.com/agungksidik)! - The Plan and seats page follows the settings layout. The cards sit under three headings: Your plan, Usage and Change plan. The list of who holds a seat scrolls inside its card at about five rows. Monthly and Yearly is a switch at the right of the Plans card header. Upgrade, Move to this plan, Buy credits, Manage billing and Move to Free still apply at once, and nothing about plans, seats or billing has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`89bed5d`](https://github.com/open-okr/open-okr/commit/89bed5d448f0951614a744a4403012e32bae906c) Thanks [@agungksidik](https://github.com/agungksidik)! - The Practice page follows the settings layout. The profile card applies a profile at once with its own button, and every setting below is saved together through one sticky bar with Discard. A value saved back to its profile's value clears the override instead of storing a copy. Applying a profile waits until unsaved changes are saved or discarded. The profile comparison marks each value that differs from Recommended with a highlight instead of tinting whole cells, on columns of equal width.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`22c7b6f`](https://github.com/open-okr/open-okr/commit/22c7b6f34bc0be759977d1a8e7c21e459615289b) Thanks [@agungksidik](https://github.com/agungksidik)! - The Rhythm page follows the settings layout. Every card is saved together through one sticky bar with Discard, and Reset to defaults fills the defaults into the form without saving. The cards sit under section headings, and terminology shows Concept, Singular and Plural as three columns.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`29d9936`](https://github.com/open-okr/open-okr/commit/29d9936d9db49cefef69c150998ed334e3c93305) Thanks [@agungksidik](https://github.com/agungksidik)! - The Roles page follows the settings layout. The title and intro sit above the cards, the matrix card is called Permissions and says every change applies at once, and Add role moves to its header. The add form's button reads Add role instead of Save. The matrix fits its card at Compact width, and the list of who holds which role scrolls inside its card at about five rows. Nothing about what a role grants or how it is saved has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`097a4b0`](https://github.com/open-okr/open-okr/commit/097a4b07e1296be48ed7d9de30b7cf1f8e1c1c91) Thanks [@agungksidik](https://github.com/agungksidik)! - The Single sign-on page follows the settings layout. The title and intro sit above the cards, the list card is called Connections and scrolls after about five rows, and the provider form puts its fields on the 12-column grid with a footer that says what is not saved yet, a Discard button and Add provider or Save changes. Edit keeps its Cancel button. Nothing about how connections are added, changed, verified or enforced has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7e8b195`](https://github.com/open-okr/open-okr/commit/7e8b19511f0ca778b90741a4a44ca692de8b11ac) Thanks [@agungksidik](https://github.com/agungksidik)! - The Support access page follows the settings layout. The title and intro sit above three cards: Waiting for you, In here now with a red border, and Everything before, each with a short description. Let them in and No are the standard small buttons, and the list of past sessions scrolls inside its card. The banners above the content, such as the support banner, now follow the Compact or Full width setting. Nothing about how support access is granted, refused or ended has changed.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`af20c59`](https://github.com/open-okr/open-okr/commit/af20c59d4294ea7b7e16912cd09959333125ff0b) Thanks [@agungksidik](https://github.com/agungksidik)! - The Webhooks page puts its explanation under the title and keeps the list of webhooks in a card that scrolls after about five rows. The add form and a webhook's Settings each end in a footer with Discard and the save button.
  
  On a webhook's page, Send test, Turn on or off, Take it over, Rotate secret and Remove sit in an Actions card and apply at once. Rotate secret and Remove ask on the page instead of in a browser dialog. The signing secret still shows once after it is made.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`ee5c60e`](https://github.com/open-okr/open-okr/commit/ee5c60eba2f9e294809e2485eca116c99ef23f6e) Thanks [@agungksidik](https://github.com/agungksidik)! - Sign-in, sign-up and the session check work again under `next dev`. They failed with a 500 because the caller-address step copied the request in a way only the production server accepted.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`d333b42`](https://github.com/open-okr/open-okr/commit/d333b42d72dbf89ee7905a0421603532bc93c781) Thanks [@agungksidik](https://github.com/agungksidik)! - On the board, a keyboard drop is announced as dropped only after the server accepts it. A refused drop is announced as refused, with the card's original place, instead of being heard as a success first.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7f36cc6`](https://github.com/open-okr/open-okr/commit/7f36cc67b39d0cc40badb2c681f2f7e8ba494b3c) Thanks [@agungksidik](https://github.com/agungksidik)! - `okr mcp` refuses a profile address that is not https (except localhost) and refuses to follow a redirect, so the agent token is only sent to the address in the profile.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`fda23ff`](https://github.com/open-okr/open-okr/commit/fda23ffacca9011ffe1d161a817a24419766bc8c) Thanks [@agungksidik](https://github.com/agungksidik)! - After a check-in is saved in the objective drawer, keyboard focus moves to the History tab and the confirmation is announced after it. Before, focus fell to the page and a screen reader read the page over the confirmation, so it was never heard.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`bfeb03c`](https://github.com/open-okr/open-okr/commit/bfeb03c9de6ba8dccd9d75b5cc7f0d3bef7c4e79) Thanks [@agungksidik](https://github.com/agungksidik)! - Undoing a check-in the copilot applied now puts the key result back to the value it had before, and the objective's progress with it. Before, a key result whose history was dated earlier than its baseline row went back to the baseline.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`fd3488d`](https://github.com/open-okr/open-okr/commit/fd3488d4ed10a886c57297f713ce3ae432c002f9) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot's answer shows its sources as numbered chips with a numbered list, and every source link now opens the right page.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`a2040f6`](https://github.com/open-okr/open-okr/commit/a2040f6c19093298a8d01ee928989f1f99d72835) Thanks [@agungksidik](https://github.com/agungksidik)! - On GPT-6 Luna the copilot again proposes a change for a request that gives no reason, such as "move the handover note task to done". The proposal prompt no longer tells the model to leave its one-sentence explanation empty.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`e5ff0d2`](https://github.com/open-okr/open-okr/commit/e5ff0d24f61fcd4ecd56c76c78811e85618de9f8) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot now sees which cycle an objective belongs to, reads this quarter's objectives before older ones, and reads a KPI's values as that KPI's.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`098b47d`](https://github.com/open-okr/open-okr/commit/098b47d67dca319d65d5c159e963b4954999148b) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot knows who is asking, so "my check-in" and "my key result" mean the asker's, and the answer sees up to 1,600 characters of each record it read, which keeps a key result's value and a KPI's latest record in view.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`0c04241`](https://github.com/open-okr/open-okr/commit/0c042419ce855002f6a526d4cfddc36cce577145) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot panel shows each question above its answer in every thread, including after a reload.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`002609a`](https://github.com/open-okr/open-okr/commit/002609aae6cd848417ffb9a41c1d8e3392ae8e3d) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot panel now words the reason it did not answer (AI off, no plan, cost cap, provider error, stopped partway) from the message catalogue, so a Malay reader no longer gets those reasons in English. `copilot.thread` and `copilot.availability` also return a reason code and its values beside the English sentence, which is unchanged.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`18e56ce`](https://github.com/open-okr/open-okr/commit/18e56ce1777e8b0b5ae1373fd52af0908e15d174) Thanks [@agungksidik](https://github.com/agungksidik)! - The copilot panel offers "Ask about this objective" (or KPI, initiative, task) on a record's page and on the objective drawer. It starts a conversation about that record, and the copilot reads the record as you, so it never sees more than you can.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`fee1151`](https://github.com/open-okr/open-okr/commit/fee1151fdf89ae5a90cb2f2870ab4cae2b82c13f) Thanks [@agungksidik](https://github.com/agungksidik)! - The upgrade step that queues old content for indexing no longer queues content whose indexing job is already waiting, so a fresh seed no longer pays for the same embedding twice.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`4be423f`](https://github.com/open-okr/open-okr/commit/4be423f88f9c95172ceee30faef86df01c7e1a2b) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKR Coach and the OKR Champion now start with the workspace's time zone, as a human member does.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`1cbaff0`](https://github.com/open-okr/open-okr/commit/1cbaff0ff57e7e9a2010e82fa326943a001d969a) Thanks [@agungksidik](https://github.com/agungksidik)! - The recent messages list on Admin, Channels no longer shares a React key between two messages sent in the same millisecond.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`41df24a`](https://github.com/open-okr/open-okr/commit/41df24ad2126460e0f977d7f114bc99ff803f183) Thanks [@agungksidik](https://github.com/agungksidik)! - The command palette lists what you opened lately first, and a tab row narrows it to objectives, key results, KPIs, initiatives, tasks or people. Recents are kept in your browser, per device. A thing you can no longer open, or that was deleted, is left out. On a new device the list starts from what you changed last. A recent match is lifted in the results, never above an exact title match.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`3a8e7a0`](https://github.com/open-okr/open-okr/commit/3a8e7a002a9142115f634437328af24cc3769f8b) Thanks [@agungksidik](https://github.com/agungksidik)! - The Google-style and Radical Focus profiles on the practice screen link to the work they follow, and METHOD.md section 12.2 lists the same two links. No rule, threshold or setting changes.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`9ac4eb8`](https://github.com/open-okr/open-okr/commit/9ac4eb842ef9d743b65bcb513d1a3ef7d691bc04) Thanks [@agungksidik](https://github.com/agungksidik)! - Only an Owner, an Admin or the cycle's named facilitator can now change the input pack: mark an item gathered, write its note or confirm distribution. Everybody else sees the pack read only, with a line naming who may change it. The same rule applies through the API, the command line and agents.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`e9849a1`](https://github.com/open-okr/open-okr/commit/e9849a16971996829cce270fb33972a9757e7547) Thanks [@agungksidik](https://github.com/agungksidik)! - The Helm chart's notes say the instance has not been set up only on a first install, and tell an upgrade how to check that setup finished.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`ce4d2c0`](https://github.com/open-okr/open-okr/commit/ce4d2c0e03a59889fac3f087a8eed03f5a6d6a4e) Thanks [@agungksidik](https://github.com/agungksidik)! - A member who has no role can no longer change a cycle's input pack. Before, such a member (as the demo personas and some older or imported members are) was treated as holding edit on the workspace and could mark items and confirm distribution. Only the Owner, an Admin, a role that grants edit on the workspace, or the cycle's facilitator with a Member role or above may change it, as the design says. The cycle page shows the pack read only to a member with no role.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`085b78d`](https://github.com/open-okr/open-okr/commit/085b78d435cb2738598eabecf3fec6cd0928fc25) Thanks [@agungksidik](https://github.com/agungksidik)! - A KPI period's value can be removed through the API, which lets the copilot's undo remove a value it recorded.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`951ee89`](https://github.com/open-okr/open-okr/commit/951ee8990612ff114bf9ebf28e58ae1b33f0b1cd) Thanks [@agungksidik](https://github.com/agungksidik)! - Thirteen Malay strings read more naturally: the copilot's step summaries say the search has finished, escalation and key result use the words the rest of the Malay text uses, and a few sentences follow their English more closely.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7aa291d`](https://github.com/open-okr/open-okr/commit/7aa291db943c47a9fe3fb156e2a4d2a2746eddf2) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin pages now have one main landmark. The admin layout drew a second `main` inside the app shell's, so a screen reader announced two. The inner one is now a plain container and the skip link still lands on the shell's `main`.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`0815d1e`](https://github.com/open-okr/open-okr/commit/0815d1e00240fd780c7b1bc31afe80ce31f42181) Thanks [@agungksidik](https://github.com/agungksidik)! - ./openokr upgrade keeps the newest three backups on macOS too. The pruning step used a GNU-only option of head, so on macOS it printed an error and removed nothing.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`02ae36c`](https://github.com/open-okr/open-okr/commit/02ae36cddb0b0878d31e8e014aa1a55977035417) Thanks [@agungksidik](https://github.com/agungksidik)! - Better Auth is updated from 1.7.18 to 1.7.22, which includes fixes to session cookie expiry on sign-out and to SAML assertion clock skew.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`a7469eb`](https://github.com/open-okr/open-okr/commit/a7469eb7f8a5abc9a104c90a9bffd4b954b94f1b) Thanks [@agungksidik](https://github.com/agungksidik)! - A participant in a live session now hears the new step announced by a screen reader when the facilitator moves the session on, for example "Step 2 of 4: Discuss what dropped". Focus does not move.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`14a99fd`](https://github.com/open-okr/open-okr/commit/14a99fd3193834996d891c71ce5ea87064f49327) Thanks [@agungksidik](https://github.com/agungksidik)! - After a reload, the theme, density and width controls show the stored choice as selected rather than the defaults. The role matrix is wide enough for its longest level name in English and Malay.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`e6f8399`](https://github.com/open-okr/open-okr/commit/e6f839933f8bf3d8c74aa55080d2d04b2c501bec) Thanks [@agungksidik](https://github.com/agungksidik)! - Branding's save bar becomes a shared settings component and its fields follow a 12-column grid.

- [#215](https://github.com/open-okr/open-okr/pull/215) [`58453af`](https://github.com/open-okr/open-okr/commit/58453af53e4c1c7e053523e0e88d9dfda193487a) Thanks [@agungksidik](https://github.com/agungksidik)! - Scrolling row lists on the settings pages keep a small gutter between the rows and the scrollbar. The Send again button on a failed webhook delivery sizes to its label instead of the full row.
- Updated dependencies [[`d63fcc6`](https://github.com/open-okr/open-okr/commit/d63fcc6d87313ab30f33aa14b342ff996fd001cb), [`e58f86c`](https://github.com/open-okr/open-okr/commit/e58f86ce25a8c5b1ddc71a0604d489ca10b88507), [`b6f85e2`](https://github.com/open-okr/open-okr/commit/b6f85e2d9d11896c61d827e3de2d7d03bfe0a383), [`3fcb905`](https://github.com/open-okr/open-okr/commit/3fcb905694584968fca581a870a3b228cfef1e11), [`d60f6b0`](https://github.com/open-okr/open-okr/commit/d60f6b01b53120a36e6d5775dc7c8340096593c4), [`b600620`](https://github.com/open-okr/open-okr/commit/b6006206f94927aeebe3718923eb95c9449bd4fb), [`4db69fc`](https://github.com/open-okr/open-okr/commit/4db69fc3bde7f437a003d62b75ce98ed801e7fb3), [`2074b11`](https://github.com/open-okr/open-okr/commit/2074b11f148b2f54403cf840f4796ff4ee864eef), [`90b8d35`](https://github.com/open-okr/open-okr/commit/90b8d3532dc6194604641537f2da997e6cba2969), [`af20c59`](https://github.com/open-okr/open-okr/commit/af20c59d4294ea7b7e16912cd09959333125ff0b), [`3a8e7a0`](https://github.com/open-okr/open-okr/commit/3a8e7a002a9142115f634437328af24cc3769f8b), [`14a99fd`](https://github.com/open-okr/open-okr/commit/14a99fd3193834996d891c71ce5ea87064f49327), [`e6f8399`](https://github.com/open-okr/open-okr/commit/e6f839933f8bf3d8c74aa55080d2d04b2c501bec)]:
  - @openokr/ui@0.9.0
  - @openokr/method@0.9.0
  - @openokr/agents@0.9.0
  - @openokr/core@0.9.0
  - @openokr/adapters@0.9.0
  - @openokr/config@0.9.0
  - @openokr/formats@0.9.0

### Known issues

Found by the checks on a 0.9.0 image and to be fixed in 0.9.1 (`docs/plans/release-0.9.0.md` §7.1):

- A member with the Viewer role can create a task or a session in a space they belong to, and a Viewer who champions an objective can add a key result to it. Initiatives and KPIs are refused as they should be, though the "+ New" menu still offers them.
- Safari on an instance served over plain `http://` loads without its styles and cannot sign in. Instances behind TLS, as the Compose target serves them, are not affected.
- The copilot's first word takes about 11 seconds on GPT-6 Luna for a question that asks for no change.
- The Goals page with about 1,000 objectives pauses for about a second when a change starts and again when it is saved.
- The board offers the move handle on cards a member may only view. Moving one is refused, the card goes back, and a screen reader now hears the refusal.
- The copilot gives no card for "create a task", and may link a different key result than asked when creating an initiative.

## 0.8.1

### Patch Changes

- [#212](https://github.com/open-okr/open-okr/pull/212) [`58f4683`](https://github.com/open-okr/open-okr/commit/58f4683d243c88945938d97a5f67be51380279e5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a phone, the "Connect your AI agent" pill on Home now fits the screen. It was wider than a 390 pixel screen and was cut off on both sides; below 640 pixels its label is a size smaller and the agents' marks move to a line of their own under it.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`7ddce9e`](https://github.com/open-okr/open-okr/commit/7ddce9e0b383bd781f36acf52f7543abf4b80edd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Ask in Slack, Microsoft Teams, WhatsApp and Telegram now answers. Every Ask replied "I have no language model configured, so I cannot answer that yet", whatever the workspace had set up, because the command recorded the question and never asked the copilot. It now goes through the copilot as the browser panel does: the answer, then the passages it stood on, numbered as the answer cites them, and the question and answer are kept in the member's copilot conversations. With AI off, the reply says why and lists the passages that match, as the panel does.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`9b51a36`](https://github.com/open-okr/open-okr/commit/9b51a3616b5733af1d0cad750827d1c1948681f3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `./openokr up` now says "Open … to finish setup" only while setup is unfinished. On an instance that was already set up it printed the same line on every start, which sent operators looking for a wizard that is closed; it now says the instance is ready and where.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`bc0333f`](https://github.com/open-okr/open-okr/commit/bc0333f3f1405fcb97e1775b331ced5191c3a484) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every finished copilot answer has a Copy button, and the last one has Retry when it stopped, was cut short or failed, which asks the same question again. When a proposed change cannot be applied, the reason shows on that card rather than at the end of the conversation, and an applied card links to the objective, key result, initiative or task it made; `copilot.proposals` now returns that link as `href`. Deciding on a card no longer blocks asking a question, and an answer arriving no longer blocks the cards.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`63503f4`](https://github.com/open-okr/open-okr/commit/63503f410785091bd6a340d676a46aa74df8e545) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's answer now appears as it is written. On every deployment that runs background work, which is the usual setup, the answer was produced in the background and arrived in one piece at the end, so the panel stayed empty for several seconds. The words now come through as the model writes them. A streamed answer also records its token count and cost when the provider reports them, as a whole answer always did. If the provider stops partway, the words that arrived are kept and the panel says the answer stopped early.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`02d42f9`](https://github.com/open-okr/open-okr/commit/02d42f990f932a8c8334a20a3bb4c1fa7eb003a3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's question box is one rounded box with its button inside, the way current chat products draw it. It starts as one line and grows as you type, up to 40% of the panel, then scrolls. Enter sends, Shift+Enter starts a new line, and the Enter that confirms a word in a Japanese, Chinese or Korean input method no longer sends a half-typed question. You can type your next question while an answer is still arriving. The send button turns into Stop in the same place while the answer can be stopped, and Stop now stops an answer the server is writing in the background as well. If a question does not reach the copilot, it comes back to the box with the reason under it, rather than being lost.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`3f45fd5`](https://github.com/open-okr/open-okr/commit/3f45fd5bfd167b4e975bb7bb6228b0f31668d8b6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot keeps your conversations apart. New chat in the panel's header starts an empty conversation, so a new topic is no longer asked inside an old one (which also sent the old turns to the model). History lists your conversations grouped by when you last used each, Today, Yesterday, This week and Earlier, with the open one marked, and you can delete one after confirming it in its row. The open conversation is in the page's address, so a reload or Back brings it back. The new `copilot.deleteThread` action, in the REST API, the command line and the agent tools, deletes one of your own conversations; it needs the destructive scope, and it is recorded in the audit log.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`98c1521`](https://github.com/open-okr/open-okr/commit/98c1521b97b43d52dab0b1b02ff5b250ccdc1c8b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot panel is more useful when it is empty, when AI is off and when it is capped. An empty panel offers four questions to ask with one press. With AI off, the passages that match a question and the reason no answer was written stay on screen after the turn ends, rather than vanishing, because with AI off they are the answer. Whoever can turn AI on is linked to the page that does it: the AI settings, the plan, or their own AI keys where the workspace takes them. A capped copilot says when it can answer again. And a failure to check whether the copilot can answer now makes the copilot say it cannot answer right now, instead of taking every page of the workspace down with it.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`585b955`](https://github.com/open-okr/open-okr/commit/585b955f3b6bb395e3c4ef92989beae7e3389254) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's answers show their formatting. Bold, italics, inline code, bullet and numbered lists, line breaks and code blocks are drawn as such, instead of the asterisks and dashes the model wrote, and a code block has its own Copy button once it is complete. A link or a web address in an answer stays plain text, because a model can repeat a link somebody planted in a passage, or invent one; the answer's sources are linked from what the search found. While an answer arrives, a marker that is not closed yet shows as typed until it is.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`b5d0807`](https://github.com/open-okr/open-okr/commit/b5d0807cd60a20069ac6bf1a807e32431e584f0f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot panel is wider and works from the keyboard. It is 512 pixels wide in both densities, where compact used to squeeze it to 320, and Expand widens it to 768 pixels, which the browser remembers. On a phone it fills the screen and keeps clear of the notch and the home bar. Escape closes it and puts focus back on Ask, and so does the close button; Escape is left to the box while something is typed in it. After each question, focus stays in the box for the next one. For screen readers the conversation is a log, and a finished answer, a stop or an error is announced once rather than word by word.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`a27b0ef`](https://github.com/open-okr/open-okr/commit/a27b0efe89dd76d213c7f97d1cb8742938e60002) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - While the copilot works on an answer, the panel now says which step it is on: searching your workspace, how many passages it found, preparing a change for you to review (only when it will really try), and writing the answer. Each step is the run's own and is worded from the panel's catalogue in English or Malay, never by the model. With AI off, it says what it searched and found, and nothing that suggests a model is working.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`c21a44a`](https://github.com/open-okr/open-okr/commit/c21a44af073efb4059bb316947db85742b5b40b1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot reads its answers more carefully on GPT-6 Luna, the default model on OpenRouter. It no longer reads somebody else's check-in or objective back to you as yours: when the passages do not show which is yours, it says so. When it has prepared a change card, its answer says so first instead of saying the information is missing. It no longer proposes work behind a different key result from the one you named. Answers may use bold, lists and inline code, and never headings, tables or links.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`d73d263`](https://github.com/open-okr/open-okr/commit/d73d26331471fcfa42cca2617a91c70ddd28e7b0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When the copilot drops a proposal it could not use, the server log now says why. One line per drop names the reason (`not_offered`, `no_reason`, `fields_refused`, `build_refused` or `provider_error`), the action the model named, the provider and the model, and never the person's request, the fields or the model's reply. A request the model reads as a question writes nothing. `pnpm ai:evaluate` prints the same reason beside a fixture that expected a proposal and got none.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`419cd46`](https://github.com/open-okr/open-okr/commit/419cd4685a9f0f0eed92fc9eec9bc30c05ab559d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's answer now knows whether it made a change card. It used to write the answer while the card was still being prepared, so it could say "I cannot create objectives" right above a working card. The card is now prepared first and shown as soon as it exists, and the answer is told what it proposes, so it refers to the card instead of denying it. When no card was made for a request to change something, such as a check-in, the answer says plainly that the copilot cannot make that change yet and where you make it yourself. The first words of an answer arrive one to three seconds later than before, the time it takes to prepare the card. A run delivered twice no longer makes a second card.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`05f9b36`](https://github.com/open-okr/open-okr/commit/05f9b36064811d4e5121dd1780e33efbbbc8ef08) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot proposes changes again on OpenRouter and OpenAI. Asked to create an objective, a key result, an initiative or a task, it proposed nothing, and said nothing about why. Those providers fill a structured reply strictly, and the reply's fields were an object with nothing declared in it, so they came back empty and every proposal was dropped. The reply now names every field the offered actions take, and a proposal missing one the action needs is refused where it is read. `pnpm ai:evaluate --provider openrouter` runs the live smoke test against OpenRouter.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`d92761b`](https://github.com/open-okr/open-okr/commit/d92761b08e69372496d2efdedb197d29b40ce94c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stop now stops the copilot's answer. On every deployment that runs background work, which is the usual setup, pressing Stop only stopped the panel listening: the answer carried on and arrived anyway. The panel now tells the run to stop, the run ends at the next piece it writes, and the words that had arrived are kept as a stopped answer. Nothing more is generated, so nothing more is paid for. A stop pressed while the copilot is still searching ends the run before it spends anything.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`d7b4997`](https://github.com/open-okr/open-okr/commit/d7b4997c4d459941cca7dbd479df5e3f485e824c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - After Stop, the copilot keeps the words it had already written on screen as a stopped answer, also on deployments that answer in the background. The panel now waits the moment it takes for the answer to end and be saved, instead of looking for it before it was saved.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`8c9eaaf`](https://github.com/open-okr/open-okr/commit/8c9eaaf6a6610ef3ab9d129fdb7a327abf5f72e3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - While the copilot works on an answer, one line says what it is doing, replaced in place: searching your workspace, what it found, checking whether your question is a change it can make, writing the answer. Each step stays long enough to read. Once the words start, the steps fold into one quiet line, such as "Searched your workspace, found 3 passages", that opens to list them. Arriving text ends in a caret that goes when the answer is done. With reduced motion turned on, the caret and the line do not move. A screen reader hears "Answering", then a step at most every two seconds, then "Answer ready" or "Stopped", once each. When you stop an answer the server is writing in the background, the words that arrived stay on screen, marked Stopped, while the copilot saves them.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`b61a93a`](https://github.com/open-okr/open-okr/commit/b61a93aa81a899b6fbf506c5ca379e89602b7578) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's conversation reads like a current chat. Your question is a bubble on the right, and the copilot's answer is prose across the panel under its face, the same while it arrives and once it is saved, so the answer no longer jumps or blinks when it finishes. A change the copilot proposes sits in the turn that asked for it, not in a block after the whole conversation. The panel follows the answer as it is written unless you scroll up to read something, and Jump to latest takes you back. An opened conversation starts at its newest turn. Coming back to an answer still being written shows it once, with any card it made, rather than as two answers.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`4e5d2e4`](https://github.com/open-okr/open-okr/commit/4e5d2e4002cc66f6a890fa5cdb0b96f3721c7578) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot now proposes an initiative or a task behind a key result in any space you may edit, also when somebody else owns the objective. It used to offer only the key results of objectives you could edit, so a member who works in a space without owning its objective never got one. Its choices now come from every cycle being planned or running, the running quarter first, which is the rule the Board, the initiative screens and the objective page already use. Those pickers also put this quarter ahead of next quarter when neither has been started yet; before, next quarter came first.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`2402aca`](https://github.com/open-okr/open-okr/commit/2402acae10d5434d7af6f4addf9e02ffc254b57d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:change run` works again. 0.8.0 refused `run` as an argument it did not know, so an upgrade script written for an earlier version, which needed it, stopped halfway at the data changes. `run` is now accepted as the name of the default, which runs every script not yet complete, and the usage line says so. `run --status` is refused as a usage error, since the two ask for opposite things.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`a9b3544`](https://github.com/open-okr/open-okr/commit/a9b354416ec099c9af18c62787fdc4cd189e187b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `deploy/demo/reset.sh` now runs the data changes after the seed and before the cast accounts are made. A freshly seeded Northwind year still needed them: without them the copilot and search could not find any of the story's check-ins or key results, and some members and check-ins were missing a time zone or a reviewer.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`bf4ae58`](https://github.com/open-okr/open-okr/commit/bf4ae5818f1d97dff8f1e42a10192e3d56d75593) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Check-ins, key results and blockers now reach search and the copilot. Each of these writes recorded its activity against the objective or the space, and only that was indexed, so no check-in, and no key result or blocker after it was created, could be found by search or used by the copilot to answer a question. Objectives and key results created by carrying kept objectives into the next cycle, or by launching a KPI's recovery, are indexed too. After upgrading, run the data changes (`./openokr data-change`, or `pnpm db:change`) to queue what was written before: data change 0035 queues every check-in, key result, blocker and objective that neither index holds, and the relay indexes them in the background. An instance whose AI provider can embed text pays for those embeddings once.

- [#211](https://github.com/open-okr/open-okr/pull/211) [`158d140`](https://github.com/open-okr/open-okr/commit/158d1408fb7eb6c79b285112f97140c68ba1c8c9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On the cycle's Prepare phase, saving the first note on an empty input-pack item now marks that item gathered, so the item no longer reads Missing right after you record where it is. After that only the box beside the item changes its status, so editing a note never moves it. The box now looks like a checkbox you can press, with a hover state and a tooltip naming what pressing it does, and the ticks on the input pack and the phase list are drawn as icons rather than a text character.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`6150a62`](https://github.com/open-okr/open-okr/commit/6150a626c35b4674e0413affba1441f4004b9bc7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Accepting a personal invitation now confirms your email address on every surface, not only on the join page. Accepting it through the REST API, the `okr` command line or an AI agent joined the workspace but left the address unconfirmed, although the invitation reaching that mailbox proves it just as well. The address is confirmed a moment after the acceptance, by the background relay, and the instance's audit trail records it as confirmed by invitation. A shared workspace link still confirms nothing.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`b30346d`](https://github.com/open-okr/open-okr/commit/b30346db74bdc5cd87d6d920224f915ce466023e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On OpenRouter, the fast and balanced AI tiers now default to GPT-6 Luna, and the deep tier stays on Claude Sonnet 4.5. Luna costs about a thirtieth of Sonnet 4.5 and, run live, passed every capability's evaluation set and filled every copilot proposal. This changes only a workspace or deployment that never chose a model: a model picked on the AI page, or in `ai.deployment.tierModels`, is kept. The recovery-title assist also gets more room to reply, because a reasoning model spends part of that budget thinking and ran out of it.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`964c39c`](https://github.com/open-okr/open-okr/commit/964c39cf144eb10b44cf0df6bedd52a9d4a958d9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The operator console now says when workspaces are missing from its list because they were made before the instance became a cloud, and offers Adopt now. Turning the cloud flag on after workspaces existed showed "0 tenants" until the hourly adoption ran. Adopt now runs the same adoption as `pnpm cloud:adopt`, only for an operator, and writes an instance audit entry naming who pressed it. An instance with no workspaces at all keeps its empty state.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`8177ed6`](https://github.com/open-okr/open-okr/commit/8177ed64d0e5a6eb380f2ad573e9811820e19daa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a phone, the footer band at the foot of every screen now ends the page instead of staying on screen. Its two lines took 63 pixels of a phone's height on every screen, on top of the tab bar. On a wider screen it still stays in view as the page scrolls.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`e8a00af`](https://github.com/open-okr/open-okr/commit/e8a00afb930e2377b8ef3e9db6cdbe59e47a01ae) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review's stage list now draws a passed stage's tick as an icon in the same colours as the cycle page's input pack, so it reads correctly in dark mode. It was a text character drawn in whatever colour its font chose.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`8a4d298`](https://github.com/open-okr/open-okr/commit/8a4d29896b8f1c2b68d7448dbb9f5461a131999b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On Admin, Roles and permissions, each level in the matrix now shows in full. The columns shrank until "Manage" read "Man"; each choice is now as wide as its longest level, in English and in Malay, and the table scrolls sideways when the screen is too narrow for all of them.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`ec29e46`](https://github.com/open-okr/open-okr/commit/ec29e468c70a516e2f119b48a5be2382f9f46596) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - SAML sign-in reads its responses with `fast-xml-parser` 5.12.0. The version before it could spend CPU time that grows with the square of the input on a response holding an unclosed tag, so a crafted response could slow the server down. Nothing changes in how sign-in behaves.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`80c3e41`](https://github.com/open-okr/open-okr/commit/80c3e419be06ffa4e81033d8f9b790846a671699) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Sign out in the avatar menu is now a menu item like the rows above it, so the arrow keys reach it and Enter signs you out. Before, it was a plain button inside the menu that the arrow keys went past, and only Tab found it.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`c8bb20e`](https://github.com/open-okr/open-okr/commit/c8bb20ef735e1cf7f2f7bbef48e14daa7bc6bc97) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Signed-out pages, such as sign-in, sign-up, password reset and the email confirmation page, now use the browser's language when OpenOKR ships it, today English and Malay. A Malay browser on an English instance used to read them in English. A browser in any other language reads them in the instance's language, as before. Once signed in, the member's own language and then the workspace's still decide.
- Updated dependencies [[`7ddce9e`](https://github.com/open-okr/open-okr/commit/7ddce9e0b383bd781f36acf52f7543abf4b80edd), [`bc0333f`](https://github.com/open-okr/open-okr/commit/bc0333f3f1405fcb97e1775b331ced5191c3a484), [`63503f4`](https://github.com/open-okr/open-okr/commit/63503f410785091bd6a340d676a46aa74df8e545), [`3f45fd5`](https://github.com/open-okr/open-okr/commit/3f45fd5bfd167b4e975bb7bb6228b0f31668d8b6), [`98c1521`](https://github.com/open-okr/open-okr/commit/98c1521b97b43d52dab0b1b02ff5b250ccdc1c8b), [`585b955`](https://github.com/open-okr/open-okr/commit/585b955f3b6bb395e3c4ef92989beae7e3389254), [`b5d0807`](https://github.com/open-okr/open-okr/commit/b5d0807cd60a20069ac6bf1a807e32431e584f0f), [`a27b0ef`](https://github.com/open-okr/open-okr/commit/a27b0efe89dd76d213c7f97d1cb8742938e60002), [`c21a44a`](https://github.com/open-okr/open-okr/commit/c21a44af073efb4059bb316947db85742b5b40b1), [`d73d263`](https://github.com/open-okr/open-okr/commit/d73d26331471fcfa42cca2617a91c70ddd28e7b0), [`419cd46`](https://github.com/open-okr/open-okr/commit/419cd4685a9f0f0eed92fc9eec9bc30c05ab559d), [`05f9b36`](https://github.com/open-okr/open-okr/commit/05f9b36064811d4e5121dd1780e33efbbbc8ef08), [`d92761b`](https://github.com/open-okr/open-okr/commit/d92761b08e69372496d2efdedb197d29b40ce94c), [`8c9eaaf`](https://github.com/open-okr/open-okr/commit/8c9eaaf6a6610ef3ab9d129fdb7a327abf5f72e3), [`b61a93a`](https://github.com/open-okr/open-okr/commit/b61a93aa81a899b6fbf506c5ca379e89602b7578), [`4e5d2e4`](https://github.com/open-okr/open-okr/commit/4e5d2e4002cc66f6a890fa5cdb0b96f3721c7578), [`bf4ae58`](https://github.com/open-okr/open-okr/commit/bf4ae5818f1d97dff8f1e42a10192e3d56d75593), [`158d140`](https://github.com/open-okr/open-okr/commit/158d1408fb7eb6c79b285112f97140c68ba1c8c9), [`6150a62`](https://github.com/open-okr/open-okr/commit/6150a626c35b4674e0413affba1441f4004b9bc7), [`b30346d`](https://github.com/open-okr/open-okr/commit/b30346db74bdc5cd87d6d920224f915ce466023e), [`964c39c`](https://github.com/open-okr/open-okr/commit/964c39cf144eb10b44cf0df6bedd52a9d4a958d9), [`ec29e46`](https://github.com/open-okr/open-okr/commit/ec29e468c70a516e2f119b48a5be2382f9f46596), [`80c3e41`](https://github.com/open-okr/open-okr/commit/80c3e419be06ffa4e81033d8f9b790846a671699)]:
  - @openokr/core@0.8.1
  - @openokr/agents@0.8.1
  - @openokr/ui@0.8.1
  - @openokr/adapters@0.8.1
  - @openokr/config@0.8.1
  - @openokr/formats@0.8.1
  - @openokr/method@0.8.1

## 0.8.0

### Minor Changes

- [#205](https://github.com/open-okr/open-okr/pull/205) [`637677f`](https://github.com/open-okr/open-okr/commit/637677f243e15e15a43f9851b207a1381e662ada) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The avatar menu says who is signed in. Its circle shows your own picture or initials rather than the workspace's, and it opens with your name, the email you sign in with and your role in the workspace, marked Guest, Demo account or Support access where that applies, leading to Your account. `people.readMember` returns the member's `roleName`.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`38f9f63`](https://github.com/open-okr/open-okr/commit/38f9f633f6386b16e4c3b9cbffbb340668550bad) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An Admin can now set up and run a cycle: create it, name its sponsor and facilitator, book its planning sessions and set its publication deadline, write the annual frame, publish and close it. Before, only the workspace's Owner could. A Member and a Viewer still cannot, and archiving a cycle stays with the Owner. A new read, `cycles.setupAccess`, says whether the caller may.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`716b9d6`](https://github.com/open-okr/open-okr/commit/716b9d644e12e80e75d8f06816fa093e46c362b1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When AI is off, the copilot now says why. A cloud workspace whose plan includes no AI credits is told so, with where to choose a plan or add its own key, rather than "No AI provider is configured". The same goes for egress controls that let nothing reach the provider, and for a model with no price. The AI admin page says when the plan carries no credits, and links to the Plan page.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`3c34fff`](https://github.com/open-okr/open-okr/commit/3c34fff42dca064d850a79b4fb4f49193919cd64) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The instance can now tell visitors apart behind a CDN or a load balancer. By default the visitor is the `X-Forwarded-For` entry one place from the right, the one the nearest proxy wrote, and `OPENOKR_TRUSTED_PROXY_HOPS` says how many proxies stand in front; `X-Real-IP` is read only with one proxy and no `X-Forwarded-For`, which closes the way a caller could choose their own address behind a proxy that appends to `X-Forwarded-For`. For a chain whose length varies, name the proxies with `OPENOKR_TRUSTED_PROXIES` (Helm: `network.trustedProxies`), as addresses or CIDR ranges, and `X-Forwarded-For` is read from the right past them; behind a CDN that is the only way to reach the server, name the one header it writes with `OPENOKR_CLIENT_ADDRESS_HEADER` (`network.clientAddressHeader`), such as `cf-connecting-ip`. Either replaces the hop count. Every per-address limit, the sign-in hold, the session list and the `auth.rate_limited` row then count the visitor rather than the proxy. The Compose install and one ingress controller need nothing set. A malformed entry, `0.0.0.0/0`, or two of the three variables set refuse the boot naming the variable, and the chart refuses the same. The boot log says which reading is in force, a change of it writes `instance.caller_address_configured` to the instance audit chain, `openokr_caller_addresses_total` counts placed and unplaced callers, and Admin, General on a self-hosted instance says when the instance has met a visitor it could not place. On Compose, `./openokr up` hands the same list to Caddy. `docs/install/behind-a-proxy.md` says what to set for each setup.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`75d9c6e`](https://github.com/open-okr/open-okr/commit/75d9c6efc0ed175163acb05dfdfe393062d6a980) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - You can change your password while signed in, on Security: the current one, the new one twice, and "Sign out my other devices", ticked by default, which ends every other session and leaves API tokens and connected apps working. An account that signs in only by single sign-on can set a password there instead, within ten minutes of signing in. Every change, set and completed reset now mails the account's address and writes `auth.password_changed` to the instance audit chain, including a direct call to `/api/auth/change-password`. A wrong current password, and every other password check behind a session, counts toward the sign-in hold, and password changes are limited to ten a minute per network. Demonstration accounts can no longer change their password or turn a one-time code on or off.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`2fcb7c0`](https://github.com/open-okr/open-okr/commit/2fcb7c0f9584fd21fe735c97902df71309b0ae1c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - You can change the email you sign in with, on Your account, where the instance can send mail. You type the new address and your current password; a link goes to the new address and a notice to the current one, and nothing changes until the link is opened in a browser where you are signed in. Changing your password with "Sign out my other devices" stops every unopened link. The answer is the same whether or not the new address already has an account; that address is mailed that nothing changed. Demonstration accounts, accounts a directory manages, and accounts single sign-on claims are told why they cannot, and so is a free mail address where registration accepts company addresses only. Requests are limited to three a day per account and three a day per new address. Each request and each completed change is written to the instance audit chain, with addresses as a domain and a keyed hash. Where mail cannot be sent, Your account says the change needs mail. `/api/auth/change-email` stays off.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`7804b5d`](https://github.com/open-okr/open-okr/commit/7804b5d652ae3532933dbea22da2b08e1788f6f5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `./openokr upgrade` on Docker Compose runs the data changes the release brought, once the instance is healthy again, to the end, and prints what ran, as the Helm chart's hook does after each upgrade. Nobody has to remember `./openokr data-change` any more. A script that fails leaves the upgrade done and the instance serving, names the script and exits non-zero. `OPENOKR_SKIP_DATA_CHANGE=1` leaves them for later and prints what is pending, as `./openokr status` does.

- [#206](https://github.com/open-okr/open-okr/pull/206) [`06a4ef3`](https://github.com/open-okr/open-okr/commit/06a4ef30127da7876cb40465d56de7beebf8be65) Thanks [@agungksidik](https://github.com/agungksidik)! - A person can delete their own account from the foot of Your account. Confirmed with their password, or a fresh sign-in for an account with none, it signs them out everywhere and runs 14 days later; signing in again before then keeps the account. When it runs, every workspace they belong to erases them as an administrator's erasure does, what they wrote stays under a placeholder name, each workspace's administrators and their manager are told what now needs an owner, and the account is anonymised. Refused for demonstration accounts, members a directory manages, and the last owner of any workspace. Migration 0167 adds `account_deletions`; the scheduler runs due deletions every hour, and `pnpm account:delete-due` runs them now.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`5e0b2d5`](https://github.com/open-okr/open-okr/commit/5e0b2d57b131a6dfeb85c6c40d40b4682e85d92a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A demonstration instance (`OPENOKR_DEMO=on`) now says so with a Demo pill beside the sign-in heading and in the top bar of every screen. Hovering or focusing it explains that the instance is rebuilt on a schedule and nothing in it is real. An instance with the variable off looks as before.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`48e0093`](https://github.com/open-okr/open-okr/commit/48e00930100b5a69aa439de53910e3500eb4f0f6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A stopping server drains the work in flight instead of dropping it. On SIGTERM or SIGINT the relay finishes the delivery it is sending and hands the rest of its batch back at once, with no attempt counted, rather than leaving every row claimed for two minutes; the scheduler lets a running job finish and hands it back three seconds before the bound, so another scheduler runs it at once rather than after it expires fifteen minutes later; actions in flight are waited for; then error reports and spans are flushed. `OPENOKR_SHUTDOWN_SECONDS`, 20 by default, a whole number from 1 to 300, bounds the drain, and the process writes one `shutdown: stopped after` line and exits 0. The image sets `NEXT_MANUAL_SIG_HANDLE=true` so the server, not Next, owns the signal, and the Compose `app` service waits 30 seconds before it kills the container.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`7fb696e`](https://github.com/open-okr/open-okr/commit/7fb696e8e9abfd996ac5a652d50cc883a865ed04) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An administrator, or on a cloud the operator, can now turn off email confirmation at sign-up: Email confirmation at sign-up on Admin, General (or the console's Instance screen), or `OPENOKR_EMAIL_VERIFICATION=off`. With it off, a new account is signed in at once and sees a welcome saying it is ready, with nothing about confirming. Where the instance can send mail, a confirmation link is still sent, worded as optional, because joining a workspace by company email domain needs a confirmed address. It cannot be turned off while registration is limited to company domains. Sign-up on an instance that sends no mail now ends on the same welcome instead of going straight to the home page.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`df09b6f`](https://github.com/open-okr/open-okr/commit/df09b6f1e09cb691d236412bfc49c1e6becf55e7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A person whose confirmation email never arrived is no longer stuck. Where the instance sends mail, the link is queued and sent by the relay rather than inside the sign-up request, so a mail server that refuses it never fails the sign-up and the send is retried. "Send the link again" is offered on the check-your-email card, on the page an expired or broken link opens, and beside "Confirm your email first" on sign-in, with the same answer whether or not the address has an account, and held at one link a minute and five a day for any address and five requests a minute from one network. Signing up again with an unconfirmed address sends a fresh link. A link now works for 24 hours rather than one, and the mail says so. A completed password reset confirms the address and signs every device out. Confirming an address writes `auth.email_verified` to the instance audit chain, and `openokr_verification_links_total` counts the links.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`55d2594`](https://github.com/open-okr/open-okr/commit/55d2594ed043ebbdcb047b80aebee20b91c19255) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart can autoscale the web pods. `autoscaling.enabled=true` adds an `autoscaling/v2` HorizontalPodAutoscaler on the web Deployment, from `autoscaling.minReplicas` (2) to `autoscaling.maxReplicas` (6) on CPU at `autoscaling.targetCPUUtilizationPercentage` (70), with an optional memory target, and the Deployment then sets no replica count. The web PDB renders when the floor is above one. Without a bucket or a `ReadWriteMany` volume a ceiling above one is refused, as a replica count above one already is, and so are a floor below one or above the ceiling and a CPU target below one. Off by default.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`cc4b765`](https://github.com/open-okr/open-okr/commit/cc4b7655f3fe3221b5d975258aed95a29e49787f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart runs the data changes after every install and upgrade. A post-install and post-upgrade Job, `<release>-data-change-<revision>`, runs every data change not yet complete with the migration hook's database settings and the auth secret, for up to `dataChanges.timeBudgetSeconds` (240): at the budget it stops between two batches, names what is left and exits cleanly, so the next upgrade resumes it. A script that fails fails the release and the Job is kept for its log. `dataChanges.enabled=false` turns it off, and the install notes, the chart README and the Kubernetes guide give the `kubectl exec` line that runs them by hand. `pnpm db:change` gains `--max-seconds <n>`, which takes the runner's lock without waiting (another run going means nothing to do) and stops between batches at the budget; exit 2 is now a usage error.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`57c0333`](https://github.com/open-okr/open-okr/commit/57c033335f43529c297834d315af91517fdb57ee) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart can check a managed Postgres's certificate. `database.caBundle` names a ConfigMap or a Secret holding the provider's CA bundle, which every workload mounts; with it, connect with `sslmode=verify-full` rather than `no-verify`.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`2789c13`](https://github.com/open-okr/open-okr/commit/2789c1349c421f8e81b4cfc1323a7d1887d7a521) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart stops a pod without failing a request. The web container pauses 10 seconds before SIGTERM (`shutdown.preStopSeconds`, 0 removes it) while the load balancer stops sending to it, the server drains for up to 20 seconds (`shutdown.drainSeconds`, passed as `OPENOKR_SHUTDOWN_SECONDS`), and the pod's termination grace period is the two plus 15 seconds, 45 by default rather than Kubernetes' 30. Values reused from 0.7.0 get the same three. A drain outside 1 to 300 seconds or a negative pause is refused at render time.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`83121a9`](https://github.com/open-okr/open-okr/commit/83121a9abf4495623d3d179221b90f06ab7cac91) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart can run the outbox relay and the scheduler on their own pods. `worker.enabled=true` adds the Deployment `<release>-openokr-worker` (`worker.replicaCount`, 1 by default, with a disruption budget from two), with the same image, environment, service account and storage as the web pods, and sets `OPENOKR_RELAY` and `OPENOKR_SCHEDULER` to `elsewhere` on the web pods, which then only serve. The worker's pods carry their own name label, so the Service never sends them traffic. It needs storage every pod shares, a bucket or a `ReadWriteMany` volume, and the chart refuses it otherwise, and refuses an `extraEnv` that sets either variable while it is on. Off by default: an install that changes nothing keeps one Deployment.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`686cd08`](https://github.com/open-okr/open-okr/commit/686cd086ce8e82ed8ed7098a7b5b41cb22b7a71d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An initiative and the key results it moves can now be linked and read from both sides. A key result's menu on Goals has View initiatives, which lists the initiatives that move it, and Add an initiative there arrives with that key result chosen. Add an initiative has an optional Key result it moves. The objective page lists each key result's initiatives, and a writer can unlink one, link one that exists, or start a new one for that key result; the drawer names them too. Every key result picker, the Board's included, now offers key results from every cycle being planned or running, quarterly and annual, with the running quarter first, rather than the current quarter only. An initiative's page names a linked key result from any cycle with its title and objective. A new read, `initiatives.keyResults`, lists the key results an initiative moves.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`e412627`](https://github.com/open-okr/open-okr/commit/e4126270c003a7f272925bda4b425b0a4bf5fafa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a managed cloud, the operator console's Instance screen now has a Version card. It shows the running version and, when the update check is on and a newer release exists, links to that release and its upgrade notes. Customers are still not told, because the operator upgrades. `OPENOKR_UPDATE_CHECK` now switches the operator's check on a cloud, where it used to be ignored.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`03a8940`](https://github.com/open-okr/open-okr/commit/03a89403c3bc11372bc34d2e64d4f53c815736be) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A first sign-in now offers a product tour on whatever screen it lands, rather than a card only on the Work Map that most members never opened. Start tour shows one step at a time with the step's area lit and the rest dimmed: Home, Updates, Goals, the cycle strip while planning, Search, and Ask AI when the copilot can answer. It ends with Start drafting OKRs, which opens the cycle page. Skip tour, or Escape, ends it for good; Take the tour again in the avatar menu starts it once more.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`f117073`](https://github.com/open-okr/open-okr/commit/f1170737e63f1020bc16a6bff56886b13c8da400) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `OPENOKR_RELAY` and `OPENOKR_SCHEDULER` take a third value, `elsewhere`: not in this process, because another process of this instance runs it. A process with either set to `elsewhere` starts nothing and says so in its log (`relay: runs elsewhere`, `scheduler: runs elsewhere`). With the relay `elsewhere` the copilot still answers in the background, so the reader can close the tab and come back, and `/api/metrics` still serves the outbox gauges. With the scheduler `elsewhere`, `/api/status` judges the stamp the other process writes rather than answering `operational`, `/api/health` says `scheduler: "elsewhere"`, and Admin General warns, naming the worker, when no scheduler has completed a run for longer than the status check allows (four hours by default). `off` keeps its meaning, and any other value is refused at boot, naming the variable.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`ef63354`](https://github.com/open-okr/open-okr/commit/ef63354bedd3f2cb7e02441ed49c7b98806319a3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - You can change your own name on Your account. It changes the name this workspace shows and the name your account carries into the next workspace you join; other workspaces keep the name they have, because their administrators may have set it. An administrator can still rename another member, which changes that workspace only. Members a directory manages can rename themselves too, because directory sync never writes a name. Demonstration accounts keep their name. `people.updateOwnProfile` takes `name`, and the audit row says the name changed without saying what to.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`91ae949`](https://github.com/open-okr/open-okr/commit/91ae94994f152d87a461770321a7887756c476c6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - File storage on S3 no longer needs a long-lived access key. With a bucket named and no key pair, the AWS SDK finds the server's own credentials, so EKS Pod Identity, IRSA or an instance profile can be used; the Helm chart no longer requires `storage.s3.existingSecret`. Half a key pair is still refused at start.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`7233c3e`](https://github.com/open-okr/open-okr/commit/7233c3ef4388982558bbdd6bdf0e7c37a7fa48ef) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every cycle, goal, key result, initiative, task, document and session now must have its short identifier: migration 0165 makes `short_id` not null on all seven. An instance that never ran data change 0034, including one upgrading straight from 0.6 or earlier, no longer has to run it by hand first: the migrator runs it before the migration and the start log names it, with its batches, rows and seconds. A migration can now name a data change it needs in the same way (`-- openokr:requires-data-change: <name>`).

- [#205](https://github.com/open-okr/open-okr/pull/205) [`af7c7b8`](https://github.com/open-okr/open-okr/commit/af7c7b8e3648ed0f329b5c4781ba414ab328742d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - After signing up on an instance that asks for a confirmed email, a new person now sees "Check your email", naming the address the link went to and how long it works, rather than being sent to sign in with no word about the mail. The link in the mail now lands on a page that says the email is confirmed and offers the sign-in, or says the link has expired or is not valid and where a new one comes from.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1) Thanks [@agungksidik](https://github.com/agungksidik)! - A single sign-on domain can be proved with a DNS TXT record. Enforcement can be turned on only for verified domains, a free-mail domain can never be verified, one workspace on an instance owns a verified domain, and a new password sign-up on a verified, enforced domain is refused. Verified domains are checked again every day and lose verification after three failed checks. Connections that already enforce keep enforcing for their members. An instance administrator can mark a domain verified by hand on an instance with no public DNS.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`8750ce2`](https://github.com/open-okr/open-okr/commit/8750ce23e35c725251cb9a3d96793f8de5a99f06) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Each item under "Still needed here" on the cycle page now leads to where it is filled in: it scrolls to the card or the input pack row, puts the cursor in its first field and outlines it for a moment. An item you cannot fill says who can instead. The cycle workflow's phases carry each item's key as `needs`, beside the unchanged `missing` sentences.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`d52edf5`](https://github.com/open-okr/open-okr/commit/d52edf5909650048dce144a449f907db6ffbf42c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every signed-in member now sees the running version at the foot of the content area. Only administrators see that a newer release is available, because only they can act on it. Signed-out pages still show no version.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`cc7f84b`](https://github.com/open-okr/open-okr/commit/cc7f84b4317dc102c58a6349bc08c871c95cc1f8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud with a plan catalogue, the operator console now marks each workspace that has no plan, because such a workspace cannot use the provider's AI key. A notice above the workspace list counts them and links to a review page. The review lists which workspaces would move onto the default plan and which have more people than its seats, and warns first when the default plan has no AI credits. Confirming moves each listed workspace in its own audited change, and nothing happens without the operator confirming.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`8e77ea5`](https://github.com/open-okr/open-okr/commit/8e77ea54c26ec9a573397485439b3e5400c5189e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A Your account page at `/account`, first in the avatar menu, gathers what is yours: your picture, name, title and manager, time zone, how to reach you, bio, appearance and the email you sign in with, with a link to Security. The forms to change your own picture, profile and appearance moved here from your profile, which now shows what other people see and links back.

### Patch Changes

- [#205](https://github.com/open-okr/open-okr/pull/205) [`edd81ba`](https://github.com/open-okr/open-okr/commit/edd81ba951f1c61a3f17936bf6da3a53043c8dd9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An Admin sees Cycle in the sidebar and the phase strip while a cycle is being planned. Since an Admin may set up a cycle, the way to the screen that does it is no longer hidden from them.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`9dbcaf5`](https://github.com/open-okr/open-okr/commit/9dbcaf5902b284b0307fd2689a8a97326703b9ff) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When a workspace's plan is why AI is off, Admin, AI no longer shows "not configured" beside the sentence that says so.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`c596cc9`](https://github.com/open-okr/open-okr/commit/c596cc97668102a4dff97fbbb2490edd4e167eeb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Compact density now changes what you see: every padding, gap and size is a fifth smaller on a tablet or a computer, so a long list such as Goals is about a tenth shorter. It set values nothing read, so choosing it changed nothing. On a phone the spacing stays comfortable, because everything there is tapped. The theme is now chosen with three icons, light, dark and system, each with its name as a tooltip and for screen readers.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`52d3eda`](https://github.com/open-okr/open-okr/commit/52d3eda66f16469335958ba435cd99b6f8e08717) Thanks [@agungksidik](https://github.com/agungksidik)! - Adding a single sign-on connection and minting a directory-sync token now write an audit row naming who did it. The token is never in the row. The routes answer as before.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`1297e48`](https://github.com/open-okr/open-okr/commit/1297e48eea0b3b3bd4167cc0ac904ac89ad616d4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The authentication endpoints no screen uses now answer 404. Among them, `/api/auth/update-user` changed an account's name with no record, `/api/auth/get-access-token` handed an identity provider's tokens to anybody holding the session cookie, and, once SAML was configured, `/api/auth/sso/register` let any signed-in person register a single sign-on provider, which is now refused from server code too. One list in `packages/core/src/auth/endpoints.ts` decides each endpoint, and a test fails the build when Better Auth serves one the list does not name. Nothing a screen does changes. `docs/admin/security.md` lists what is off and why.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`e7dd733`](https://github.com/open-okr/open-okr/commit/e7dd7331a18f0dc02bafa42048ac482cd7c9c572) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An instance deployed with `OPENOKR_REGISTRATION=invite_only`, or with `company_domains` and a free mail address in the setup wizard, can now be claimed. The setup wizard's sign-up was refused by the policy it was about to put in force, so nobody could ever finish setup. An unclaimed instance, setup unfinished and no account, now admits its first account whatever the policy says, created verified as before, and the policy governs every account after it. The wizard shows a refused sign-up as the refusal and never as a failed sign-in.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`8200dd7`](https://github.com/open-okr/open-okr/commit/8200dd7a7da9c5b56476a83964d3eb2b7af9d4da) Thanks [@agungksidik](https://github.com/agungksidik)! - The operator Instance page warns, without blocking, when the cloud is on and mail goes only to the console, the terms or privacy address is empty, or the closure retention window is 0. The cloud install guide gains a mail deliverability section.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`97af838`](https://github.com/open-okr/open-okr/commit/97af838ea8245d4762d4d8ba03aa9254e01ab7b5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Moving workspaces onto the default plan from the operator console needs a reason the operator writes, as a single plan change does. The field used to arrive filled with "Put on the default plan from the console", so every bulk move recorded that sentence whatever the reason was.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`7460cd9`](https://github.com/open-okr/open-okr/commit/7460cd9629a39d2fda9445327eaf04bde7f7969e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Docker image build leaves out every `.env` file in the source tree, not only the one at the root, so a developer's nested env file can no longer be copied into the build stage with the real values it holds.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`3395192`](https://github.com/open-okr/open-okr/commit/339519297451a11aac12d3a6a0c9ebf78d25857f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - "No facilitator named" under Still needed here now focuses the Facilitator picker. Both role items used to lead to the Sponsor picker.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`2de81a7`](https://github.com/open-okr/open-okr/commit/2de81a711764529add35cd931326b4e4f451b0f5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The file pickers on the Files card and on Your account fit a phone screen. Each ran a few pixels past the right edge at 390 pixels.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`b4765cb`](https://github.com/open-okr/open-okr/commit/b4765cbc2441604eb1b380c37573ba1b9280a40e) Thanks [@agungksidik](https://github.com/agungksidik)! - The public health check answers only whether the instance is up. Whether the scheduler started and whether the database role enforces tenant isolation are shown to an administrator on the instance settings screen and in the boot log, and the scheduler is also on the status endpoint.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`ec89c6f`](https://github.com/open-okr/open-okr/commit/ec89c6fcbdb223495bdc2cb251b743ff7a961715) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart's erasure CronJob now starts. It was given the database and the encryption key but not the server's auth secret, which its command needs in production, so every scheduled run stopped before it read anything and no closed workspace was ever erased.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`69fbe9c`](https://github.com/open-okr/open-okr/commit/69fbe9c562eddce7cf9e67f726b63d5f22962f6e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart takes `database.existingSecretAdminKey`: with your own database Secret, name the key that holds the owner-role connection and the migration hook reads it from there. Before, `database.adminUrl` beside `database.existingSecret` pointed the hook at a Secret the chart never rendered; that pairing now draws a warning in the install notes.

- [#203](https://github.com/open-okr/open-okr/pull/203) [`84f8532`](https://github.com/open-okr/open-okr/commit/84f85321f526949e88d4fe87206dd95a6f081ea0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart's install notes no longer warn that uploads go to an emptyDir when an S3 bucket is named. They say the files are kept in the bucket, and drop the single-replica note, which a bucket lifts.

- [#201](https://github.com/open-okr/open-okr/pull/201) [`0d312c6`](https://github.com/open-okr/open-okr/commit/0d312c6a2a931d6973baaa0ea276f81da846a787) Thanks [@agungksidik](https://github.com/agungksidik)! - The Helm chart upgrades with `--reuse-values` from an earlier release again: values a newer release added fall back to their defaults.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`416eb66`](https://github.com/open-okr/open-okr/commit/416eb66c7ac7b544babd7517c04dd4237fc73484) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A person who signs up through a personal invitation, with the address it was sent to, no longer has to confirm that address: opening the invitation proved the inbox. They land in the workspace at once, where before they were asked to confirm by mail first. An account that is already signed in and accepts a personal invitation to its own address is confirmed too. A shared workspace link names no address and confirms nothing. Recorded on the instance chain as a confirmed address.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`b803f7e`](https://github.com/open-okr/open-okr/commit/b803f7e778fb99652a7a411df1de9a2627198933) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - In Bahasa Melayu the sidebar, its block headings, the bottom bar on a phone, the search palette, the account rows of the avatar menu and the admin sections are in Malay, and so is a built-in role's name (Pemilik, Pentadbir, Ahli, Pemerhati). They were all in English. A workspace's own words for its terms still win, and a role the workspace made keeps the name it was given. `people.readMember` returns the role's built-in key as `roleKey`, or null for a role the workspace made.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`ae15cbd`](https://github.com/open-okr/open-okr/commit/ae15cbdea7186cbb9643f47a340fcffd97cbfe8f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud with a plan catalogue, a workspace that has no plan is shown as "No plan": on its page in the operator console, in the console's plan filter, and on the workspace's own Plan and seats page. It was shown as "free" or "Free", the same word as a plan in many catalogues. Without a catalogue, where Free is the only plan, nothing changes.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`508a4b6`](https://github.com/open-okr/open-okr/commit/508a4b62de015086f27f92572526cd836540151e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The "your password changed" and "a change of sign-in email was asked for" mails give the time in the person's own timezone and name it, such as "at 15:05 (Asia/Kuala_Lumpur)", instead of in UTC. The timezone is the one the person set in their first workspace, then that workspace's own, then UTC.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`52d3eda`](https://github.com/open-okr/open-okr/commit/52d3eda66f16469335958ba435cd99b6f8e08717) Thanks [@agungksidik](https://github.com/agungksidik)! - The outbound guard now connects only to an address it checked, so a name that resolves differently the second time cannot reach a private address. A single sign-on connection's discovery, token and user-info addresses are checked when they are saved.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`a9360ea`](https://github.com/open-okr/open-okr/commit/a9360ea980fc538e181fb337e2c9b456d5b9e51d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - OpenOKR installs and upgrades on a Postgres with the pgvector extension, as managed Postgres offers by default. Migration 0031 no longer builds the index pgvector refused, so it stopped every such database; the migrator accepts the checksum an existing instance recorded for 0031 and updates it once. Migration 0166 makes the embedding column a vector on an instance that gains the extension later. Semantic search now checks the column rather than the extension, so a text column keeps to full text instead of raising, and compares only chunks of the question's size, so changing the embedding model no longer breaks it. The vector query itself also raised every time it ran, and no longer does.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`61c270e`](https://github.com/open-okr/open-okr/commit/61c270e2f8a9d66a35f3e366076e1a784bf6b73f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Phase 1's Roles and Suggested timeline now sit one above the other at every width. Side by side, Roles stood mostly empty and the timeline's Activity column was squeezed to a few words a line.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`ec2e70f`](https://github.com/open-okr/open-okr/commit/ec2e70fdc062077f52246a81a8eb4ca18204cf1a) Thanks [@agungksidik](https://github.com/agungksidik)! - Route handlers that act on the session cookie now refuse a request another site caused, with a 403. The consent screen sends a refusal only to an address the client registered.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`20d064b`](https://github.com/open-okr/open-okr/commit/20d064b9e32da105686a8dca91dc8bbd2c643d0a) Thanks [@agungksidik](https://github.com/agungksidik)! - On an instance nobody has set up yet, `./openokr up` prints the setup link and says to finish setup right away. The install guides and the Helm notes say the same. It also prints the instance address correctly when a domain is set.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`2283e7a`](https://github.com/open-okr/open-okr/commit/2283e7ae0ac891cdc8efd61ae8c732e1b2274db0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `/api/status` now reads the same scheduler health from every pod. Each scheduled job runs on one pod, and the heartbeat lived in that pod's memory, so behind a load balancer a healthy scheduler read as degraded whenever another pod answered. The pod that completes a run now records the time in the database too.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`109a7ea`](https://github.com/open-okr/open-okr/commit/109a7ea2253877bc571adff67b36b8648e9ad4d8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A sign-up the registration policy refuses now says why on every instance. Where email confirmation was required, a refused address (registration closed, or a free mail address where only company addresses are taken) was told "Your account is created, we have sent a link", though no account was made and nothing was sent.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`e914fbd`](https://github.com/open-okr/open-okr/commit/e914fbdf59ce9a0cdf2485fa2b76c451b428f16c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When sign-up ends on the check-your-email card or the welcome card, the keyboard focus moves to the card's heading, so a screen reader reads the card and Tab starts from it. It used to fall to the top of the page.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`41a65e1`](https://github.com/open-okr/open-okr/commit/41a65e168f4c26400b85d28cbfdd68c3cae0898c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Live updates (the inbox, feed, board, agents screen and copilot) now send a heartbeat every 25 seconds, so a load balancer's or a CDN's idle timeout no longer cuts them and every open tab stops reconnecting about once a minute.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`1021b7c`](https://github.com/open-okr/open-okr/commit/1021b7cfea9d42fb7f683b135e521612612f726c) Thanks [@agungksidik](https://github.com/agungksidik)! - An administrator can re-check a single sign-on domain whose daily check is failing, with a Check now button on the connection screen. A found record clears the failure. A missing one changes nothing.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`0dd555d`](https://github.com/open-okr/open-okr/commit/0dd555d6663ffbb0048ae06ef55a159b22f0314a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An existing task can move into an initiative, or out of one, from the Initiative picker on the task's page, which offers the initiatives of the task's own space. Creating or changing a task now checks what it names: an initiative must be in the task's space and one the person can edit, and a key result must be one whose objective they can see. A task could previously name an initiative or key result of another workspace, or put itself on the board of an initiative its author could not open; those are now refused, and an import row that does so is reported rather than written.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`514ef26`](https://github.com/open-okr/open-okr/commit/514ef26303023668cc4f7394e26cafeff34dbc95) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The right arrow key no longer leaves the page from the last step of the product tour. It walks forward through the steps and stops on the last one, where "Start drafting OKRs" or "Finish" is pressed on purpose.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`4cbaf8e`](https://github.com/open-okr/open-okr/commit/4cbaf8ed670e5d5f2d8679aceedf55472f5e1298) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The product tour can be followed on a phone. Its steps light the tabs in the bottom bar, and the card with Next and Skip tour was drawn below them, off the screen, while everything else was dimmed and could not be tapped. A step in the lower half of the screen now has its card above it.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`081468d`](https://github.com/open-okr/open-okr/commit/081468d9034a24c2737e859eafc4b1e7f95006c7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Ending a tour started from Take the tour again puts the keyboard focus back on the account menu button. It used to fall to the top of the page, because the menu item it started from is gone once the menu closes.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`cab0042`](https://github.com/open-okr/open-okr/commit/cab004285c6f6b74896372dff1ef895513623e0b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The product tour's cycle step lights only the strip under the top bar, which is drawn while a cycle is being planned, and is left out otherwise. It used to fall back to the Work Map's phase strip further down the page, where its words about a strip under the top bar were out of place. The last step no longer shows Skip tour, so "Start drafting OKRs" fits on the card, and the buttons wrap rather than run past it in any language.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9) Thanks [@agungksidik](https://github.com/agungksidik)! - Sign-in limits count each caller by the right address behind a proxy that appends to `X-Forwarded-For`. The new `OPENOKR_TRUSTED_PROXY_HOPS` (Helm `instance.trustedProxyHops`, default 1) says how many proxies stand in front of the server. Put 2 when a cloud load balancer sits in front of the ingress controller.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`8c9ff5a`](https://github.com/open-okr/open-okr/commit/8c9ff5a187b4956a1c2eddfdc057fa7c2ea73d55) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Files up to the real limit, 25 MB, can be attached again. Uploads stopped at 8 MB with a generic failure, because the server's request limit was lower than the file limit. The attach control now says the limit, and refuses a larger file before sending it.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`700c258`](https://github.com/open-okr/open-okr/commit/700c2584927438c24e3014988b70d30d7c5252f5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A file between 10 MB and 25 MB can be attached. The proxy in front of every request kept only the first 10 MB of a body, so such an upload reached the server cut short and the page failed with an error. It now buffers up to 27 MB, the same as the upload action itself.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`fcd1c4e`](https://github.com/open-okr/open-okr/commit/fcd1c4ed08bebb64f3bd069d9196e3cd0fef34c0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A member with the Viewer role can no longer create an objective. A company-level or personal objective was checked against the access every member holds on the workspace for their own settings, so a Viewer was offered "Start drafting", "Add objective" and "New objective", and the objective was created. Creating one now asks the role's level on goals, as KPIs and comments already did, and every screen that offers it asks the same question. Owners, Admins and Members create as before.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`a2c9b79`](https://github.com/open-okr/open-okr/commit/a2c9b790b8b421dbef353a013f4bbfe34890cc88) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An empty Work Map's Start drafting is now a button rather than a link at the end of a small grey sentence, and it is shown only to somebody who can draft.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`cc5ba20`](https://github.com/open-okr/open-okr/commit/cc5ba206271a1aaea3dba26c621cb8678a2d2fb6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Work area's tabs are Initiatives and Tasks. The Tasks screen, still at `/board`, is headed Tasks and shows them as a board; an initiative's or a key result's tasks are headed "Initiative tasks" and "Key result tasks", the command palette and the phone menu name it Tasks too, and an initiative's link to its tasks reads View tasks.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`88842eb`](https://github.com/open-okr/open-okr/commit/88842eba368d8a5d36d76cb83f819e1efcd24e99) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The words for work are the same everywhere: a task is one item of work, an initiative is a project made of tasks, the board shows tasks by status, and work means initiatives and tasks together. The Board says "No tasks on this board yet", Add an initiative asks "What project is this", and a key result's link to its board reads "View tasks". A key result's menu on Goals, and its place in the drawer, now offer View tasks under View initiatives, opening its board: the tasks that name it and its initiatives' tasks.
- Updated dependencies [[`c596cc9`](https://github.com/open-okr/open-okr/commit/c596cc97668102a4dff97fbbb2490edd4e167eeb), [`06a4ef3`](https://github.com/open-okr/open-okr/commit/06a4ef30127da7876cb40465d56de7beebf8be65), [`686cd08`](https://github.com/open-okr/open-okr/commit/686cd086ce8e82ed8ed7098a7b5b41cb22b7a71d), [`416eb66`](https://github.com/open-okr/open-okr/commit/416eb66c7ac7b544babd7517c04dd4237fc73484), [`b803f7e`](https://github.com/open-okr/open-okr/commit/b803f7e778fb99652a7a411df1de9a2627198933), [`ae15cbd`](https://github.com/open-okr/open-okr/commit/ae15cbdea7186cbb9643f47a340fcffd97cbfe8f), [`508a4b6`](https://github.com/open-okr/open-okr/commit/508a4b62de015086f27f92572526cd836540151e), [`1021b7c`](https://github.com/open-okr/open-okr/commit/1021b7cfea9d42fb7f683b135e521612612f726c), [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1), [`0dd555d`](https://github.com/open-okr/open-okr/commit/0dd555d6663ffbb0048ae06ef55a159b22f0314a), [`cab0042`](https://github.com/open-okr/open-okr/commit/cab004285c6f6b74896372dff1ef895513623e0b), [`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9), [`fcd1c4e`](https://github.com/open-okr/open-okr/commit/fcd1c4ed08bebb64f3bd069d9196e3cd0fef34c0), [`cc5ba20`](https://github.com/open-okr/open-okr/commit/cc5ba206271a1aaea3dba26c621cb8678a2d2fb6), [`88842eb`](https://github.com/open-okr/open-okr/commit/88842eba368d8a5d36d76cb83f819e1efcd24e99)]:
  - @openokr/ui@0.8.0
  - @openokr/core@0.8.0
  - @openokr/adapters@0.8.0
  - @openokr/config@0.8.0
  - @openokr/agents@0.8.0
  - @openokr/formats@0.8.0
  - @openokr/method@0.8.0

## 0.7.0

### Minor Changes

- [#199](https://github.com/open-okr/open-okr/pull/199) [`cecabba`](https://github.com/open-okr/open-okr/commit/cecabbabfc5b900d395d0b7aece7b80242e48aeb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin, Agent connections lists every member's external agent connections and agent tokens, and an administrator can end one. The member is told in their inbox, and their own page says an administrator ended it.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`660cc3e`](https://github.com/open-okr/open-okr/commit/660cc3e25f7271e55d9cdfeb7215f49f95a76548) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A custom agent's instructions now do something. Each agent on Admin, Agents shows its instructions for planning (cycle phases 0 to 5) and for running (6 and 7), with every saved version and a Restore. With an AI provider configured, "Plan a run" asks the model for the agent's next tasks, from those instructions and the goals and KPIs its bindings reach, checks every task (never a destructive one), and shows the plan before anybody starts it. The Coach's and the Champion's instructions are shown read-only, because they follow the method.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`a239359`](https://github.com/open-okr/open-okr/commit/a2393590d14607595635e36138001483e15496eb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every call an external agent makes is recorded: the tool, where it stopped and the ids it named, never what was sent or read back. The record is kept 90 days by default, set on the Limits card; 0 keeps it for good. A member's personal export includes it and erasure removes it.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`8e4d359`](https://github.com/open-okr/open-okr/commit/8e4d3593eaa74f5f12f49986a7097302dbfdd24f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Each member sees the calls their own agent made this week, under the connection or agent token on their own page, and the AI console counts external agents' calls over 30 days, naming nobody.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`db09c4b`](https://github.com/open-okr/open-okr/commit/db09c4b485440d77f0597050b73ecd2f962cff93) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A prompt version saved on Admin, AI is now checked against that prompt's evaluation set before it is kept, and a version that fails is refused with the checks it failed: personal data in the prompt, a prompt too long for every call to carry, or the product no longer handling a reply the way it should. The checks run against a stand-in model on the server, so nothing is sent anywhere and no provider is needed. A saved version is now actually sent to the model, which it never was before, while it passes its set; one that does not, including one saved before this release, is skipped and the built-in text is sent instead. The usage card shows each prompt's latest evaluation results, and `pnpm ai:evaluate` prints the whole set, or runs it against a real model with `--provider` and `--model`.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`67eb22a`](https://github.com/open-okr/open-okr/commit/67eb22ac436dfacfe0842c9305ca2695e6334c76) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A file in a comment or a document now opens for everybody who reads it: each save records the file against the comment or the document, a colleague's private file in the text is refused, and data change 0033 does the same for text written before this release.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`d2942d2`](https://github.com/open-okr/open-okr/commit/d2942d22852b182dd9f7f8096ac36c5b15947126) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Workspace admin has a Backups section. Take the workspace archive there (it moved from Import), see every archive anybody has taken of the workspace with who, when, the file and its rows, read how a copy is restored into a new workspace, and see where this server's own backups come from. No instance backup is shown or touched from a workspace screen, because each holds every workspace. A closed workspace's banner links here. The new read `workspace.listArchives` is in the API at full access.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`c52b1d5`](https://github.com/open-okr/open-okr/commit/c52b1d5fe7eb40957de15f66b2a85de4ceb8eab2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Champion now offers to close a weekly session that is still running past its length: its facilitator gets a "Session still open" message with a proposal to close it in the review inbox. Closing the session by hand settles the proposal. Nothing is closed without a person applying it.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`ed701e2`](https://github.com/open-okr/open-okr/commit/ed701e2f21285fc83cb25bc061c9cea1d9238814) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Champion now offers to open a weekly session when its time comes, and to mark it skipped the day after if nobody opened it. Each offer rides on the session message the facilitator already gets, and waits in their review inbox: applying it opens or skips the session in their name, and dismissing it means it is not asked again. The Champion never changes a session itself, and in sandbox mode it records nothing. Opening or skipping the session any other way settles the offer. Monthly and quarterly reviews are unchanged.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`217ea81`](https://github.com/open-okr/open-okr/commit/217ea81c5950afc2a0748c882b13f2789f8432ac) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Mention the OKR Coach in a comment on a goal and it now reviews the goal and replies in the same thread. The review is the method's quality checks on the objective and its key results, so it works with no AI provider: each point names the check, what it saw and what to do, and cites its rule. Whoever asked is told the reply is there, under the usual reminder rules, so a second ping about the same goal on the same day waits. The comment box's `@` now offers the Coach. The Coach reads only goals it is bound to, says nothing about one it cannot see, and posts nothing while it is turned off or in sandbox mode.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`83c7fdc`](https://github.com/open-okr/open-okr/commit/83c7fdcef2fc5fa8f4c08d2b7372c3425f340095) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When the Coach's nightly review finds two goals that double-count or oppose each other, both champions now hear about it, each about their own goal, citing `quality.conflict`. The finding on the goal carries the reason. It comes only from a run whose review ran with an AI provider, so with AI off nothing is sent.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`fe44fd1`](https://github.com/open-okr/open-okr/commit/fe44fd119bb4ba8b2bd61096d0f6e69a7072525f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cycle whose last day has passed now moves to Closing on its own, within the hour after the workspace's midnight, with an audit row. A facilitator can start closing early from phase 7 and take it back while the end has not passed. Closing stops publishing and nothing else: check-ins, edits and scores carry on until the cycle is closed. The cycle screen's header shows the status. A cycle created for a period that is already over starts as Closing; `cycles.create` takes an optional `asOf` date for a replay that writes history in order. `pnpm cadence:sweep` moves ended cycles too.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`187adeb`](https://github.com/open-okr/open-okr/commit/187adeb83c3407a7d93848f727d7e532b36d9ff4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A dependency in the register can name the key result that delivers it, and the register, the goal page and the monthly review show whether it has: Delivered once that key result reads 100%, Not delivered yet before, and Stopped when it is removed or its objective closed short. The depending team names it with "Delivered by" on the cycle's register or with `goals.setDependencyProvider`, and the providing team can name one of its own as it confirms. The key result must belong to a team's objective, and naming a different one asks the providing team to confirm again. A reader who cannot open the providing objective sees the team and no title or state. Delivery settles nothing: publish gate 4 still needs a confirmation, an escalation or a risk owner. Migration 0162 adds `key_result_dependencies.provider_key_result_id`.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`5184fc0`](https://github.com/open-okr/open-okr/commit/5184fc0fbb0facb3f558a7e75f67b828e4e4ed67) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Closing a cycle or a session, suspending a member, making a member a guest and changing the workspace's state need the destructive scope from an API token or an agent connection. A token with read and write is refused, naming the scope. The browser is unchanged.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`1daf169`](https://github.com/open-okr/open-okr/commit/1daf1691907fe717ee88c86e3c35a38f17c5f4b6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Errors in the browser are now reported too: the page sends each unexpected one to the instance's own server, which records it like a server error and, with a tracker configured, sends it on with its frames resolved to source files. Nothing goes from the browser to a tracker directly, and the tracker's address never reaches a page. Every error page has a "Copy details" button that copies the version, the reference, the time and the page for a bug report. The build now writes source maps for the browser's scripts.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`64d5ff2`](https://github.com/open-okr/open-okr/commit/64d5ff2d6c04344ed653bb6a4e4ec9cd85126686) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every unexpected server error is now one JSON line on stderr (`"kind":"error.report"`) and a count in the new `openokr_errors_total` metric, by where it was caught. The line names the class, the digest the error page showed, the route pattern, the action, the workspace and a scrubbed stack, and withholds any message that could quote what somebody typed. Refusals and Next's own redirects are not errors and write nothing. One error is written at most ten times a minute. Nothing leaves the host.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`891b520`](https://github.com/open-okr/open-okr/commit/891b520a1fec813928af81c0f5bb717915d1af16) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An instance can now send its unexpected errors to any tracker that speaks Sentry's protocol (Sentry, self-hosted Sentry, GlitchTip or Bugsink): set `OPENOKR_ERROR_DSN` to the tracker's DSN and restart. Nothing is sent unless it is set. `OPENOKR_ERROR_ENVIRONMENT` (default `production`) keeps a staging instance apart. A value that is not a DSN stops the instance starting and names the variable. Reports never slow a request, and the new `openokr_error_reports_dropped_total` metric counts any the tracker did not get. Helm takes the DSN from a Secret named in `errors.existingSecret`.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`010fd86`](https://github.com/open-okr/open-okr/commit/010fd86476c6159712042e3c94d95ca51920dfd0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A refused save now shows its message under the field it is about, rather than one sentence above the form, on the operator's lifecycle, plan, trial, limits and new workspace forms, the site message and support request forms, the workspace limits card and the new workspace form. Generic messages such as a field being too long or empty are worded in the reader's language. A REST refusal about one field now names it in `fields`, whatever its code.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`21e2cec`](https://github.com/open-okr/open-okr/commit/21e2cecb10ad518abb9c5ed340089cff7ecf8631) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin, Agents updates on its own as runs start, take steps and stop, without a reload. Each change sends only the run's id and version, and the screen re-reads the runs it may see. Cancelling a run that has just finished is now refused rather than marking it cancelled.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`f54b2a2`](https://github.com/open-okr/open-okr/commit/f54b2a2000e5492c0a440f44a69c2d478ac713c1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Prometheus can scrape `/api/metrics` with the instance's scrape token, `OPENOKR_METRICS_TOKEN`, which `./openokr up` and the Helm chart generate. The Compose observability profile works with no manual step. Without a valid token or an administrator session the endpoint answers not-found.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`d286d6b`](https://github.com/open-okr/open-okr/commit/d286d6bcc1112df18f5bbf89fdb78dbe813526b4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A desktop agent that speaks standard input and output rather than HTTP can now connect: `okr mcp` passes its messages to the instance's agent endpoint with an agent token, stored with `okr login --url <instance> --mcp-token <token>`. Every check and record stays on the instance, as over HTTP.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`3ceaefb`](https://github.com/open-okr/open-okr/commit/3ceaefb3e7d0e65a2f7485478d52d0f92827253c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Each finding `alignment.read` returns now says whether one click applies it (`oneClickApplicable`) and names its second goal (`targetGoalId`, `targetGoalTitle`). Only an open relink naming both goals says yes, and `alignment.applyFinding` decides by the same rule. The alignment panel offers Re-parent only where the read says yes, so a relink with no new parent no longer shows a button that is then refused. The target's title is shown only to a reader who can see that goal.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`db92b29`](https://github.com/open-okr/open-okr/commit/db92b2952c9c435025b8fe8b3339ec50478fa57a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Outbound webhooks, on Admin, Webhooks. An administrator adds a hook with an HTTPS address and the events it should receive, and gets its signing secret once. Each event is posted to every hook waiting for it, signed the Standard Webhooks way, with the subject as the hook's owner sees it then; one the owner cannot see is withheld. Failed deliveries are retried for about a day, every attempt is logged for 30 days, and a hook whose last 50 deliveries failed turns itself off and emails whoever made it. Webhooks are on REST and the command line, never an agent's tools.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`d5568dc`](https://github.com/open-okr/open-okr/commit/d5568dc883068667e2d6568a715b2c4ff38aa816) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An operator can cap how many outbox rows, the mail and nudges a write sets going, the relay claims for one workspace a minute: `OPENOKR_CLOUD_OUTBOX_ROWS_PER_MINUTE`, 60 or more, or 0 (the default) for unlimited. Over it, a workspace's rows wait their turn with nothing refused or dropped, so one tenant's import cannot delay everybody else's. Rows held this way are not counted as relay lag on `/api/status`, and two new gauges, `openokr_outbox_rate_held_workspaces` and `openokr_outbox_rate_held_rows`, show whether the cap is engaging. Migration 0159 adds `outbox.claimed_at`.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`808fcf4`](https://github.com/open-okr/open-okr/commit/808fcf40e7372399e23bc57a7bcdf6406502d570) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A file can be pasted or dropped into a comment or a document. It uploads at once, Post and Save wait for it, and once saved it is a link everybody who reads the comment or the document can open.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`0a02ee8`](https://github.com/open-okr/open-okr/commit/0a02ee8c1225a03abf0cf7f122f5662bf5a32675) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud instance, a plan can now carry its own limits: `"limits": {"actionsPerMinute": 1200, "concurrentActions": 8}` in the plan catalogue admits that plan's workspaces by those numbers instead of the instance's. Either may be left out, zero is unlimited, and a number below the instance floors is refused.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`fdfd4d7`](https://github.com/open-okr/open-okr/commit/fdfd4d7664730cdd7a1da69b053d7f12e39b626b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result's confidence can be set between check-ins, from its row in the OKR list or from the drawer, on the workspace's own confidence scale. The goal's feed says where it moved from. Agents and the API reach the same through `goals.updateConfidence`, which is in the core toolset.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`6b8c5b4`](https://github.com/open-okr/open-okr/commit/6b8c5b4ac2fe71ff361d21be836607e7be75ca29) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The setup wizard no longer saves a registration policy, so a cloud stays open behind its first account and `OPENOKR_REGISTRATION` keeps working after setup. A cloud operator sets the policy on the console's Instance screen. A cloud set up before 0.7.0 keeps the Invitation only the wizard saved, until the operator chooses again there.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`8d64aad`](https://github.com/open-okr/open-okr/commit/8d64aad08e3e250363b05cc7fdd3faf3aacf6069) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot and agent research now find published documents, KPIs and what a session agreed (its wins and shifts). A draft document and a facilitator's stage notes are never indexed. Content written before this release is indexed the next time it is edited.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`3d5de65`](https://github.com/open-okr/open-okr/commit/3d5de65ae9016df9658802fa5f9b39aa3008d908) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review's rail marks each stage the room has reached "Done" or "Not done" against its completion condition, and beside the advance an unfinished stage says what is missing, such as "2 key results have no score and reason yet", with "Move on anyway". A condition is shown, never enforced: only scoring still refuses to close while a committed miss has no explanation. The team retro has no condition, because nothing records when writing or voting ended. The new read `sessions.stageCompletion` is in the API at view access. The root-cause stage now reads as complete when everything graded cleared its threshold.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`7ab3a93`](https://github.com/open-okr/open-okr/commit/7ab3a934a3f4c67acd2e80e210c18073917c00e8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every REST call, agent tool, `okr` command and chat command that names a cycle, goal, key result, initiative, task, document or session now takes its short identifier as well as its UUID. A value that names nothing the caller can see, including one that is not an identifier at all, answers not-found rather than a validation error. The palette's jump by code finds all eight kinds, not only KPIs, and the agent's `fetch` tool reads a short link.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`05c6309`](https://github.com/open-okr/open-okr/commit/05c63097b2af210a9efa378dcfc94326343550d1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every cycle, goal, key result, initiative, task, document and session now has a short identifier, the ten-character address KPIs already had. New ones get it when they are made, a moved workspace keeps its own unless the target already uses one, and data change 0034 gives one to everything made before the upgrade. Run it before upgrading to 0.8.0, which makes the identifier required.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`d2bc062`](https://github.com/open-okr/open-okr/commit/d2bc062de5874f4e647daa865f167727d5315217) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Goal, initiative, task, document, session and cycle pages, and each key result on its goal's page, have a Copy link that copies a short link such as `/goals/aB3dE5fG7h`. Opening one lands on the page. The reads that answer these things now return `shortId` beside `id`, which stays the UUID.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`914d63c`](https://github.com/open-okr/open-okr/commit/914d63c5a30e5f0c69ad0f74f7a027ecf5340d1a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Wrong passwords now hold password sign-in for a while. Five in a row for one account from one network hold that network's next attempt for a minute, doubling to fifteen; twenty in a row from anywhere hold every network that has not signed in to the account in the last 30 days. Passkeys, single sign-on and a password reset still work and clear the hold. The sign-in page says how long to wait and links to the reset page. When an account hold begins, the instance audit chain records `auth.sign_in_held` and the account holder gets an email. Holds count in `openokr_sign_in_held_total`. The counts are kept in Postgres, so every replica shares them, and a daily job removes counts untouched for 30 days. Password reset requests are limited to five a minute per address, as intended; the rule named a path Better Auth no longer serves, so three applied. `auth.rate_limited` is written only for the address limiter's own refusals, with the address it counted.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`1de7a05`](https://github.com/open-okr/open-okr/commit/1de7a057340927f31392a4832492c2e87549c203) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cloud can offer trials at sign-up: with `OPENOKR_CLOUD_TRIAL_DAYS` and `OPENOKR_CLOUD_TRIAL_PLAN` both set, a workspace somebody signs up for starts on that catalogue plan for that many days, and the hourly trial sweep ends it. Either unset, or a plan the catalogue does not hold, starts no trial. A workspace on a trial counts as one of its owner's free workspaces.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`685a9f4`](https://github.com/open-okr/open-okr/commit/685a9f4d3ab88ac31bab2c370065bd4bff836ca4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The alignment score is stored. Every structural write saves its cycle's score beside the findings, and a new read, `alignment.score`, returns it with its band and what it is made of. The Work Map reads that one row instead of computing the whole cascade on every load. The band is read from the cycle's thresholds when the score is read, so moving a workspace's bands shows at once. Cycles from before the upgrade are computed on read until an hourly job stores them, or `pnpm alignment:fill` does it now. Deleting or restoring an objective, changing its level, or removing a key result now also updates the score of the cycles whose objectives hang from it.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`87e6253`](https://github.com/open-okr/open-okr/commit/87e62537e546b25a630bcdcf994a30b065452290) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The members who can answer for a workspace get an inbox item when support asks to enter it and when a support session ends, linking to Admin, Support, which shows what each session did. A support request is audited in the workspace, and is refused for a suspended or closed workspace. Ending a session works in a frozen workspace.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`978e2b1`](https://github.com/open-okr/open-okr/commit/978e2b1966b562da378e25d00bd8df5c17b1efc1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace's owners and administrators are emailed seven days before its trial ends and again when it ends, saying what happened. In the trial's last week they see a notice naming the day, the plan and what happens if nobody chooses, with a link to choose a plan. A workspace a trial left read-only says so in its banner and on Admin, General, and links to Plan and seats. The closure and erasure emails' export button now opens Backups.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`9adacae`](https://github.com/open-okr/open-okr/commit/9adacae3644d2065e044a89d28617af29a348cd4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An operator can start, extend or remove a trial on a workspace's console page: a plan, an end date and a reason the customer reads in their audit log. An hourly job ends each trial past its date: a live subscription carries on, people who fit the default plan move to it, and otherwise the workspace goes read-only, with nobody removed, until somebody subscribes or makes the people fit and presses Settle. Extending the trial lifts that read-only mode. `pnpm cloud:trials` lists what is due, and `--write` ends them now. Nothing happens on a self-hosted instance.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`64b33fa`](https://github.com/open-okr/open-okr/commit/64b33fae978719b9de9d958f0ce2cfda8e7c4271) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `initiatives.update`, `tasks.update`, `documents.update`, `kpis.update`, `spaces.update` and `cycles.update` take an optional `read`: the values you read for the fields you change. When it is sent, a field somebody changed since is refused with `409 conflict`, the values stored now and who changed it, and nothing is written. A change to a field nobody else touched still saves. A call that sends no `read` writes exactly as before.
  
  The screens that edit them send what they read: an initiative's status and capacity, a task's due date, how a KPI is judged with its owner and tier, a space's name and mission, and a cycle's setup card and publication deadline. When somebody changed the same field first, the screen says who and what it reads now, and offers Keep mine or Take theirs instead of saving over it.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`c11d173`](https://github.com/open-okr/open-okr/commit/c11d1730e1e1bd417ef50b4742e9a6d549c5ae0e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Any write on the REST API can now be checked without committing it: add `?validate=true`, or `--validate` to an `okr` command. The instance runs the write's own checks and access rules, then rolls everything back, and answers the input with its defaults filled in and what the write would have returned, or the same refusal the write would give. A few writes that are not one database operation answer 400 instead, and the OpenAPI document marks every write that can be checked.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`a59ebf4`](https://github.com/open-okr/open-okr/commit/a59ebf41e9328094671b1b56f1b140b7969d5f1f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin, General has a Limits card for the storage quota, the export and import row limits, message log retention and the agent cost cap per run. On a managed cloud the storage quota and the agent cost cap are set by the provider on the operator console, and the card shows them read-only.

### Patch Changes

- [#199](https://github.com/open-okr/open-okr/pull/199) [`5b5e915`](https://github.com/open-okr/open-okr/commit/5b5e915f3a9a34b94e56eee367ad02f51214f979) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin and account forms show a refused value under its field: the AI console's base URL, model, budget owner and allowed hosts, Admin > General's timezone and trusted domains, the workspace name and colour, a new role's name, an invitation's domains, a personal AI key, and an API token's name. A value the server's rules refuse on these screens is now said in words, where some showed a block of code or opened the error page.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`7aba7e0`](https://github.com/open-okr/open-okr/commit/7aba7e081b65fa9e7e3fa85ff7ea19060928893c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An agent connection refused a tool beyond its scope now leaves an audit row naming the member, the tool, the scope it needed and the channel. The activity it writes is private, so a retrying agent cannot fill the feed.

- [#193](https://github.com/open-okr/open-okr/pull/193) [`40b09ae`](https://github.com/open-okr/open-okr/commit/40b09ae577df122d5630d68dd2ba246a31ed47ad) Thanks [@agungksidik](https://github.com/agungksidik)! - Switching between the tabs of an area (OKRs, KPIs and Map; To do and Activity; Initiatives and Board) no longer reloads the whole page, and opening Workspace admin from the avatar menu draws the page once instead of twice.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`22e7f5a`](https://github.com/open-okr/open-okr/commit/22e7f5a58f66514724f0bf82931339a5027ccca6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The console-mail banner on Admin > General says what the log really holds: in production a masked address and the subject, never the body; on a development machine the whole message.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`7656fc0`](https://github.com/open-okr/open-okr/commit/7656fc0a7599825a1e5d4a8628fb87dfcd00c431) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The cycle workspace shows a refused value under its field: a missing title, a key result without a baseline, a session date, a mission or a capacity note. A value the server refuses, such as an issue longer than it takes, no longer opens the error page.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`e39884d`](https://github.com/open-okr/open-okr/commit/e39884dcfdda1133e9300b56537101ce85113a54) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A closed cycle's phase 7 links to the minutes of each review held for it, so nobody has to find the session first to read what the review decided.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`8e18326`](https://github.com/open-okr/open-okr/commit/8e1832688a142fb1304bc78a454c901667f8ccba) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `./openokr status` names the data changes not yet complete, `./openokr data-change` runs them inside the Compose container, and `pnpm db:change --status` reports them from a checkout.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`37a59be`](https://github.com/open-okr/open-okr/commit/37a59be5dd6a991e1bfaa1cfa56b7619fb5291fd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A quarterly cycle can no longer write the annual frame. `frame.set` takes an optional `cycleId`, the cycle the write is made from, and refuses a quarterly one; an annual cycle, or a call naming no cycle, writes as before. A quarterly cycle's phase 0 shows the frame read-only and links to the annual cycle.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`e18f89a`](https://github.com/open-okr/open-okr/commit/e18f89a41e3a20bfd5cb7b1e1ab2a1a7f8107595) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A frozen or read-only workspace can export its archive, so the migration cutover can freeze the source and then export it, and a closed customer can take their data.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`c47a558`](https://github.com/open-okr/open-okr/commit/c47a558f5789f2748dae7b1b831795a75aa82cfa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Goals and key results show a refused value under its field: an objective's title, a close with no retrospective, a key result's value, status or line, a new objective's reason, and a new cycle's date. A title longer than the server takes no longer opens the error page.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`dbe4300`](https://github.com/open-okr/open-okr/commit/dbe43006a83a1cd44ab7fd8ee895755e94d496de) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart accepts `instance.registration=company_domains`, which the application and Admin > General already offered.

- [#192](https://github.com/open-okr/open-okr/pull/192) [`005c0c0`](https://github.com/open-okr/open-okr/commit/005c0c0853e550ea49266d876acf996ddf9c0f65) Thanks [@agungksidik](https://github.com/agungksidik)! - The Helm chart upgrades again with `--reuse-values` from a release that had no `cloud` settings.

- [#193](https://github.com/open-okr/open-okr/pull/193) [`b9ea56c`](https://github.com/open-okr/open-okr/commit/b9ea56c5a49b8a223f3db8ccb94773b4703ff33c) Thanks [@agungksidik](https://github.com/agungksidik)! - Links inside screens (the Map's shortcuts, the cycle and phase links, the KPI tabs, the drawer and diagram links, the To do list and others) open the next screen without reloading the whole page.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`6fb871f`](https://github.com/open-okr/open-okr/commit/6fb871ff1b6e54b2a5e2479289f4f4308534f1bd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The list keys reach more screens: `j` and `k` walk the OKRs list, the board's cards, the sessions list and the people directory, and `e` puts the caret in an objective's or key result's title. `[` and `]` move to the previous or next objective in its cycle, and to the previous or next task on its space's board, with links that say so for anybody not using the keyboard.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`2c68618`](https://github.com/open-okr/open-okr/commit/2c68618162a2928c15a57693a27968af1ed46777) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - More of the keyboard works, and `?` now opens the shortcut list on every keyboard: `/` puts the caret in the topbar search, which now searches, `c` opens `+ New`, `j` and `k` walk the initiatives list and the proposal queue, `e` edits an initiative's status, `x` chooses a proposal, and `[` and `]` move between initiatives, each listed under `?` where it works.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`87b9c9a`](https://github.com/open-okr/open-okr/commit/87b9c9a7e327b83ebd7cb29246caa67cd6001a3a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The KPI forms show a refused value under its field: a new KPI, category, tree or driver with no name, a recovery fix with no owner or date, a key result whose target is not a number, and a suggested KPI's thresholds. The KPI panel stays open while a field is refused, and a value the server refuses no longer opens the error page.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`c53f475`](https://github.com/open-okr/open-okr/commit/c53f4751a2e29f4068dcf7d89440a54d1ab940a5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Channel message log retention runs on its daily schedule. Its scheduled run used to run the OKR Champion instead, so a retention window a workspace set never deleted anything.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`27b32e2`](https://github.com/open-okr/open-okr/commit/27b32e2c7a1a2fa6a50fe52c9ef16baaeacb6e6b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - METHOD.md and the product agree again. The committed-objective pair from METHOD.md §4.6 shows on the committed floor rule's page. METHOD.md §6.5 says the OKR Champion proposes and closes recovery OKRs, as the product already did. The planning-open rule says four weeks before a quarterly cycle. Daily joins the check-in frequencies METHOD.md names, and the workspace picker stops offering quarterly, which no goal checks in at.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`cd61810`](https://github.com/open-okr/open-okr/commit/cd6181095aa7d2c1961cf2ca694610cf3d8cf958) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The operator console's workspace list can be searched by name or slug and filtered by state and by plan, and it shows each workspace's last activity from the usage snapshot.

- [#192](https://github.com/open-okr/open-okr/pull/192) [`25447b7`](https://github.com/open-okr/open-okr/commit/25447b75e076586eda4b0320689fc747b660fb2e) Thanks [@agungksidik](https://github.com/agungksidik)! - The outbound address guard now recognises every IPv6 form of a private IPv4 address.

- [#193](https://github.com/open-okr/open-okr/pull/193) [`846bc43`](https://github.com/open-okr/open-okr/commit/846bc43e3495478dc2777128a35a731a083a0d52) Thanks [@agungksidik](https://github.com/agungksidik)! - A new tab no longer loads its first page twice. The page and the version check now agree on the running build when APP_BUILD_ID is unset, so signing in shows Home once.

- [#192](https://github.com/open-okr/open-okr/pull/192) [`bd0994f`](https://github.com/open-okr/open-okr/commit/bd0994f1b322f4ea40435cb099cb64bf929f2d3b) Thanks [@agungksidik](https://github.com/agungksidik)! - `./openokr restore` restores uploaded files again, and stops before touching the database when the backup cannot be decrypted.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`de6f48d`](https://github.com/open-okr/open-okr/commit/de6f48d63d6379ee5f137a345820522c9eae735a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A goal whose reviewer is also its champion now says so, on the drafting form as the two are chosen and on the goal's page, its drafting card, its row and its drawer, and the goal is still saved.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`fe363f6`](https://github.com/open-okr/open-okr/commit/fe363f6edd8f9af86e9709bfd2bf6ea407e9e4d0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Saving rich text that holds a file still uploading is refused on the server, as the editor already did in the browser.

- [#192](https://github.com/open-okr/open-okr/pull/192) [`f675d03`](https://github.com/open-okr/open-okr/commit/f675d03c13bac22653cb0f537c84a758878f7b76) Thanks [@agungksidik](https://github.com/agungksidik)! - `./openokr upgrade` now prints the rollback steps in the order the upgrade runbook gives them.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`ac6c634`](https://github.com/open-okr/open-okr/commit/ac6c63473ddbacbc836cad24213b3821de5013e1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The operator console's workspace list shows seats used, as the plan's seat limit counts them (people here or invited, and invitations still waiting), against the plan's seats, in the warning tone at the limit. A workspace's usage panel shows members and seats used side by side. Until the next hourly measure the cell reads "not measured".

- [#199](https://github.com/open-okr/open-okr/pull/199) [`c4cf7bf`](https://github.com/open-okr/open-okr/commit/c4cf7bf2846c6609fd118e422b4d58ce11adb879) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Sessions, profiles and check-ins show a refused value under its field: a blocker with no owner, a coordinator's note left empty, a session time that is not one, a person's name longer than it takes, one quiet hour without the other, an erasure's name typed differently, and a key result's value in a check-in. A check-in refused on one field no longer moves on as if it were published.

- [#193](https://github.com/open-okr/open-okr/pull/193) [`a402b28`](https://github.com/open-okr/open-okr/commit/a402b286aad23f315a477a60f17eafd86dbe4bdc) Thanks [@agungksidik](https://github.com/agungksidik)! - Use the shared DateInput calendar for datetime fields as well as date-only,
  range and inline fields. Session scheduling and site messages pair it with
  TimeInput while preserving combined form values, timezone information and
  date/time bounds.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`849ec96`](https://github.com/open-okr/open-okr/commit/849ec96c806a02a6a0a59f4c578d76cea0d51c93) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The per-address limits on sign-in, sign-up, the second-factor checks and password reset requests are counted in Postgres, so two replicas no longer allow twice the limit. Other authentication requests keep their in-process count, so checking a session costs no query. When ten wrong second-factor codes lock an account's second factor for 15 minutes, the instance audit chain records `auth.second_factor_locked`; the lock itself was already Better Auth's default and is now set explicitly.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`220611a`](https://github.com/open-okr/open-okr/commit/220611aa1ea09b302678c81d0dd692bf7d92700d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The space forms show a refused value under its field, and a value the server refuses, such as a name longer than a space takes, no longer opens the error page.

- [#192](https://github.com/open-okr/open-okr/pull/192) [`169a41b`](https://github.com/open-okr/open-okr/commit/169a41bb20b83f1c38d31161717903ebe2f34c37) Thanks [@agungksidik](https://github.com/agungksidik)! - Single sign-on now links and enforces only for members of the connection's workspace.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`802f47f`](https://github.com/open-okr/open-okr/commit/802f47f219673cc80402e3a256d78b2856ad1737) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Two people pressing continue on the same session stage move it once, not twice. `sessions.advanceStage` takes an optional `fromStageKey` and refuses an advance from a stage the session has already left.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`ba25c59`](https://github.com/open-okr/open-okr/commit/ba25c59ea443a488054c2b97782ef09cb55d7dc2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The four `/api/status` thresholds are read from the stored instance settings as well as the environment, and an "unavailable" threshold at or below its "degraded" one stops the boot with a message naming both.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`fa89f50`](https://github.com/open-okr/open-okr/commit/fa89f50307b182e2e6847a68a2de7a4d38f8aea4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Expired support sessions are ended every five minutes, so the owner's screen stops showing them as live. `pnpm cloud:support-sweep` does it now, for an instance running with `OPENOKR_SCHEDULER=off`.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`fc15938`](https://github.com/open-okr/open-okr/commit/fc15938e2f910e08b3bf76a4fbe027623074bfbf) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The support session sweep counts a session it cannot end and carries on, instead of stopping at the first one.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`7405218`](https://github.com/open-okr/open-okr/commit/7405218613d6546e651ed144805805a0d2ff66b9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A token's scopes now hold for everything a call causes. A token without the destructive scope can no longer apply an agent's or the copilot's proposal whose action is destructive, such as deleting a goal; it is refused with insufficient_scope, naming the action and the scope it needs, and the proposal stays pending. Applying from the review inbox in the browser is unchanged.

- [#199](https://github.com/open-okr/open-okr/pull/199) [`8b8e3bf`](https://github.com/open-okr/open-okr/commit/8b8e3bff51de9892ed0c929f144a802f54c4870e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Adding an initiative, a task, a checklist line or a document shows a refused value under its field, such as a missing owner or a title longer than the server takes, which no longer opens the error page. Moving a card or changing a row's status says a refusal in a sentence, as before.
- Updated dependencies [[`25447b7`](https://github.com/open-okr/open-okr/commit/25447b75e076586eda4b0320689fc747b660fb2e), [`a402b28`](https://github.com/open-okr/open-okr/commit/a402b286aad23f315a477a60f17eafd86dbe4bdc), [`169a41b`](https://github.com/open-okr/open-okr/commit/169a41bb20b83f1c38d31161717903ebe2f34c37)]:
  - @openokr/adapters@0.7.0
  - @openokr/ui@0.7.0
  - @openokr/core@0.7.0
  - @openokr/agents@0.7.0
  - @openokr/config@0.7.0
  - @openokr/formats@0.7.0
  - @openokr/method@0.7.0

## 0.6.0

### Minor Changes

- [#185](https://github.com/open-okr/open-okr/pull/185) [`58a238e`](https://github.com/open-okr/open-okr/commit/58a238e58a03a444bdcc991bd26bbd2df6643c0f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A provider can now give each plan an allowance of AI credits on its own key, with `aiCredits` in the catalogue. A workspace's own key spends none. With none left, AI pauses until the 1st with a banner saying so, and everything else keeps working. Background agents can use at most half the allowance by default.
  
  A deployment key set with `OPENOKR_AI_PROVIDER` now serves every workspace with no provider of its own. **On a self-hosted instance that sets this, AI turns on for those workspaces**, which is what the setting always said it did. `aiMonthlyUsd` is gone from the plan catalogue: use `aiCredits`.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`0aa74ca`](https://github.com/open-okr/open-okr/commit/0aa74cacef2607bb47f3edbadbc90dfa25523e95) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - With billing on, an administrator can now buy and change a plan on Admin, Plan and seats, monthly or yearly, at the prices and in the currency the provider set in Stripe. More seats starts now and Stripe charges the difference. Fewer seats waits for the end of the period, and is refused below the headcount. Cards, invoices and cancelling are under Manage billing. See `docs/install/cloud.md`.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`0669473`](https://github.com/open-okr/open-okr/commit/06694735e1c79525ab95b1be27ee45f6120dc782) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud, a workspace's owner can now close it on Admin, General by typing its address, after being shown the date it will be deleted, where to export it, and that the subscription will not renew and nothing is refunded. Closing asks Stripe to stop renewing the subscription at the period's end, and emails every owner and administrator who closed it, when it will be deleted and how to undo it. An owner who closed an active workspace can reopen it until then. A closed workspace's banner gives both dates, and the operator console shows when each closed workspace will be deleted.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`3a0584b`](https://github.com/open-okr/open-okr/commit/3a0584b93b4f3aa1cdc025d97320595f586a038a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace can now be created after sign-up. An operator creates one from the console and names who will own it, which is how a group gives each company its own. A signed-in person can start one from the account menu wherever sign-up is open to them, and a provider with a free plan can limit how many free ones a person may own.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`a8c7d00`](https://github.com/open-okr/open-okr/commit/a8c7d00af11b1dcab4f1e74c9985f75974b8a005) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A plan with top-ups can now buy more AI credits on Admin, Plan and seats, at the price and in the currency the provider set in Stripe. Purchased credits are spent after the month's allowance, the soonest to expire first, and last twelve months unless the provider sets another length.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`3ffd58e`](https://github.com/open-okr/open-okr/commit/3ffd58e857bc9448853ba72fe54c90446215229d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cloud provider can now name the plan a new workspace starts on, with `OPENOKR_CLOUD_DEFAULT_PLAN`, so a free plan can have a limit on people. Nothing changes unless you set it.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`85e733c`](https://github.com/open-okr/open-okr/commit/85e733caa6de7af36b09f1290261ffe75c60893c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cloud can now erase a closed workspace once its retention window has passed, with `pnpm cloud:erase --write` on the deployment's schedule (`./openokr erase --write` in Compose, `cloud.erasure.schedule` in Helm). It deletes the workspace's rows in every table, its audit trail, its files and export archives, its Stripe customer, and the accounts of people who belong to no other workspace, then writes a receipt with nothing personal in it, which `pnpm cloud:sweep --erased` lists. Nothing is erased while `OPENOKR_CLOUD_CLOSURE_RETENTION_DAYS` is 0, its default. It runs as the database owner, because the application's own role still cannot delete an audit row, and it resumes where it stopped. The operator console counts closed workspaces past their window and shows one being erased, and a Stripe event for an erased workspace is acknowledged instead of refused.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`cdf9ea2`](https://github.com/open-okr/open-okr/commit/cdf9ea229d04bf9368fb3a024b08ebfe2d4cd9f3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud with a retention window longer than a week, the owners and administrators of a closed workspace are now emailed seven days before it is deleted, once per closure, with the date, a link to export it, and whether they can still reopen it.

- [#183](https://github.com/open-okr/open-okr/pull/183) [`6ee33cc`](https://github.com/open-okr/open-okr/commit/6ee33ccbdbfe2c1de9eeb0fd04e9998f574764ee) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Agent setup covers Grok Bot: `/agent-setup/prompt.md` now tells it to add the server in chat and sign in with OAuth. The step comes from published documents and guides and has not yet been run on a live Grok Bot.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`41da8f1`](https://github.com/open-okr/open-okr/commit/41da8f128a8dcdb8921c6e670f6fa2bba8d91a2c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - One instance can now run a workspace per company. With `OPENOKR_CLOUD=true` and no plans there is no plan screen and no seat limit, a workspace from before the flag appears in the console within the hour, and `OPENOKR_AI_ALLOW_PRIVATE_ENDPOINTS` lets a group use its own AI server. The console's usage figures now refresh on their own. See `docs/install/group.md`.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`7e48e69`](https://github.com/open-okr/open-okr/commit/7e48e69190fd49d5e2ed5fd629f282a7c941bd06) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An instance can now name its own source code link, terms, privacy policy and support address, with `OPENOKR_SOURCE_URL`, `OPENOKR_TERMS_URL`, `OPENOKR_PRIVACY_URL` and `OPENOKR_SUPPORT_EMAIL`. The sign-up page shows the terms and privacy links once they are set. Support access now uses the instance's own name rather than "OpenOKR", and the account menu's link reads "Source code".

### Patch Changes

- [#184](https://github.com/open-okr/open-okr/pull/184) [`5f7ba5b`](https://github.com/open-okr/open-okr/commit/5f7ba5bfde8c13f45057bb99b027bb64a3639477) Thanks [@agungksidik](https://github.com/agungksidik)! - The Admin pages show a spinner on the control that is saving: the agent switch and policy, proposal queue, run buttons, nudge rules, role matrix and member roles, imports and export, audit log, directory token, single sign-on, branding, plan change, invitations and support access. A small spinner also waits 200 milliseconds before it appears.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`bb6d363`](https://github.com/open-okr/open-okr/commit/bb6d363904612a31c971c362b63275455af70293) Thanks [@agungksidik](https://github.com/agungksidik)! - Sign in, sign up and password reset, the account security page (passkeys and one-time codes), data export, setup and the welcome wizard show a spinner on the button that is waiting on the server.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`d074077`](https://github.com/open-okr/open-okr/commit/d074077fb4e355489889c261fb6301fd80097be5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every AI call now records which feature and which agent made it, so usage can be read that way. Starting a checkout, opening the billing portal, buying credits and changing plan each leave a row in the audit log saying who asked.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`2ac8318`](https://github.com/open-okr/open-okr/commit/2ac83182e4edf4b79cdf2390d1f604660882d6b7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The groundwork for taking payment: a billing port with Stripe behind it, and the tables to record it. Nothing changes until a provider sets `OPENOKR_BILLING_PROVIDER`, and with it unset the Stripe code is never loaded.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`bf3bd64`](https://github.com/open-okr/open-okr/commit/bf3bd6419f4ed57cdba0b1e0a4c07055316e8238) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - With billing on, a signed webhook from the payment provider now moves a workspace onto the plan it paid for. If a subscription ends, the workspace moves to the default plan when its people fit. Otherwise it goes read-only until seats are freed or payment resumes, and nobody is removed.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`cb65553`](https://github.com/open-okr/open-okr/commit/cb65553cf1ab4e21f07abde54786d32d6dbd7501) Thanks [@agungksidik](https://github.com/agungksidik)! - A spinner shows on the control that is saving in the board (deleting a card), the cycle admin and AI assists, documents (save and publish), initiatives, KPIs, spaces (holidays) and tasks (checklist, due date and rail buttons).

- [#184](https://github.com/open-okr/open-okr/pull/184) [`1f99cd2`](https://github.com/open-okr/open-okr/commit/1f99cd2c055f938e2ec418154a946c15b749800b) Thanks [@agungksidik](https://github.com/agungksidik)! - Every Save, Delete or other submit button in a form shows a spinner on the button that was pressed and cannot be pressed twice while the server works on it.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`89dce96`](https://github.com/open-okr/open-okr/commit/89dce9658666fcc9af4200d32e98bc69744272a0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cloud can now be set up from an install with no checkout. The Helm chart gains `cloud.*`, `extraEnv` and `extraEnvFrom`, `./openokr operator` grants the operator role, and `docs/install/cloud.md` says how to turn all of it on.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`b34449b`](https://github.com/open-okr/open-okr/commit/b34449b7fccdc07a25f0644b4e4798592f0f1de5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The AI model list and its prices now match what Anthropic, OpenAI and Google charge today, and cached tokens are counted at their cheaper rate. A workspace that has not chosen its own models moves to the current defaults: Claude Haiku, Sonnet and Opus 5.5, GPT-6 Luna, GPT-6.1 Terra and Sol, and Gemini 2.5 Flash Lite, 3.5 Flash Lite and 3.8 Flash. A workspace that chose an earlier model keeps it. Models you add yourself now work: only the built-in list was being priced, so no OpenAI-compatible endpoint, and no local model outside the list, could ever answer.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`d9fbffe`](https://github.com/open-okr/open-okr/commit/d9fbffe43431c307d00a9b67b8a4e4b47780b3d6) Thanks [@agungksidik](https://github.com/agungksidik)! - In the Goals drawer, removing one dependency shows the spinner only on that row, and the button keeps keyboard focus while the unlink is sent.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`223c496`](https://github.com/open-okr/open-okr/commit/223c49648acfe851591c5ac460769d7ff4ad2483) Thanks [@agungksidik](https://github.com/agungksidik)! - The Goals page and Admin > General show a spinner on the control that is saving: the check-in, key result and objective forms, the cycle and goal writes, the rows of the list while a change is on its way, and the Save and Reset buttons.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`0699a5f`](https://github.com/open-okr/open-okr/commit/0699a5f0829ae69fb3946192b5599aee00f864c4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every AI call is now recorded, including a copilot answer somebody stops partway. Nothing recorded them before, so the usage card always read zero and no AI budget ever stopped anything. **If you set a budget earlier, it starts to apply from this release.** Check it on Admin, AI.

- [#187](https://github.com/open-okr/open-okr/pull/187) [`259df7f`](https://github.com/open-okr/open-okr/commit/259df7ff286538cec9e4a97da0800df451ed564a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud with seat limits, a personal invitation now holds a seat from the moment it is sent, as the plan screen always said. Before, only people who had joined were counted, so while seats were free an administrator could invite any number of people, and each one past the limit was refused when they clicked the link. Now the invitation past the limit is refused instead, naming both numbers. An invitation releases its seat when it is accepted, revoked or expires. Asking the same person twice holds one seat, and the plan screen lists each pending invitation among the seat holders. A move to a smaller plan is still judged by the people already in the workspace.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`de99bc9`](https://github.com/open-okr/open-okr/commit/de99bc9ea8b50edc790fc0950af3bde893ca8eb4) Thanks [@agungksidik](https://github.com/agungksidik)! - A button's spinner waits 200 milliseconds like the bar at the top, so a fast save shows nothing. A button waiting on the server is refused with aria-disabled instead of disabled, so it keeps keyboard focus.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`79dbe44`](https://github.com/open-okr/open-okr/commit/79dbe441aed8f926ff9bf451b5f7300c19ea6094) Thanks [@agungksidik](https://github.com/agungksidik)! - The people profile (picture, leave, member fields) and the operator console (lifecycle, plan, site message, support request) show a spinner on the control that is saving.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`c30cf37`](https://github.com/open-okr/open-okr/commit/c30cf3727fd433b596adb441fb56afc02ffef564) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud instance, a workspace's administrator can no longer move it onto another plan themselves, because nothing asked them to pay for it. Admin, Plan and seats now says who to contact, and an operator changes the plan from the console. The same action is refused over the API, the command line and the agent tools.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`34b0e33`](https://github.com/open-okr/open-okr/commit/34b0e331b631ab2861564f76d387b26bb80ffc67) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On a cloud, a workspace's own administrator can no longer lift a provider's suspension, the read-only mode that follows an unpaid subscription, or a closure, whether from Admin, General or through the API. Admin, General and the banner now say who holds the workspace instead of offering a switch that would be refused. Closing through the API now asks for the workspace's address, needs a token with the destructive scope, and is no longer one of an external agent's tools. A workspace the provider suspended can only be closed by the provider, so a legal hold cannot be turned into a deletion.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`cbd5e33`](https://github.com/open-okr/open-okr/commit/cbd5e33f580a4b101844dcf398f860052e1ba379) Thanks [@agungksidik](https://github.com/agungksidik)! - The session screens show a spinner on the control that is saving: the confidence round, diagnostic, digest, forward plan, monthly and quarterly reviews, narratives, process health, recognition, reset, room pulse, root cause, scoring, team retro and the schedule form.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`16b5702`](https://github.com/open-okr/open-okr/commit/16b570287639b2dd747cf6831abad15e4748240e) Thanks [@agungksidik](https://github.com/agungksidik)! - The Copilot proposals, first-visit tour, workspace switcher, sign out, comments and reactions, attachments, delete and watch controls, section retry, site messages, support banner, coach suggestions, export button, nudge snooze and the practice and rhythm reset buttons show a spinner while they wait on the server, and the raw buttons among them keep keyboard focus.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`eb02a1b`](https://github.com/open-okr/open-okr/commit/eb02a1b0d67e62e7a978e22830ce8662d4b65ffb) Thanks [@agungksidik](https://github.com/agungksidik)! - The Sign out button in the account menu is drawn like the other menu rows, and shows a spinner while it signs out.

- [#185](https://github.com/open-okr/open-okr/pull/185) [`cadcb0b`](https://github.com/open-okr/open-okr/commit/cadcb0b17dac78fc758e8118fecfffcea0da3dc6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - AI drafting, rewriting, check-in wording and thread summaries now work on Claude Sonnet 5.5, Opus 5.5 and Fable 5.1. Those models refuse the forced tool call the Anthropic driver used for every structured answer, so each of those features failed on them and quietly showed no draft. The driver now asks for structured output, which every current Claude model has, and keeps the forced tool only for older models without it.

- [#184](https://github.com/open-okr/open-okr/pull/184) [`36fc142`](https://github.com/open-okr/open-okr/commit/36fc1426095d0835ea8f01dd41038a6774a6edf8) Thanks [@agungksidik](https://github.com/agungksidik)! - Messages on account security, the coach strip, drafting assists, capacity, space membership, the operator lifecycle and the session screens now follow the chosen language.
- Updated dependencies []:
  - @openokr/adapters@0.6.0
  - @openokr/agents@0.6.0
  - @openokr/config@0.6.0
  - @openokr/core@0.6.0
  - @openokr/formats@0.6.0
  - @openokr/method@0.6.0
  - @openokr/ui@0.6.0

## 0.5.0

### Minor Changes

- [#177](https://github.com/open-okr/open-okr/pull/177) [`5e8e96b`](https://github.com/open-okr/open-okr/commit/5e8e96bc656aa8ebdde590f6a7a0f257463989d3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The agents have faces. The OKR Coach is blue, the OKR Champion is green, and the copilot and any custom agent wear a face in the text colour that follows light and dark. A face shows a mood that fits what the agent is saying: a sad Champion on an overdue check-in, a thinking Coach on a quality question, a happy one when every check passes. Faces appear on Agents and runs, the copilot, the inbox, the goal page, the Draft Coach, the alignment panel and the method pages. An idle face blinks and glances on a slow loop; the other moods play on hover and when the mood changes, and loop only while an agent is working. Every face holds still for anyone who asks for reduced motion.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`5438611`](https://github.com/open-okr/open-okr/commit/54386118561ddf2620eb753f9e5a0190f5b2cfb0) Thanks [@agungksidik](https://github.com/agungksidik)! - The agent setup pill on Home shows the marks of the agents it covers and adds steps for Codex and Cursor. Its close button appears on hover.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`6172032`](https://github.com/open-okr/open-okr/commit/6172032c6eb7bed71b06073511ebc91dca6a95ed) Thanks [@agungksidik](https://github.com/agungksidik)! - The agent setup button copies one line. The agent fetches the steps from the instance's new public `/agent-setup/prompt.md`, which covers Claude Code, Codex, Cursor, GitHub Copilot, OpenCode, Windsurf, Hermes Agent and ChatGPT and holds no token.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`02e97c4`](https://github.com/open-okr/open-okr/commit/02e97c486934e38c5abd09108d9385aeed732f3e) Thanks [@agungksidik](https://github.com/agungksidik)! - Activity counts unread on the server, so its number no longer stops at the 50 rows a page holds, and the Updates badge says what it adds up ("3 to do, 19 unread"). A check-in group in Activity is named after its objective. A Board card can be deleted, after a confirmation. The first-visit tour outlines its stop with a dashed line that does not read as keyboard focus, scrolls the stop into view, and shows no Back on the first stop.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`0c03fdf`](https://github.com/open-okr/open-okr/commit/0c03fdfd59290e68f1f67349297858ce2ef08357) Thanks [@agungksidik](https://github.com/agungksidik)! - The person accountable for a goal is called the Owner by default, where it was the Champion. "Champion" is now the suggested alternative on the terminology card, and a workspace that renamed the term keeps its own word. The OKR Champion agent keeps its name. METHOD.md §0 and §2.5 say Owner, and the quality checks, gates, rule pages and goal exports follow. Goal list exports head the column "Owner".

- [#178](https://github.com/open-okr/open-okr/pull/178) [`ff7b2d5`](https://github.com/open-okr/open-okr/commit/ff7b2d5cdd48a187caffb163ac0e7766b4670f27) Thanks [@agungksidik](https://github.com/agungksidik)! - The setup wizard reads plainly: "Step 1 of 5" with a progress bar, the local time for the chosen zone, a Back button from step 2, "Weekly (recommended)", 44px rhythm buttons, templates as a radio group, and "Add sample data" or "Skip and finish" at the end. The Work Map's three figures explain themselves on hover, and its confidence chip reads "High, 8 in 10" with the bands on hover. Goals and search say objectives where they said goals.

- [#168](https://github.com/open-okr/open-okr/pull/168) [`3dbba8c`](https://github.com/open-okr/open-okr/commit/3dbba8cabe4736ebe041dec8eb365a4f5ee0bfc9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every setting, profile and comparison row on Admin, Practice has a small "i" that says what it decides, in a sentence or two, with a link to its exact section of the method for the full write-up. It opens on hover, on tap and from the keyboard. The practice read in the API now returns each setting's summary as well.

- [#167](https://github.com/open-okr/open-okr/pull/167) [`570a0a2`](https://github.com/open-okr/open-okr/commit/570a0a2f6023efa1b5a613e63b68dbb42b1834b1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin, Practice has a "Compare profiles" button that shows Recommended, Google-style, Radical Focus, Lightweight and Governed side by side: every setting and threshold one of them changes, with the profile in use marked and each value that differs from Recommended in bold. The page also links to the full method, as the running release shipped it. METHOD.md carries the same table, and the conformance check now holds it to what choosing each profile does.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`c426fe2`](https://github.com/open-okr/open-okr/commit/c426fe2115bfdd5ce7eab2edd526fa1b89d0585f) Thanks [@agungksidik](https://github.com/agungksidik)! - An administrator can now choose who may create an account from Admin > General > Registration. The choices are Invitation only, Company email addresses and Anyone. Under Company email addresses, a company address can sign up and start a workspace. A Gmail, Yahoo, Outlook or other free mail address is refused with the reason, unless an invitation admits it. Every change is written to the instance audit chain. `OPENOKR_REGISTRATION` is now read when nothing has been saved in the application. A free mail provider can no longer be added as a trusted email domain.

- [#174](https://github.com/open-okr/open-okr/pull/174) [`91af1bf`](https://github.com/open-okr/open-okr/commit/91af1bfb6bcc8c82045a752e8e35dcd9cb5f8ab2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every threshold on Admin, Rhythm and thresholds has a small "i". Where its reason cites a principle by number, such as "(principle 5)", the hint says what that principle is. It also names the part of the method the threshold comes from and links to that exact section. Check-in frequency and the anchor day, which show no reason on the card, carry theirs in the hint.

- [#175](https://github.com/open-okr/open-okr/pull/175) [`80354db`](https://github.com/open-okr/open-okr/commit/80354dbe05088a837c1bcef61fff31ac9d067f80) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A rule named by its key explains itself where it is named. Resting on a verdict such as "KR-3" on a goal's coach strip, on "Read the rule" in the goals list, or on a nudge's rule on the review inbox and the nudge volume page shows the rule's name, what kind it is, what a check looks for or when a nudge fires and who hears it. A click still opens the rule's page, and a quality check's page now links to its exact section of the method.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`8c0fd5b`](https://github.com/open-okr/open-okr/commit/8c0fd5b19d111ce1facb70aa2674aa80b1366be8) Thanks [@agungksidik](https://github.com/agungksidik)! - Administrators see the running version at the foot of every screen, on the right, and a link to the newest GitHub release when the instance is behind it. The check asks GitHub at most once a day, never delays a page and sends nothing about the instance. It is off on a managed cloud, and an administrator turns it off in Admin, General, or the operator with `OPENOKR_UPDATE_CHECK=off`.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`df256ec`](https://github.com/open-okr/open-okr/commit/df256ec8665a698323d33d5af363e4131ce26905) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin, Branding takes a logo and a favicon. A chosen image is previewed in a light and a dark sidebar, or a browser tab, before it is saved. The logo replaces the initials in the sidebar for every member and the favicon is the tab icon on signed-in screens. New action `settings.setWorkspaceBrandingImage`; the colour save now keeps the images.

### Patch Changes

- [#180](https://github.com/open-okr/open-okr/pull/180) [`9eb86cf`](https://github.com/open-okr/open-okr/commit/9eb86cf96ae98294476575934481d151b5ff93f7) Thanks [@agungksidik](https://github.com/agungksidik)! - Every save, create, edit and delete now shows the thin bar across the top of the window while the server works on it, the same bar a sidebar link shows. A fast answer shows nothing; after ten seconds, or offline, a message says the server has not answered yet.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6f01dbb`](https://github.com/open-okr/open-okr/commit/6f01dbb3e9c7029505643777d3d6aadfef6d8cd4) Thanks [@agungksidik](https://github.com/agungksidik)! - A new read, `notifications.reasonCounts`, returns how many unsnoozed notifications a member has in all, unread and per reason. Activity shows the number on each filter pill, counted on the server rather than over the page it lists. It is in the REST, command line and agent surfaces with the other notification reads.

- [#176](https://github.com/open-okr/open-okr/pull/176) [`1248521`](https://github.com/open-okr/open-okr/commit/12485218e3f5a5d935b2e07147ba41fbf746aabe) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The cards on the Channels, Nudge volume, AI and Agents admin pages now have space between them instead of touching.

- [#171](https://github.com/open-okr/open-okr/pull/171) [`8f202fc`](https://github.com/open-okr/open-okr/commit/8f202fcdb168a9d05ac4b46812218c1f7e22350e) Thanks [@dependabot](https://github.com/apps/dependabot)! - The Anthropic provider moves to version 1 of Anthropic's SDK, which uses API version 2026-10-21 and sends the API key as a bearer token. That API version refuses a temperature on every model, so requests to Anthropic models no longer carry one, and the sampling a workspace sets for a tier does not apply to them. Nothing set a temperature on a request before this change, so no request behaves differently. A proxy in front of Anthropic that reads the `X-Api-Key` header now has to read `Authorization` instead.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`42d2e05`](https://github.com/open-okr/open-okr/commit/42d2e05eab7c37410078e7b85ee159971a6d79cb) Thanks [@agungksidik](https://github.com/agungksidik)! - Every screen ends with a footer band: a rule and a white band under the content, with the instance's name, a link to the software's source, and the ⌘K and ⌘J shortcuts. Administrators also see the running version and a newer release there.

- [#180](https://github.com/open-okr/open-okr/pull/180) [`7a58bd9`](https://github.com/open-okr/open-okr/commit/7a58bd9c11af0cf3cebb0f7f75a8d4f86a98a1ae) Thanks [@agungksidik](https://github.com/agungksidik)! - The topbar's Ask and its ⌘J hint sit in one bordered control, the same height as + New, and a press on the hint opens the copilot too. The hint is hidden on a phone, which has no ⌘ key.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`d729193`](https://github.com/open-okr/open-okr/commit/d72919351089ec78f3e753580ef061127048a49a) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin, Branding opens with a live preview of the workspace's own screen, sidebar and content, in light and dark side by side across the page, which shows a colour, logo or favicon before it is saved. Under it the colour, logo and favicon sit as three columns of one card, and under that one "Save changes" saves them together from a bar that stays in view. An empty colour field shows the product's indigo instead of black, and the file pickers are drop zones. `ColourInput` takes `fallback` and `onValueChange`.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`ca6ca04`](https://github.com/open-okr/open-okr/commit/ca6ca0482c060fcb87679c47a64efd80d05db9c6) Thanks [@agungksidik](https://github.com/agungksidik)! - Each browser tab now names its screen before the instance's name, such as "KPIs · OKRGoal" and "Branding · OKRGoal". The page of one objective, KPI, initiative, task, person, space, session or document shows that item's own name. A reader who may not open the item sees only its kind. Before this, every tab read the instance's name alone.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`72e3bbb`](https://github.com/open-okr/open-okr/commit/72e3bbbeac1ebc18adb6fe2f4d8c9eb21fb6aeec) Thanks [@agungksidik](https://github.com/agungksidik)! - Running the cadence lists sessions under their space and confidence under each objective, and dates read "9 Nov 2026". Review and learn lists key results under their objective. A phase gap that names several teams lists them one per line.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6afac77`](https://github.com/open-okr/open-okr/commit/6afac77811194c889f62ed024c68c97a1f48eada) Thanks [@agungksidik](https://github.com/agungksidik)! - Goals offers Collapse all and Expand all, and remembers the choice in the browser; key results stay open by default. Each draft objective on Draft OKRs folds. The Initiatives space filter is a picker.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`96b2089`](https://github.com/open-okr/open-okr/commit/96b2089a1795d2eab70a2c5787ccf7b716fe71be) Thanks [@agungksidik](https://github.com/agungksidik)! - Goals: dragging an objective works when it is dropped anywhere on another objective's card, not only on its title, and a line shows where a dragged objective or key result will land. A drag released outside the list no longer stops the next one from working.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`96b2089`](https://github.com/open-okr/open-okr/commit/96b2089a1795d2eab70a2c5787ccf7b716fe71be) Thanks [@agungksidik](https://github.com/agungksidik)! - Goals: every icon-only control says what it does in a tooltip on hover and on keyboard focus: check in, open, more actions, show or hide key results, the drag handle, add cycle, and the List, Diagram and Tree displays. An objective's drag handle lines up with its key results' handles, and its collapse arrow moves to the right of its actions. `Tooltip` is new in the kit.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`89443a4`](https://github.com/open-okr/open-okr/commit/89443a421d3888686e5f6a5412f97a2357856a1d) Thanks [@agungksidik](https://github.com/agungksidik)! - Goals: each objective is a card with its progress across it and its key results under a band naming the columns. Values read as text with a dotted underline until they are used, the due date reads "31 Dec 2026 in 59 days", a failing rule shows its words and a link to the rule, and stop and delete wait in each row's menu. The toolbar is scope tabs with counts, one Filter button whose panel has a row per question and leaves the filters in force as chips, the display as icons, and Export as a menu. On a phone titles wrap in full and every row shows its progress. `TextArea` passes a `ref` to its textarea.

- [#179](https://github.com/open-okr/open-okr/pull/179) [`be5eb32`](https://github.com/open-okr/open-okr/commit/be5eb320ca71dcb06f6ae700ab3f161cf9000108) Thanks [@agungksidik](https://github.com/agungksidik)! - Home loads again. The Work Map's figure hints and confidence chips sent a server-rendered child to the tooltip, which could not draw it, so the whole Work Map showed "We could not load your Work Map". The figure hints now open as hints you can tap or reach by keyboard.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6968b24`](https://github.com/open-okr/open-okr/commit/6968b242cd4e2b1aa70a99482c96b507285ca493) Thanks [@agungksidik](https://github.com/agungksidik)! - Alt and an arrow on a key result moves only the key result again; since the drag fix it also moved the objective it sits under. A KPI target on an unhealthy cell meets the 4.5 to 1 contrast floor.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`8c20438`](https://github.com/open-okr/open-okr/commit/8c204380b6c21e1984a2a3de321bca7e238b74fd) Thanks [@agungksidik](https://github.com/agungksidik)! - "Kind" reads "Type": an objective's committed or aspirational choice and a key result's metric, maintain, milestone or baseline are its type, in METHOD.md §2.8, §2.10 and §12 and on screen. The practice settings are "OKR types" and "Key result types". Stored values do not change.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`761b450`](https://github.com/open-okr/open-okr/commit/761b450b6f2fc1cb322f5a2f7ca5c30d4c5b9bd1) Thanks [@agungksidik](https://github.com/agungksidik)! - The KPI screens are redesigned. Grid, Trees and Recovery board share one card with the tally and the tabs.
  
  - **Grid.** Filter opens a panel. Each row shows its trend and its standing now. Months read as "Oct 2025", and each cell shows its target under the value. On a phone the grid shows a card per KPI. New KPI opens as a side panel with every field it had before, plus a category. New category opens as a dialog. The topbar's + New opens the panel from any screen.
  - **Trees.** Each tree is a tab, and rows show the type, the achievement and the health in columns. Add driver opens as a side panel and New tree as a dialog, with every field they had.
  - **Recovery board.** Each KPI is drawn against its corridor, with the watch and healthy lines named.
  
  Every dropdown's chevron now sits as far from the right edge as the text does from the left.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`6c14b18`](https://github.com/open-okr/open-okr/commit/6c14b18f347438c84dd536205f9eca5554d9cb98) Thanks [@agungksidik](https://github.com/agungksidik)! - KPIs: the Uncategorised category filter shows the KPIs with no category. It had the same value as All, so it filtered nothing and drew a duplicate-key error.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6b2969f`](https://github.com/open-okr/open-okr/commit/6b2969f0f1a9caab12aafdff03c5499b96e4bf84) Thanks [@agungksidik](https://github.com/agungksidik)! - Rich text fields start about four lines tall. To do's Overdue, Today and This week counts jump to their groups. The goal drawer's history reads "9 Nov 2026" rather than an ISO date. A new space is created from one row on a wide screen, with "Create space". The attachment picker's button matches the kit. The scorecard marks objectives added mid-cycle beside the cycle's name, and phase 7 sets its summary beside the bands when the column is wide enough.

- [#166](https://github.com/open-okr/open-okr/pull/166) [`28b8ee0`](https://github.com/open-okr/open-okr/commit/28b8ee02b6c0f6c63ae5a1927115dbc33f932a21) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - No screen, message, API description, command help or import report cites a specification section ("§2.9") any more, and no API description names a screen code ("Drives screen S-27"). Each sentence now says what it means in words. The Grafana dashboard "the §13.1 budgets" is now "Performance budgets". The practice settings screen no longer prints a section and source under each setting, and its "As §4" and "As §8.4" options read "As the method". The KPI trees page no longer lists unbuilt work under "Not here yet". The `section` field that `practice.read` and `rhythm.read` return is now the section number alone, "4.5" rather than "§4.5".

- [#178](https://github.com/open-okr/open-okr/pull/178) [`e73b7aa`](https://github.com/open-okr/open-okr/commit/e73b7aa0a1d54c84a2619f7337d18121bea3f685) Thanks [@agungksidik](https://github.com/agungksidik)! - The Work Map's On track colour comes from two new registry thresholds, `scoring.onTrackShareHealthy` (70) and `scoring.onTrackShareWatch` (40), defined in METHOD.md §3.5 and §11, where the numbers were written into the screen.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`1c05b1e`](https://github.com/open-okr/open-okr/commit/1c05b1e94b649b19296a1db96348ffbfc615e965) Thanks [@agungksidik](https://github.com/agungksidik)! - To do, Draft OKRs and the annual strategy form reflow on a phone instead of squeezing titles to a few characters. Small links and inline fields on To do, KPI trees, Draft OKRs and Goals are at least 24px tall on a phone.

- [#173](https://github.com/open-okr/open-okr/pull/173) [`f016dd5`](https://github.com/open-okr/open-okr/commit/f016dd5caf2ec0a842d2365fad2a72dc73918660) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin, Practice no longer offers a "Scoring" on or off switch. It never did anything: turning it off changed nothing, and nothing in the method said what off should mean. A workspace that had turned it off loses nothing, and the switch is dropped from its stored settings the next time any practice setting is saved. Key results are scored at the close as before.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`d8404db`](https://github.com/open-okr/open-okr/commit/d8404db93e826d983c8d580c69ad8eaa7ee8908c) Thanks [@agungksidik](https://github.com/agungksidik)! - On a wide screen the sidebar can be narrowed to its icon rail and back, from a button at its foot. The choice is remembered in the browser.

- [#179](https://github.com/open-okr/open-okr/pull/179) [`aa76366`](https://github.com/open-okr/open-okr/commit/aa7636686075b72e19bb9508a3bbd3af41bb37f7) Thanks [@agungksidik](https://github.com/agungksidik)! - The footer no longer carries "Built on OpenOKR, open source". The link to the source is in the avatar menu as "OpenOKR on GitHub", for every member.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`7c0e64f`](https://github.com/open-okr/open-okr/commit/7c0e64fd50fd4a56c4a688886fc8483ce3ea4663) Thanks [@agungksidik](https://github.com/agungksidik)! - A button that stands on its own, such as Reset to defaults, Remove, Revoke, Leave or Reassign, now has a border instead of looking like plain text. The borderless style stays only beside a stronger button (Cancel, Discard, Dismiss) and on icon buttons.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6f4b251`](https://github.com/open-okr/open-okr/commit/6f4b251347d65a750a215445dfd326b7c3f3d520) Thanks [@agungksidik](https://github.com/agungksidik)! - Labels that printed a stored value now print its name, in the reader's language and in sentence case: session kinds, KPI frequency, state, indicator and tier, space roles, the Cycle phase 6 and 7 chips, and the To do groups and counters. Running the cadence shows confidence the way the workspace chose. A trigger's rule page is titled with the rule's name, and its key sits under it. Filter rows say "All" instead of "Any".

- [#180](https://github.com/open-okr/open-okr/pull/180) [`4e07b8e`](https://github.com/open-okr/open-okr/commit/4e07b8e88f1c6defce278b10dfaade456e10c104) Thanks [@agungksidik](https://github.com/agungksidik)! - A Save, Add or other submit button in the Cycle, Spaces, KPI, initiative, task, document, board and scorecard forms shows a spinner and cannot be pressed twice while the server works on it.

- [#179](https://github.com/open-okr/open-okr/pull/179) [`2c81a96`](https://github.com/open-okr/open-okr/commit/2c81a964fc0f286ccf72747c97510f7fb7ed26ff) Thanks [@agungksidik](https://github.com/agungksidik)! - Saving a text field, such as a space's name or the instance name, no longer logs an error in the browser when the page shows the saved value.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`b14ad66`](https://github.com/open-okr/open-okr/commit/b14ad66fd3f6d5660b5f1557378c04d7cd6d9c69) Thanks [@agungksidik](https://github.com/agungksidik)! - The topbar's + New is a menu of what you may create (objective, initiative, task, KPI, session, and for administrators space and invite people), the same on every screen, with the current screen's item first. It used to make an objective from every screen. Choosing an item takes you to its form with the first field focused.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`49a2b7f`](https://github.com/open-okr/open-okr/commit/49a2b7f8bec4ad16d95b8b70225cc7ebf0a93e1f) Thanks [@agungksidik](https://github.com/agungksidik)! - The cycle switcher's button reads View. The scorecard sets Close a cycle out beside Points. A percentage reads "50% of 100%". Nested rows on the Work Map draw an elbow to their parent. Sessions and Running the cadence can be narrowed to one space. An initiative's title holds to about two thirds of the row and wraps, however long, and its detail page labels Status and Capacity in the reader's language.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`0385402`](https://github.com/open-okr/open-okr/commit/0385402be9e8efabd5f341714a257e4fa660507c) Thanks [@agungksidik](https://github.com/agungksidik)! - The Work Map shows a Company tab, a space picker and a cycle picker instead of a row of tabs and a row of cycle links. The workspace's own first space is no longer offered as if it were a team, and cycles are listed newest first with a quarter before the year it starts.

- [#180](https://github.com/open-okr/open-okr/pull/180) [`b17353a`](https://github.com/open-okr/open-okr/commit/b17353ae471c96517122c7a8de4f1dbe621aa151) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin > Branding has a Workspace name field, previewed beside the logo before it is saved. The workspace's name, the one the topbar, the sidebar and the Work Map show, could only be set during setup.
- Updated dependencies [[`6f01dbb`](https://github.com/open-okr/open-okr/commit/6f01dbb3e9c7029505643777d3d6aadfef6d8cd4), [`5e8e96b`](https://github.com/open-okr/open-okr/commit/5e8e96bc656aa8ebdde590f6a7a0f257463989d3), [`8f202fc`](https://github.com/open-okr/open-okr/commit/8f202fcdb168a9d05ac4b46812218c1f7e22350e), [`d729193`](https://github.com/open-okr/open-okr/commit/d72919351089ec78f3e753580ef061127048a49a), [`02e97c4`](https://github.com/open-okr/open-okr/commit/02e97c486934e38c5abd09108d9385aeed732f3e), [`96b2089`](https://github.com/open-okr/open-okr/commit/96b2089a1795d2eab70a2c5787ccf7b716fe71be), [`89443a4`](https://github.com/open-okr/open-okr/commit/89443a421d3888686e5f6a5412f97a2357856a1d), [`8c20438`](https://github.com/open-okr/open-okr/commit/8c204380b6c21e1984a2a3de321bca7e238b74fd), [`761b450`](https://github.com/open-okr/open-okr/commit/761b450b6f2fc1cb322f5a2f7ca5c30d4c5b9bd1), [`6b2969f`](https://github.com/open-okr/open-okr/commit/6b2969f0f1a9caab12aafdff03c5499b96e4bf84), [`28b8ee0`](https://github.com/open-okr/open-okr/commit/28b8ee02b6c0f6c63ae5a1927115dbc33f932a21), [`e73b7aa`](https://github.com/open-okr/open-okr/commit/e73b7aa0a1d54c84a2619f7337d18121bea3f685), [`0c03fdf`](https://github.com/open-okr/open-okr/commit/0c03fdfd59290e68f1f67349297858ce2ef08357), [`ff7b2d5`](https://github.com/open-okr/open-okr/commit/ff7b2d5cdd48a187caffb163ac0e7766b4670f27), [`3dbba8c`](https://github.com/open-okr/open-okr/commit/3dbba8cabe4736ebe041dec8eb365a4f5ee0bfc9), [`570a0a2`](https://github.com/open-okr/open-okr/commit/570a0a2f6023efa1b5a613e63b68dbb42b1834b1), [`c426fe2`](https://github.com/open-okr/open-okr/commit/c426fe2115bfdd5ce7eab2edd526fa1b89d0585f), [`f016dd5`](https://github.com/open-okr/open-okr/commit/f016dd5caf2ec0a842d2365fad2a72dc73918660), [`d8404db`](https://github.com/open-okr/open-okr/commit/d8404db93e826d983c8d580c69ad8eaa7ee8908c), [`6f4b251`](https://github.com/open-okr/open-okr/commit/6f4b251347d65a750a215445dfd326b7c3f3d520), [`91af1bf`](https://github.com/open-okr/open-okr/commit/91af1bfb6bcc8c82045a752e8e35dcd9cb5f8ab2), [`49a2b7f`](https://github.com/open-okr/open-okr/commit/49a2b7f8bec4ad16d95b8b70225cc7ebf0a93e1f), [`80354db`](https://github.com/open-okr/open-okr/commit/80354dbe05088a837c1bcef61fff31ac9d067f80), [`8c0fd5b`](https://github.com/open-okr/open-okr/commit/8c0fd5b19d111ce1facb70aa2674aa80b1366be8), [`df256ec`](https://github.com/open-okr/open-okr/commit/df256ec8665a698323d33d5af363e4131ce26905)]:
  - @openokr/core@0.5.0
  - @openokr/ui@0.5.0
  - @openokr/adapters@0.5.0
  - @openokr/method@0.5.0
  - @openokr/formats@0.5.0
  - @openokr/agents@0.5.0
  - @openokr/config@0.5.0

## 0.4.0

### Minor Changes

- [#161](https://github.com/open-okr/open-okr/pull/161) [`af6432b`](https://github.com/open-okr/open-okr/commit/af6432b60ff60d740859c9b23485d7ceb74dac0b) Thanks [@agungksidik](https://github.com/agungksidik)! - The review inbox can be cleared.
  
  Each acknowledgement row shows the check-in's status and the first line of what
  it says, and "Acknowledge all" acknowledges every listed one in one press. A
  check-in nobody acknowledged within 14 days lapses: it leaves Review and the
  acknowledgement ladder stops asking, and it is not recorded as acknowledged.
  The window is the new §11 threshold `cadence.acknowledgementWindowDays`, which
  a workspace can change in Admin, Rhythm.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`709abed`](https://github.com/open-okr/open-okr/commit/709abed1f467e73a39465243f88e5111c8433f0a) Thanks [@agungksidik](https://github.com/agungksidik)! - A member can connect their own AI agent by pasting one prompt.
  
  The Work Map shows a pill that copies a setup prompt for Claude Code, Hermes
  Agent and ChatGPT in developer mode. The prompt names this
  instance's agent endpoint and signs in with OAuth, so it carries no token and
  the member approves the connection in the browser. Closing the pill hides it
  until the next sign-in.
  
  The API tokens screen copies the same prompt, and the answer that mints an
  agent token copies a version with that token in it. ChatGPT accepts OAuth only,
  and the token version says so.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`99c5680`](https://github.com/open-okr/open-okr/commit/99c5680eb374659d932622dec2ff612e89fb7252) Thanks [@agungksidik](https://github.com/agungksidik)! - A new action, `blockers.raise`, lets a key result's owner (or their agent)
  raise a blocker at check-in time without a session. It takes the same type,
  owner and next action as a session blocker, is due by the goal's next
  check-in, and shows on the space's blocker board for the weekly session to
  discuss. It is in the default `core` agent toolset, and the weekly check-in
  prompt uses it for a key result that is actually blocked.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`4406071`](https://github.com/open-okr/open-okr/commit/4406071352efa5819efa01d993f4f337dea6d5ac) Thanks [@agungksidik](https://github.com/agungksidik)! - A champion watching their goal hears when the reviewer acknowledges its
  check-in: the acknowledgement reaches the goal's watchers in the inbox, as a
  published check-in already did. Pressing acknowledge again on the same
  check-in tells nobody.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`76abcf5`](https://github.com/open-okr/open-okr/commit/76abcf55b67cf00df66bad50a28522c7b8f1e23b) Thanks [@agungksidik](https://github.com/agungksidik)! - A member can check in on any day, not only when the goal is due.
  
  The check-in page lists the member's other goals under "Update any time". A
  goal that is not due offers "Post an update", which opens the usual composer.
  An update posted more than the cadence tolerance before the due date is an
  extra update: it moves health and progress, and the due date, its nudge and
  the blocker clock stay where they were. Before this, an early check-in used up
  the next period and that Monday's reminder never came.
  
  The check-in page and the Review inbox now list the same goals, so the Review
  can no longer say a check-in is owed while the check-in page says nothing is
  due. The rhythm share in the review diagnostic counts an extra update as
  answering nothing, the way the cadence does. `goals.due` accepts up to 366
  days ahead.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`fd00fd3`](https://github.com/open-okr/open-okr/commit/fd00fd3052a3074fa30b18f4520e5534113952d9) Thanks [@agungksidik](https://github.com/agungksidik)! - A blocker can be raised from the check-in page.
  
  Under the composer, "Something in the way?" takes the key result, the blocker
  type, an owner and the next action, the same fields as the weekly session's
  form. The blocker is due by the goal's next due date and shows on the space's
  blocker board for the next session. Until now only the session room could
  raise one.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`91034ec`](https://github.com/open-okr/open-okr/commit/91034ec53fea813ab7e7fe30e71e1aad0a4df40b) Thanks [@agungksidik](https://github.com/agungksidik)! - A new read action, `goals.checkDraft`, runs the METHOD.md §4 quality checks
  on an objective and its key results that have not been saved, and returns
  each check's status, the condition it matched, its coaching prompt and the
  strength score. It saves nothing and needs no AI provider. It is in the
  default `core` agent toolset, so an agent drafting with its own model can
  check a draft before `goals.create` publishes it, and the
  review-against-the-canon prompt checks each rewrite with it.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`aa2b282`](https://github.com/open-okr/open-okr/commit/aa2b28288dcc52236c1b01b8887b72a4a535bf23) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRs list opens on your own objectives and reads as a status.
  
  Scope defaults to Mine, or to All when you have no objective of your own in the
  cycle. The level, health, kind, champion, space and closed filters sit behind
  one Filter button, which opens on its own while any of them is set. The pickers
  under each row show their chevrons and calendar marks only while the row is
  hovered or being edited, so the list no longer looks like an open form. Health
  chips use the same words as everywhere else.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`214cbb3`](https://github.com/open-okr/open-okr/commit/214cbb381530b9d192970688b6555ba7d2a03b91) Thanks [@agungksidik](https://github.com/agungksidik)! - A key result that reads a KPI now measures progress from its own baseline to
  its own target.
  
  The KPI's latest reading is still the key result's current value. What changed
  is the percentage: it used to be the KPI's achievement against the KPI's own
  target, so "Raise deflection from 31% to 35%" at a reading of 31 showed 89%. It
  now shows 0%, the same as any other key result at its baseline. Changing a
  KPI's target no longer moves the key results that read it. Goal progress
  recomputes the next time the KPI is recorded or the goal changes.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`2afccd5`](https://github.com/open-okr/open-okr/commit/2afccd5d008c95a5f9fda4ad25614a2d2a67484d) Thanks [@agungksidik](https://github.com/agungksidik)! - Seventeen AI-assist tools leave the agent catalogue, among them
  `goals.draftObjective`, `kpis.suggest` and `sessions.draftMinutes`. The MCP
  server makes no outbound AI calls, so each of them answered null to every
  agent. They stay on REST, the command line and the browser. The full
  catalogue is now 377 tools.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`0467a32`](https://github.com/open-okr/open-okr/commit/0467a32baf6f63ab1814cf4b48d820863d99386e) Thanks [@agungksidik](https://github.com/agungksidik)! - Two new agent toolsets. `room` holds the live session's own moves (votes and
  their reveal, the mic, pulse, kudos, retro notes, anonymous process-health
  answers), split from `facilitation`. `integrations` holds AI providers, chat
  channels, single sign-on and spreadsheet imports, split from `admin`, which
  was over the 128-tool cap some clients apply. The default `core` toolset now
  also publishes and approves a drafted objective. An address that named
  `facilitation` or `admin` for one of the moved tools adds `room` or
  `integrations`.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`7db1b13`](https://github.com/open-okr/open-okr/commit/7db1b13070ad24c90b0e3aeb444af73af2933046) Thanks [@agungksidik](https://github.com/agungksidik)! - The agent endpoint offers a small catalogue by default. A connection sees the
  57 `core` tools a member uses every week unless its address names more with
  `?toolsets=` (`core`, `work`, `facilitation`, `admin` or `all`), and it is shown
  only the tools its token's scopes can call. Twenty actions that exist for the
  importer, the scheduler, the copilot's own bookkeeping or the tokens screen are
  no longer agent tools; they stay on `/api/v1`. An agent that relied on the full
  list should add `?toolsets=all` to the server address. A call to a tool outside
  the chosen toolsets is refused with the toolset that holds it.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`73845cc`](https://github.com/open-okr/open-okr/commit/73845ccf4f0d53312158d1aa30b3643205e935c2) Thanks [@agungksidik](https://github.com/agungksidik)! - A member sees their own check-in streak on the check-in page.
  
  It counts the periods in a row in which they posted a check-in on a goal they
  champion, by the same rule as the space's streak. It is paused, and names the
  goal, while one of their goals reads on track with a key result that has not
  moved past the divergence window, so re-entering the same number does not keep
  it alive. A new read action, `goals.myStreak`, serves it and is in the agent
  `core` toolset.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`35acd7e`](https://github.com/open-okr/open-okr/commit/35acd7e1959a9d758075c67828b42e13627cba6d) Thanks [@agungksidik](https://github.com/agungksidik)! - The sidebar is five areas instead of fifteen rows.
  
  Home, Updates, Goals, Work and the workspace's word for spaces, then Cycle for
  workspace administrators and space coordinators and managers, who also see the
  phase strip. Updates holds To do (the former Review) and Activity (the former
  Inbox) as tabs with one badge; Goals holds OKRs and KPIs; Work holds
  Initiatives and the Board. Search is in the topbar only, and the account pages
  and Admin are in the avatar menu. Every address is unchanged. Where the sidebar
  shows icons only, each row names itself on hover.

- [#132](https://github.com/open-okr/open-okr/pull/132) [`b7e71aa`](https://github.com/open-okr/open-okr/commit/b7e71aa1f72beba2cc2bbdf2b376eb691c3970d3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `sessions.draftNextCycle` and `sessions.proposeFromLearnings` are removed.
  
  Both were deprecated in 0.2.0, when the quarterly review stopped drafting the
  next cycle, and announced for removal in 0.3; 0.3 kept them one release
  longer. A kept or modified objective reaches the next cycle's Phase 4 on its
  own, and an idea reaches its issue list as a learning marked to carry
  forward. The drafts already written stay, read-only, so a past review's
  minutes still show them.

- [#157](https://github.com/open-okr/open-okr/pull/157) [`2182e30`](https://github.com/open-okr/open-okr/commit/2182e303e5bd2190734c43560f9c9e0c44c8c3a4) Thanks [@agungksidik](https://github.com/agungksidik)! - A reviewer owes one acknowledgement per goal, on its latest check-in.
  
  Review listed every unacknowledged check-in separately, so a goal with weekly
  check-ins added a row each week and a reviewer could face fifty rows a year
  overdue for two goals. It now lists one row per goal, for the latest check-in,
  and says how many earlier ones it covers. Acknowledging it closes those earlier
  ones too, because the latest says where the goal stands. A closed goal, or a
  goal in a closed cycle, owes no acknowledgement and the reviewer is no longer
  nudged about it.
  
  `goals.acknowledgeCheckIn` returns `settledEarlier`, the number of earlier
  check-ins it closed. METHOD.md §2.5 states the rule.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`37ba2a5`](https://github.com/open-okr/open-okr/commit/37ba2a56fc26177edccad4e8e1aba259534b9492) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace can put a peer step in the check-in ladder.
  
  The new practice setting "Peer step in the check-in ladder" is Off by default,
  so nothing changes until a workspace turns it on. On, a goal whose check-in is
  past its grace asks one teammate from its space to offer a hand, under the new
  rule `checkin.peer`, before the reviewer hears; the reviewer joins at the
  coordinator's day. A peer champions another goal in the same cycle, is up to
  date on their own check-ins, can read the goal, and is not its reviewer or the
  space's coordinator. The one asked least recently is chosen, and where nobody
  qualifies the step is skipped.

- [#131](https://github.com/open-okr/open-okr/pull/131) [`81676aa`](https://github.com/open-okr/open-okr/commit/81676aaf950d5b45db102005539015c04af9ec4a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Session prose is stored as documents only.
  
  The monthly review's shifts and decisions, the quarterly review's management
  answers and private stage notes, the weekly note for leadership and the
  revalidation's two notes were written twice in 0.3, as a document and as
  plain text. Migration 0144 drops the plain text. It first checks that every
  piece of prose has its document, and if any does not, as on an instance that
  came straight from 0.2, it refuses before dropping anything and names what is
  waiting: run `pnpm db:change`, then start again. Nothing a person sees
  changes.
  
  `sessions.setShifts`, `sessions.recordDecision`,
  `sessions.setManagementAnswer`, `sessions.setStageNote`,
  `sessions.setCoordinatorNote` and `workflow.setRevalidation` take editor JSON
  only and refuse a string, as the 0.3 notes announced. The read actions keep
  their plain text fields, computed from the document.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`9b5bcda`](https://github.com/open-okr/open-okr/commit/9b5bcda887c0400cc98d831c59d6fab929214ac9) Thanks [@agungksidik](https://github.com/agungksidik)! - Home is the reader's own week.
  
  Every member opens on "My week": the goals they champion as cards, most
  overdue first, with their key results, the due day and one action, Check in
  or Post an update, and their streak. A reviewer sees the check-ins waiting for
  them with a line of each and Acknowledge all. Administrators and space
  coordinators and managers also see each team's rhythm and the Work Map below
  it. The Work Map is the Map tab of Goals, at `/map`, for everybody.

### Patch Changes

- [#130](https://github.com/open-okr/open-okr/pull/130) [`e717b8f`](https://github.com/open-okr/open-okr/commit/e717b8fb88600e9fb2930590e18be2ecb736eddc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace archive from an earlier release imports cleanly into this one.
  
  A column the archive carries that this release no longer has is left out of
  each row, and the preview says which, where the row used to fail and be
  counted as skipped. Session prose an earlier release stored as plain text
  arrives as a document with the same paragraphs, so moving a 0.2 workspace
  into a later release loses none of it.
  
  `pnpm db:change` also counts a data change as done once the migration that
  removed the columns it read has run and found nothing left to convert.

- [#144](https://github.com/open-okr/open-okr/pull/144) [`d0b5daa`](https://github.com/open-okr/open-okr/commit/d0b5daa2adf54c081c8944912b2cea5c832b6085) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A new workspace keeps the clock of the browser that made it, and a person
  joining one keeps their own.
  
  Every workspace used to start on UTC whatever the browser said, so rhythm
  dates and quiet hours ran hours off for anybody elsewhere until somebody
  changed it, and the setup question "Which clock does it keep?" said the zone
  had been taken from the browser when it had not. The browser's zone now
  reaches the server in a first-party cookie, `openokr_tz`, and is used when a
  workspace is created, by sign-up, the setup wizard or single sign-on, and when
  a member joins by a link, a trusted domain or a provider. A zone the server
  does not list, a missing cookie or a page with no script all fall back as
  before: UTC for a workspace, the workspace's zone for a member. Nothing
  already created changes.
  
  `invitations.acceptLink` and `invitations.joinByTrustedDomain` take an
  optional `timezone`, refused when it is not a listed zone.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`6c5c2cc`](https://github.com/open-okr/open-okr/commit/6c5c2ccb9e57a82026f76b60b585a9d04c6dfc56) Thanks [@agungksidik](https://github.com/agungksidik)! - A champion with two or more goals due on the anchor day gets one message,
  "Your check-ins this week", instead of one reminder per goal. It opens the
  check-in walker, which holds every goal due and opens the first one with its
  values filled in; in chat its button starts the check-in and offers the goals
  that are due. One goal due keeps its own reminder. The new rule key is
  `checkin.week`.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`98acea8`](https://github.com/open-okr/open-okr/commit/98acea881512c4bbe68d021739982737e2e9078a) Thanks [@agungksidik](https://github.com/agungksidik)! - The cycle's phase chip names the phases that are done and the first one open,
  such as "Phase 4 done, phase 1 open", instead of "1 of 7 done", which read as a
  miscount when a phase passed out of order.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`f458b53`](https://github.com/open-okr/open-okr/commit/f458b536ce1d54519bf9285c672b14a305f50c10) Thanks [@agungksidik](https://github.com/agungksidik)! - The public demonstration instance calls itself OKRGoal in the browser tab and
  on the sign-in page, instead of "OpenOKR demo". `OPENOKR_INSTANCE_NAME` still
  overrides it, and a name saved in Admin still wins over both.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`d9830b2`](https://github.com/open-okr/open-okr/commit/d9830b2fd56e1707b1d44195a0583404e998a766) Thanks [@agungksidik](https://github.com/agungksidik)! - Due dates on the Work Map, the OKRs list, a space page, the check-in page and
  the goal page read as a person says them: "today", "tomorrow", the weekday
  within the coming week, and "9 Nov" further out, in the reader's language.
  They were ISO dates such as "2026-11-09".

- [#161](https://github.com/open-okr/open-okr/pull/161) [`8625cc1`](https://github.com/open-okr/open-okr/commit/8625cc17565e17db2efb1e57d3b1e18e16760918) Thanks [@agungksidik](https://github.com/agungksidik)! - The goal page and the drafting list no longer say "no parent, gate 3 is red"
  for a goal that has a parent.
  
  Both printed the sentence whenever the contribution statement was empty, while
  the side panel showed the parent the goal supports. They now ask the same
  question the publish gate asks: a parent, a contribution statement or a reason
  to stand alone.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`679adaa`](https://github.com/open-okr/open-okr/commit/679adaa8eeccacb931d5fe96d2cf0443cccbb884) Thanks [@agungksidik](https://github.com/agungksidik)! - The goal page keeps its one-time writes (move to a cycle, link or unlink a
  KPI, delete) in "Manage this goal" at the foot of the page, closed until
  opened, so the page reads as the weekly view first.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`d518228`](https://github.com/open-okr/open-okr/commit/d518228c20889c71e5c3adc89e1ada4b0d943bdf) Thanks [@agungksidik](https://github.com/agungksidik)! - A goal that has never been checked in reads "No check-in yet" instead of
  "Pending", which read as waiting for somebody's approval. The stored state is
  still `pending`.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`e3b31ca`](https://github.com/open-okr/open-okr/commit/e3b31ca014446750771547c0d5c60353244b5a23) Thanks [@agungksidik](https://github.com/agungksidik)! - The Northwind demo reads as a healthy team. Each imported check-in is
  acknowledged by its goal's reviewer the day after it was published, so the
  demo no longer opens on hundreds of overdue acknowledgements, and the Q4 board
  holds eight tasks behind its key results, some done and most moving. Reset the
  demo (`sh deploy/demo/reset.sh`) to see it.

- [#133](https://github.com/open-okr/open-okr/pull/133) [`a9d8948`](https://github.com/open-okr/open-okr/commit/a9d89484f370c2f545c5c9ff4d7ffa0e7e05e911) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Moving a workspace with its archive points every id inside stored JSON at
  the moved rows.
  
  A copilot proposal waiting in the review queue named the source workspace's
  goals and members, so applying it after a move found nothing; an activity's
  details and a check-in's history did the same. Each such id is now rewritten,
  and an id the archive does not carry is left alone.
  
  An agent's proposal was skipped without a word, because the run that made it
  does not move. It now stays behind on purpose, and the import preview says how
  many: the Coach and the Champion propose again on their next run.

- [#157](https://github.com/open-okr/open-okr/pull/157) [`29ccd09`](https://github.com/open-okr/open-okr/commit/29ccd0956400b4068edcab0670d6f05ba6b81f79) Thanks [@agungksidik](https://github.com/agungksidik)! - Each group in the inbox names what it is about.
  
  A group heading read only "Goal", so every objective's notifications looked
  the same. It now shows the goal's title, or the space, initiative, task, KPI,
  cycle or session name, and `notifications.list` returns it as `subjectTitle`.
  
  The chip on a notification sent to a goal's reviewer reads "As reviewer"
  instead of "To review", so it no longer reads as a task. What a reviewer owes
  is listed under Review.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`47e6785`](https://github.com/open-okr/open-okr/commit/47e6785a2a8945637e9996600f1fd8e583832452) Thanks [@agungksidik](https://github.com/agungksidik)! - An inbox reminder or invitation with no activity behind it says what it is
  instead of "Something happened here."

- [#161](https://github.com/open-okr/open-okr/pull/161) [`4015e32`](https://github.com/open-okr/open-okr/commit/4015e323b312b2bcdd73d82bd73d0783259f9e8d) Thanks [@agungksidik](https://github.com/agungksidik)! - A key result's value line reads the way the key result moves.
  
  Home, the OKRs list and a space page printed every key result as "{current} of
  {target}". A key result that reduces read backwards ("101 of 95 $") and a
  maintain key result printed the top of its band as its target ("99.95 of 100
  %"). A reduce now reads "101 now, target 95 $" and a maintain "99.95 now, hold
  99.9 to 100 %".

- [#148](https://github.com/open-okr/open-okr/pull/148) [`0aa746d`](https://github.com/open-okr/open-okr/commit/0aa746dd18c843dfaa500ab8e2e19bc3e010da1e) Thanks [@dependabot](https://github.com/apps/dependabot)! - Four buttons now carry the words they show in their names, so a speech user
  who says what they see reaches them (WCAG 2.5.3, label in name). axe 4.14
  checks this on every screen.
  
  - The copilot's **Ask** button keeps its ⌘J hint beside it rather than inside
    it, and announces the shortcut itself.
  - The account menu is named with the initials its avatar shows, for example
    "Account menu, AA".
  - On the diagram, **+ KR** is named "KR: add a key result to …" and
    **Move under…** is named "Move under another objective or key result: …".

- [#160](https://github.com/open-okr/open-okr/pull/160) [`fff412a`](https://github.com/open-okr/open-okr/commit/fff412a2103173b36f767e209627f479d029a320) Thanks [@agungksidik](https://github.com/agungksidik)! - Agent tool descriptions no longer name the interface screen a tool drives
  ("Drives screen S-28"). REST and the command line keep the full summary.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`add1f84`](https://github.com/open-okr/open-okr/commit/add1f84cae390fb8732e1efc9b64da29aff9efc6) Thanks [@agungksidik](https://github.com/agungksidik)! - Agent tool fields now say what they hold and where to get them: every input
  of the default `core` toolset is described (an id names the tool that lists
  it, a date gives its format, confidence its 0 to 1 scale), and the same
  descriptions reach other toolsets wherever the field name matches. About half
  of all 886 agent tool fields are described; the rest follow family by family.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`33bcc4e`](https://github.com/open-okr/open-okr/commit/33bcc4e5c581330b801852876d2678cdc9d114b9) Thanks [@agungksidik](https://github.com/agungksidik)! - The four agent prompts now name tools and inputs the server accepts. The
  weekly check-in finds due goals with `goals.due`, opens the draft with
  `goals.startCheckIn` before publishing it, asks for confidence from 0 to 1
  and the status values `on_track`, `caution` and `off_track`, and asks for a
  next action and any blocker when confidence is low. Blockers are read per
  space, because `blockers.board` needs a space.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`51574a1`](https://github.com/open-okr/open-okr/commit/51574a10989ad73d4d03d5bbf253675842092db3) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent can no longer send `legacy` (the import identity) or `aiGenerated`
  (the copilot's provenance label). The fields are gone from the tool schemas,
  and a call that sends either is refused before anything runs. The importer,
  the copilot, REST and the command line are unchanged.

- [#157](https://github.com/open-okr/open-okr/pull/157) [`7360842`](https://github.com/open-okr/open-okr/commit/7360842e146885d20e5e26fa9f98f2825efecbb9) Thanks [@agungksidik](https://github.com/agungksidik)! - The agent tool catalogue is smaller: an identifier field says `format: uuid`
  and no longer repeats the long regular expression beside it. The default
  toolset drops from about 47 KB to 33 KB. The server validates every call as
  before.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`de0dfb1`](https://github.com/open-okr/open-okr/commit/de0dfb1707c8e118cc94e4106731c9118819d452) Thanks [@agungksidik](https://github.com/agungksidik)! - A member who calls an administrator's read, such as the audit trail, the
  deleted items or the AI budgets, is told "<action> needs a higher access level
  than you hold." (403 on REST) instead of "No such workspace" (404), the same
  answer every write gives and what docs/design/api-contract.md describes.
  Somebody who is not an active member of the workspace is still told it does
  not exist.

- [#157](https://github.com/open-okr/open-okr/pull/157) [`9b304a6`](https://github.com/open-okr/open-okr/commit/9b304a60482b4a7c6924bb32f6f39e7661cffa9a) Thanks [@agungksidik](https://github.com/agungksidik)! - A click on a sidebar or tab-bar link shows that it landed.
  
  A thin bar runs across the top of the window while the next page loads. If
  the page has not opened after ten seconds, or the browser is offline, a
  message says so and offers to try again. Before, a slow or unreachable
  server left the old page on screen with no sign the click had registered.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`b6455d4`](https://github.com/open-okr/open-okr/commit/b6455d46ee6f9b72f7c9b1d70c0ace1781eb5e24) Thanks [@agungksidik](https://github.com/agungksidik)! - "Why you got nudged" says "Not sent yet." for a nudge that has not been
  delivered, instead of "Sent ." with no date, and the snooze note says what a
  snooze does without reading as blame.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`6111207`](https://github.com/open-okr/open-okr/commit/611120788bb00e3fa1916b61acc93e236d7eb76f) Thanks [@agungksidik](https://github.com/agungksidik)! - Copy that explained the system's internals now tells the reader what it means
  for them.
  
  Admin, Rhythm no longer shows ticket numbers and a changelog in its threshold
  notes, and the escalation note says the sponsor step applies only where the
  workspace adds it. The vote note, the role note on a goal and the Review header
  say what happens rather than how it is computed. A key result's confidence on
  the goal page carries a visible "Confidence" label, apart from its value.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`e95244a`](https://github.com/open-okr/open-okr/commit/e95244a9dd0ec9e312513abd73067c06dbce119d) Thanks [@agungksidik](https://github.com/agungksidik)! - `workspace.provision` refuses every person. A member's API or agent token
  could call it and create a workspace for any user, even on an instance with
  registration closed; sign-up and the setup wizard create workspaces without
  it. The two import table actions now check their own `full` level too, rather
  than relying on the settings read that happened to come first.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`cffc1a1`](https://github.com/open-okr/open-okr/commit/cffc1a1275914e0ac8565ca98688aff9993911d9) Thanks [@agungksidik](https://github.com/agungksidik)! - Eighteen actions that take something away are now in the destructive class:
  `people.erase`, `invitations.revokeLink`, `channels.disconnect`,
  `channels.unlinkIdentity`, `channels.removeTemplateMapping`, the five
  `ai.remove*` actions, `attachments.detach`, `tasks.removeChecklistItem`,
  `initiatives.unlinkKeyResult`, `goals.unlinkKpi`, `goals.deleteCheckIn`,
  `goals.removeDependency`, `goals.removeKeyResultDependency` and
  `sessions.removeRetroNote`. An API or agent token now needs the `destructive`
  scope to call them, and AI clients see `destructiveHint` and ask first. A
  token with only read and write that relied on one of them must be reissued
  with the destructive scope. The screens are unchanged.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`60050f8`](https://github.com/open-okr/open-okr/commit/60050f811f2fd4ecf3a1c462c6374c670fc734d0) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent may send plain text to a rich text field (a comment body, a
  check-in narrative, a goal description). The MCP dispatcher turns it into a
  document of paragraphs before the action runs, and the tool schema says so.
  REST and the command line still take editor JSON only, as 0.4 decided, and
  their schema now names the shape it wants.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`05c0ff4`](https://github.com/open-okr/open-okr/commit/05c0ff4d68ca5cc2d92fad07535c8a634495e8c7) Thanks [@agungksidik](https://github.com/agungksidik)! - A member who can read and edit a task but cannot delete it is told
  "tasks.delete needs a higher access level than you hold." rather than "No such
  task", the same answer goals.delete gives. Restoring a task answers the same
  way. Somebody who cannot see the task is still told it does not exist.

- [#145](https://github.com/open-okr/open-okr/pull/145) [`4ca1493`](https://github.com/open-okr/open-okr/commit/4ca149365c299bed77d4357b261138d766d5fa7f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Text can be underlined in every editor: from the toolbar's Underline
  button, with Ctrl+U (Cmd+U on a Mac), or by pasting underlined text.
  Importing HTML keeps `<u>` as underline too.
  
  0.3 taught every reader the mark first, so a document written with an
  underline here opens in an editor still running 0.3.1 during an upgrade.

- [#143](https://github.com/open-okr/open-okr/pull/143) [`a864953`](https://github.com/open-okr/open-okr/commit/a864953810936d37becfa766adf18ab4496059fb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `./openokr upgrade` names the image it is replacing and the backup it has just
  written, so the rollback it prints can be copied as it stands:
  
  ```
  openokr: current image: ghcr.io/open-okr/open-okr:0.3.1
  openokr: to roll back: ./openokr restore ./backups/20261015T030030Z/,
  openokr: then OPENOKR_IMAGE=ghcr.io/open-okr/open-okr:0.3.1 ./openokr up.
  ```
  
  It printed the raw JSON of `docker compose images` before. The install guide
  also names Docker's own message for a port that is already taken, and says how
  to start on others.

- [#150](https://github.com/open-okr/open-okr/pull/150) [`0c45023`](https://github.com/open-okr/open-okr/commit/0c45023e010fdeaac1564d8ffbe7418825aac5ef) Thanks [@agungksidik](https://github.com/agungksidik)! - A member holding the Viewer role can no longer post comments, react, or
  create and change KPIs and initiatives. Those writes named no subject, so they
  were measured on the workspace, where every member holds edit for their own
  profile and notifications, and the role was never read. They are now measured
  by what the member's role grants on the comment, KPI or initiative domain.
  Members holding the Member role keep everything they had, and a Viewer still
  manages their own profile, notifications and tokens.

- [#161](https://github.com/open-okr/open-okr/pull/161) [`704431e`](https://github.com/open-okr/open-okr/commit/704431ea93e7fc4ca4df0e68063700bdb6728641) Thanks [@agungksidik](https://github.com/agungksidik)! - Goal and key result titles on Home and the OKRs list wrap to two lines instead
  of being cut to a few letters when the side panel is open. The next-step column
  gives way to the panel until the screen is wide enough for both.
- Updated dependencies [[`af6432b`](https://github.com/open-okr/open-okr/commit/af6432b60ff60d740859c9b23485d7ceb74dac0b), [`709abed`](https://github.com/open-okr/open-okr/commit/709abed1f467e73a39465243f88e5111c8433f0a), [`e717b8f`](https://github.com/open-okr/open-okr/commit/e717b8fb88600e9fb2930590e18be2ecb736eddc), [`99c5680`](https://github.com/open-okr/open-okr/commit/99c5680eb374659d932622dec2ff612e89fb7252), [`d0b5daa`](https://github.com/open-okr/open-okr/commit/d0b5daa2adf54c081c8944912b2cea5c832b6085), [`4406071`](https://github.com/open-okr/open-okr/commit/4406071352efa5819efa01d993f4f337dea6d5ac), [`76abcf5`](https://github.com/open-okr/open-okr/commit/76abcf55b67cf00df66bad50a28522c7b8f1e23b), [`fd00fd3`](https://github.com/open-okr/open-okr/commit/fd00fd3052a3074fa30b18f4520e5534113952d9), [`6c5c2cc`](https://github.com/open-okr/open-okr/commit/6c5c2ccb9e57a82026f76b60b585a9d04c6dfc56), [`98acea8`](https://github.com/open-okr/open-okr/commit/98acea881512c4bbe68d021739982737e2e9078a), [`d9830b2`](https://github.com/open-okr/open-okr/commit/d9830b2fd56e1707b1d44195a0583404e998a766), [`8625cc1`](https://github.com/open-okr/open-okr/commit/8625cc17565e17db2efb1e57d3b1e18e16760918), [`679adaa`](https://github.com/open-okr/open-okr/commit/679adaa8eeccacb931d5fe96d2cf0443cccbb884), [`91034ec`](https://github.com/open-okr/open-okr/commit/91034ec53fea813ab7e7fe30e71e1aad0a4df40b), [`aa2b282`](https://github.com/open-okr/open-okr/commit/aa2b28288dcc52236c1b01b8887b72a4a535bf23), [`d518228`](https://github.com/open-okr/open-okr/commit/d518228c20889c71e5c3adc89e1ada4b0d943bdf), [`e3b31ca`](https://github.com/open-okr/open-okr/commit/e3b31ca014446750771547c0d5c60353244b5a23), [`a9d8948`](https://github.com/open-okr/open-okr/commit/a9d89484f370c2f545c5c9ff4d7ffa0e7e05e911), [`29ccd09`](https://github.com/open-okr/open-okr/commit/29ccd0956400b4068edcab0670d6f05ba6b81f79), [`47e6785`](https://github.com/open-okr/open-okr/commit/47e6785a2a8945637e9996600f1fd8e583832452), [`4015e32`](https://github.com/open-okr/open-okr/commit/4015e323b312b2bcdd73d82bd73d0783259f9e8d), [`214cbb3`](https://github.com/open-okr/open-okr/commit/214cbb381530b9d192970688b6555ba7d2a03b91), [`0aa746d`](https://github.com/open-okr/open-okr/commit/0aa746dd18c843dfaa500ab8e2e19bc3e010da1e), [`2afccd5`](https://github.com/open-okr/open-okr/commit/2afccd5d008c95a5f9fda4ad25614a2d2a67484d), [`fff412a`](https://github.com/open-okr/open-okr/commit/fff412a2103173b36f767e209627f479d029a320), [`add1f84`](https://github.com/open-okr/open-okr/commit/add1f84cae390fb8732e1efc9b64da29aff9efc6), [`33bcc4e`](https://github.com/open-okr/open-okr/commit/33bcc4e5c581330b801852876d2678cdc9d114b9), [`0467a32`](https://github.com/open-okr/open-okr/commit/0467a32baf6f63ab1814cf4b48d820863d99386e), [`51574a1`](https://github.com/open-okr/open-okr/commit/51574a10989ad73d4d03d5bbf253675842092db3), [`7db1b13`](https://github.com/open-okr/open-okr/commit/7db1b13070ad24c90b0e3aeb444af73af2933046), [`7360842`](https://github.com/open-okr/open-okr/commit/7360842e146885d20e5e26fa9f98f2825efecbb9), [`73845cc`](https://github.com/open-okr/open-okr/commit/73845ccf4f0d53312158d1aa30b3643205e935c2), [`de0dfb1`](https://github.com/open-okr/open-okr/commit/de0dfb1707c8e118cc94e4106731c9118819d452), [`9b304a6`](https://github.com/open-okr/open-okr/commit/9b304a60482b4a7c6924bb32f6f39e7661cffa9a), [`35acd7e`](https://github.com/open-okr/open-okr/commit/35acd7e1959a9d758075c67828b42e13627cba6d), [`b7e71aa`](https://github.com/open-okr/open-okr/commit/b7e71aa1f72beba2cc2bbdf2b376eb691c3970d3), [`b6455d4`](https://github.com/open-okr/open-okr/commit/b6455d46ee6f9b72f7c9b1d70c0ace1781eb5e24), [`2182e30`](https://github.com/open-okr/open-okr/commit/2182e303e5bd2190734c43560f9c9e0c44c8c3a4), [`37ba2a5`](https://github.com/open-okr/open-okr/commit/37ba2a56fc26177edccad4e8e1aba259534b9492), [`6111207`](https://github.com/open-okr/open-okr/commit/611120788bb00e3fa1916b61acc93e236d7eb76f), [`81676aa`](https://github.com/open-okr/open-okr/commit/81676aaf950d5b45db102005539015c04af9ec4a), [`e95244a`](https://github.com/open-okr/open-okr/commit/e95244a9dd0ec9e312513abd73067c06dbce119d), [`cffc1a1`](https://github.com/open-okr/open-okr/commit/cffc1a1275914e0ac8565ca98688aff9993911d9), [`60050f8`](https://github.com/open-okr/open-okr/commit/60050f811f2fd4ecf3a1c462c6374c670fc734d0), [`9b5bcda`](https://github.com/open-okr/open-okr/commit/9b5bcda887c0400cc98d831c59d6fab929214ac9), [`05c0ff4`](https://github.com/open-okr/open-okr/commit/05c0ff4d68ca5cc2d92fad07535c8a634495e8c7), [`4ca1493`](https://github.com/open-okr/open-okr/commit/4ca149365c299bed77d4357b261138d766d5fa7f), [`0c45023`](https://github.com/open-okr/open-okr/commit/0c45023e010fdeaac1564d8ffbe7418825aac5ef)]:
  - @openokr/core@0.4.0
  - @openokr/method@0.4.0
  - @openokr/ui@0.4.0
  - @openokr/agents@0.4.0
  - @openokr/adapters@0.4.0
  - @openokr/config@0.4.0
  - @openokr/formats@0.4.0

## 0.3.1

### Patch Changes

- [#128](https://github.com/open-okr/open-okr/pull/128) [`2becbe2`](https://github.com/open-okr/open-okr/commit/2becbe2c467564cd54249d61bdae5e194819cc29) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The first published 0.3 release.
  
  0.3.0 was tagged and never published: its release job ran every package's
  tests at once on one machine, and a timing test failed under that load. The
  release job now runs them one package at a time. Everything in [0.3.0's
  notes](https://github.com/open-okr/open-okr/blob/main/apps/web/CHANGELOG.md#030)
  ships in this release, and upgrading from 0.2 follows the "0.2 to 0.3"
  section of `docs/runbooks/upgrade.md`, data changes included.
- Updated dependencies []:
  - @openokr/adapters@0.3.1
  - @openokr/agents@0.3.1
  - @openokr/config@0.3.1
  - @openokr/core@0.3.1
  - @openokr/formats@0.3.1
  - @openokr/method@0.3.1
  - @openokr/ui@0.3.1

## 0.3.0

### Minor Changes

- Every field in the product guides what it takes.
  
  Each field is drawn from one kit: an email, a time zone, a date, a range,
  a number with its unit, a confidence on the workspace's own scale, a
  person, an objective or a key result picked from a list, a colour, a
  domain, an address. A field says what it holds, refuses what it cannot take
  before anything is sent, and is held to the same limit on the server. The
  prose of the monthly and quarterly reviews, the weekly note for leadership
  and the quarterly revalidation is written with the editor, with formatting
  and mentions.
  
  Four migrations (0140 to 0143) add a document column beside six plain text
  columns, and data changes 0027 to 0032 (`pnpm db:change`) fill them. This
  release writes both, so an instance can be upgraded while the previous
  release still runs. Run the data changes once after upgrading, as
  `docs/runbooks/upgrade.md` says: the next release drops the plain columns,
  and needs every row to have its document first.
  
  `sessions.draftNextCycle` and `sessions.proposeFromLearnings`, deprecated
  in 0.2.0 and announced for removal in 0.3, stay for one more release and
  are removed in 0.4, with the `next_cycle_drafts` table. A client still
  calling them has until then.

### Patch Changes

- [#123](https://github.com/open-okr/open-okr/pull/123) [`13d99be`](https://github.com/open-okr/open-okr/commit/13d99be2b275b8b46f320551e41b3515d252c6d1) Thanks [@agungksidik](https://github.com/agungksidik)! - The password reset and email confirmation mails have an HTML part in the
  product's layout, beside the plain text, and are written in the instance's
  language. One renderer builds both parts from the same content, so they
  cannot differ; it escapes every value and fetches nothing, so it works on an
  air-gapped instance. The other mails move to it next.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`ad8a192`](https://github.com/open-okr/open-okr/commit/ad8a1929697ff892f88d2b85568f152064e5a3cc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every admin, account and operator field is labelled and sized for what it holds.
  
  The operator's reasons and the site message grow with the text and count near
  their limit. Numbers (a token's expiry, a link's uses and expiry, a budget,
  a model's context window and costs, a tier's temperature and token limit,
  the ladder rungs, the rhythm thresholds, a plan's seats) are number fields
  in the reader's locale, with their unit beside them where they have one.
  Keys and passphrases are masked with a way to show what was typed. The nudge
  ladder's rungs are named ("Then the coordinator", in days) where their keys
  were shown, and each term label says which term and number it is.
  
  A link's expiry is now at most 365 days. API clients sending
  `invitations.createPersonalLink` or `invitations.createWorkspaceLink` with a
  longer expiry get a refusal.

- [#123](https://github.com/open-okr/open-okr/pull/123) [`1470238`](https://github.com/open-okr/open-okr/commit/14702382070cbf7c8d279758ff0432231171fe18) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent run started from Admin, Agents now sends its nudges with their
  links, as a scheduled run does. A run pressed there sent every nudge with no
  "Check in" or "Open" link and could not build the daily summary.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`ddbdb29`](https://github.com/open-okr/open-okr/commit/ddbdb294dc95416d9e1f9c15ef7dd1569e84cc45) Thanks [@agungksidik](https://github.com/agungksidik)! - The AI screen tests a provider key when it is stored, and on request.
  
  Every key stayed "unverified" for good, working or not, so an administrator
  could not tell a working key from a wrong one. Storing a key now sends one
  request of a few tokens, carrying no workspace content, to the provider's
  cheapest model: an answer marks the key verified, a 401 or 403 marks it
  invalid, and a provider that cannot be reached leaves it unverified and says
  so. "Test the connection" runs the same test again.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`3c14449`](https://github.com/open-okr/open-okr/commit/3c1444983aa59d92fa3ae3e5cafcb8d0d6aa3857) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Saving an empty value from the Work Map no longer records 0.
  
  The side panel's "Record a value" box read an empty box as 0, so pressing Save
  after clearing it wrote a real reading of 0 into the key result's history and
  moved its progress. The box is now required, and an empty value is refused
  with "Type a value before saving." instead of being recorded.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`89a8ef7`](https://github.com/open-okr/open-okr/commit/89a8ef7d66ed717b2fb72d9edde62f8423897e47) Thanks [@agungksidik](https://github.com/agungksidik)! - Archiving a cycle asks first, and an open cycle that still holds goals is
  closed before it can be archived.
  
  One click archived the current cycle with no question, and a second click
  archived the next one, leaving the workspace with no cycle and an empty work
  map; nothing on any screen brings an archived cycle back. The button now asks
  for confirmation, and the server refuses to archive a cycle that has goals
  and has not been closed on the scorecard, so its result is recorded first.
  A cycle with no goals still archives straight away.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`ad52c4d`](https://github.com/open-okr/open-okr/commit/ad52c4d98758caf45cea2e3540d850433c858f3f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Moving a workspace with its archive keeps its own AI models and every
  revision of an agreed annual frame.
  
  The import wrote a list held in a Postgres array column as JSON, which the
  column refused, and counted the row as skipped. A workspace's custom AI
  models and each frame revision, with its written reason, were left behind.
  The import now asks the database which of a table's columns are arrays and
  writes those as arrays, so a column added later is written too.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`7eaa3a9`](https://github.com/open-okr/open-okr/commit/7eaa3a95e1652c13c4008b4aebac79f190f870e2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Moving a workspace with its archive now points every mention and attachment
  at the new workspace's members and files.
  
  The import rewrote them in some rich text and not in the rest: a mention in
  a check-in narrative, the annual frame, a cycle's baseline health or its
  capacity cuts, or a KPI tree's description still named the member from the
  workspace it came from. Each of these is now rewritten, as is what an agreed
  annual frame held before a revision. A test reads the database and fails
  when a table the archive carries gains a rich text column the import does
  not rewrite.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`3bcd231`](https://github.com/open-okr/open-okr/commit/3bcd231b17b12084c30bf39d615e6dfaf5d460e8) Thanks [@agungksidik](https://github.com/agungksidik)! - "Ask to come in" says why when a request is refused.
  
  An operator whose request was refused, for example because they are already
  a member of that workspace, saw the page reload as if the request had gone,
  and nothing had. The refusal is now shown on the form.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`18bcbe9`](https://github.com/open-okr/open-okr/commit/18bcbe95fd03358e7c60a728813762d323b13263) Thanks [@agungksidik](https://github.com/agungksidik)! - A drafting assist that gets nothing back no longer blames the wording.
  
  When the AI provider refused or did not answer, "Draft from an ambition" said
  "Nothing was drafted from that. Try saying what changes.", which sent people
  rewriting a sentence that was never the problem. The notices now say the
  provider may not have answered, and the assists' notices are translated like
  the rest of the screen.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`6b1d4a8`](https://github.com/open-okr/open-okr/commit/6b1d4a8673551d518dff5c3f4908a8b2fcabed79) Thanks [@agungksidik](https://github.com/agungksidik)! - A goal's champion and reviewer are told about comments and changes on it
  without pressing Watch.
  
  Comment notifications went to subscribers only, and nobody subscribed the
  people who answer for the goal, so a question left on an objective reached
  nobody unless it mentioned them. They now count as watching from the start,
  the Watch control says so, and turning it off keeps them out. Turning a watch
  back on after turning it off also works again: it used to stay off.

- [#125](https://github.com/open-okr/open-okr/pull/125) [`1a89c72`](https://github.com/open-okr/open-okr/commit/1a89c72bedafc2793d70cd11b24e1853f213706b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The chat `status` command answers with all three things its help promises:
  the goal's health, how far it is, and when its next check-in is due.
  
  It read field names the goal does not have, so it answered with the health
  alone, written as a code ("health off_track"). It now says, for example,
  "health off track, 42% of the way, next check-in 2026-10-16".

- [#121](https://github.com/open-okr/open-okr/pull/121) [`4c56446`](https://github.com/open-okr/open-okr/commit/4c56446682dd38d2001f8472c275c1cbc39965ca) Thanks [@agungksidik](https://github.com/agungksidik)! - An operator's plan catalogue can be set with `OPENOKR_CLOUD_PLANS`.
  
  The plans offered on the operator console were read from a settings row that
  nothing wrote and no page described, so a cloud instance offered Free and
  nothing else. The variable now bootstraps the catalogue as JSON, a stored
  catalogue still wins, and the cloud install page says how.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`c4bd792`](https://github.com/open-okr/open-okr/commit/c4bd792505d9a9e4f641512ed328bc38b1a604ee) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - One-time codes are typed one character per cell, and send themselves.
  
  The six-digit code at sign-in and when turning on an authenticator, and the
  backup code, are now drawn as cells, one per character. Typing fills them in
  order, pasting fills them all whatever separates the characters, and the code
  is checked as soon as the last cell is filled, with no button to press. A code
  that is refused empties the cells and says why, ready for the next one. A
  phone's one-time-code autofill and a password manager still see one field.
  
  The terminal login page, opened without the link, now takes the code the
  terminal printed, typed into the same cells: it upper-cases what is typed and
  drops the characters the codes never use. It does not send itself, because the
  next page says which terminal is asking before anything is granted.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`ad1f083`](https://github.com/open-okr/open-okr/commit/ad1f083d07829f761422dafbae254ddce81c55e2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The brand colour can be picked, and each channel's form names its own fields.
  
  Branding has a colour picker beside the hex box, and a colour that reads as
  red, amber or green is refused as it is picked rather than after Save. Reset
  to defaults works whatever the box holds.
  
  Each channel's connect form now asks for what its provider calls things:
  Slack's Bot User OAuth Token, Signing Secret and Workspace ID; Teams'
  Application (client) ID, client secret and Directory (tenant) ID; WhatsApp's
  access token, app secret, verify token and phone number ID; Telegram's bot
  token, webhook secret and bot ID. Ids are shown as typed, Teams' App ID
  included, which was masked. WhatsApp's verify token has its own box: it was
  typed after the app secret in one box, split on a space. The hints are
  translated.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`710a20d`](https://github.com/open-okr/open-okr/commit/710a20d04f74d86cee9c988054621fd0e6144294) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A comment's body is checked against the rich text schema when it is written.
  
  Posting or editing a comment accepted any body at all, so an API client could
  store text that was not editor JSON, or a link to `javascript:`. Both writes
  now hold a comment to the same schema an imported comment already met, and
  refuse anything else without storing it. Comments written from the screen are
  unaffected.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`3e6780e`](https://github.com/open-okr/open-okr/commit/3e6780e6538e32ea9c37e439f75a369623eb249f) Thanks [@agungksidik](https://github.com/agungksidik)! - The session schedule form marks the company space, whose quarterly review
  grades every objective in the cycle, the workspace's own included. Nothing
  said so, so a review was booked in another space and the company's
  objectives looked as if they could not be scored. `spaces.list` returns
  `isCompany` for each space.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`26845fd`](https://github.com/open-okr/open-okr/commit/26845fd21b91520ad01b84cec49876dd6bc6364f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Confidence is shown the way your workspace chose.
  
  The practice setting "Confidence shown as" now does what it says. With the
  default, "x in 10", a confidence of 0.7 reads "7 in 10" wherever it is typed
  or shown; "0.0 to 1.0" shows 0.7, and "Percent" shows 70%. It is still stored
  as 0.7.
  
  Every place confidence is set uses one field: the check-in composer, the
  OKR drawer's check-in, a key result on its goal page, a confidence vote and
  the correction on the check-in history. The sliders, which never showed
  their value, are gone. The field names the confidence band beside the number
  (High, Medium or Low), from your workspace's own thresholds.
  
  Fixed: emptying the confidence on a check-in, a correction or a vote used to
  record a confidence of 0. Publishing or voting now asks for one, and a
  correction keeps the confidence it had.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`8286bd1`](https://github.com/open-okr/open-okr/commit/8286bd1afe19f4d39ef6f31bf891b5c5d722f1d7) Thanks [@agungksidik](https://github.com/agungksidik)! - Confirming a dependency you do not provide says whose call it is.
  
  Somebody outside the providing space who pressed Confirm was told "No such
  space, or you do not have access to it." about a space named on the same
  row. They are now told that only that space's people can confirm what they
  will deliver, and that they can ask them or name a risk owner.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`f016bdb`](https://github.com/open-okr/open-okr/commit/f016bdb9bb7a078b80f9d43c57354ea363bed5ea) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Dates say when they are.
  
  Due dates, cycle and planning-session dates, a new cycle's date, task and
  board due dates, a recovery's due date and a session's actions now say the
  date in words beside the field: "in 12 days", "today", "3 days ago", or
  "Sep 2027" for a date further away.
  
  A key result due outside its cycle is warned about in the OKR list and drawer,
  and is still saved: nothing in the method forbids it.
  
  For API clients: a task's due date and an initiative's start and end must be
  written as YYYY-MM-DD, as a key result's due date already had to be. Anything
  else is refused with a message.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`c4505e0`](https://github.com/open-okr/open-okr/commit/c4505e06aa128f848173cf6c431388426683934f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Date ranges say when they do not fit.
  
  An initiative's start and end, a member's leave, a space's holidays and the
  audit filter are now one range: the end's calendar opens from the start, and
  an end before the start says so under the end straight away.
  
  An initiative that ends before it starts is refused with a sentence instead of
  a database error, on creation and when either date changes. This applies to
  API clients too.
  
  Imports no longer fail on such an initiative. Both the FlowyTeam and the
  spreadsheet importer keep its start, leave out the end, and name each one in
  the report, with both dates.
  
  The audit filter's days now run midnight to midnight in the workspace's
  timezone, the zone the rows are shown in, instead of in UTC. The screen says
  which zone.
  
  A form that adds one row after another (a key result, a KPI reading, a task,
  an initiative) is empty again after each save. Before, a date, a number, a
  confidence or a unit typed into the last row stayed in the form and was sent
  with the next.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`2ed4b62`](https://github.com/open-okr/open-okr/commit/2ed4b6288a5b4dd67726fb5bcea545f92c70bbe8) Thanks [@agungksidik](https://github.com/agungksidik)! - A due goal reads as due to everyone who opens its check-ins.
  
  Anybody but the champion who opened a goal's check-in page while it was due
  was told "This goal is not due. Its next check-in is" with today's date. The
  page judged "due" from the reader's own list, which only holds goals they
  champion. It now reads the goal's own date, and says they can read the
  check-ins and the champion posts them.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`f11cbb6`](https://github.com/open-okr/open-okr/commit/f11cbb673e1e0405e2477ce81abd8d14a17d92b5) Thanks [@agungksidik](https://github.com/agungksidik)! - Each "Objective, checked as you type" field has its own label.
  
  Every objective on phase 4 used the same element id, so the label named only
  the first field and a screen reader announced the others with no name.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`596e640`](https://github.com/open-okr/open-okr/commit/596e6403a93cdc233dbab420f8b213d78490ee9e) Thanks [@agungksidik](https://github.com/agungksidik)! - An empty number field is refused instead of saved as zero.
  
  A key result's baseline and target, a recorded value and a goal's weight were
  read with `Number()`, which turns an empty field into 0, so a form that
  reached the server empty saved a zero nobody typed: a key result "0 to 0", a
  value of 0, or a weight of 0 that took the goal out of its parent's progress.
  Empty now reads as missing, and each form answers with its own sentence.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`553c840`](https://github.com/open-okr/open-okr/commit/553c840c2ab7fcae6bf08b11d9fe1ec7f0ede131) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - People, spaces, roles and admin settings are found by typing, and no id is pasted.
  
  A member's manager, a leave delegate, adding somebody to a space, a new
  space's manager, a member's role, the audit filter's "who", a guest's space
  and a reminder's channel template are now lists you can search.
  
  Three admin fields asked for an id or a model name to be pasted or typed. An
  agent's scope now finds its space, KPI tree or goal by name (goals by
  searching, since a workspace can hold thousands). A budget names whose it is,
  the whole workspace, a person or an agent, in one choice, and the budget
  list shows that name instead of part of an id. A tier's model is chosen from
  the catalogue on the same page, and the choice carries its provider.
  
  For API clients: `search.entities` takes an optional `kinds`, to search only
  some kinds of thing.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`ba02815`](https://github.com/open-okr/open-okr/commit/ba028150aff5b9ce8aa824cca2fbbdd9c0398615) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - KPI and session screens find people and things by typing.
  
  A KPI's owner, the KPI you file into a tree, a recovery's owner, space,
  objective and key result, and every person or key result chosen in a session
  (next actions, blockers, commitments, the monthly review, forward actions,
  recognition and process health), plus scheduling's space and facilitator, are
  now a list you can search, with each person's initials.
  
  A recovery's objective and the existing key result that answers a KPI are now
  chosen. Before, they started on whichever came first in the list.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`9f54104`](https://github.com/open-okr/open-okr/commit/9f541043a3794503bc3bf24beecaf0c7691006d6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The cycle's planning forms find people and things by typing.
  
  Choosing a sponsor or facilitator, a key result's owner or the KPI it reads
  from, a new objective's champion, reviewer or space, a dependency's risk
  owner, key result or providing space, the issue a priority answers, the
  strategy an annual objective serves, and the cycle to open is now a list you
  can search. So is the board's and the initiatives screen's space, owner and
  key result.
  
  A new objective's champion now starts as you, and its reviewer as nobody.
  Before, both started as whoever came first in the member list, so it was
  easy to name somebody by accident.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`21c5a00`](https://github.com/open-okr/open-okr/commit/21c5a004c4f32901beda610a771705d8bd218ff2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - People, spaces, cycles, key results and KPIs are found by typing.
  
  On the OKR list, drawer and diagram, the goal page and decompose, choosing a
  champion, an owner, a space, a cycle, a key result or a KPI is a list you
  can search, not a long drop-down. Type part of a name, or a member's title or
  a KPI's short id, and choose with the mouse or the keyboard. A member is shown
  with their initials and title, and an agent is marked as one. Somebody who has
  left the directory still shows as who they are.
  
  In a workspace of more than two hundred members, the list asks the server as
  you type rather than loading everyone.
  
  For API clients: `people.directory` takes an optional `search` (words found in
  a member's name or title), `kinds` and `limit`.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`e43d670`](https://github.com/open-okr/open-okr/commit/e43d6700f63c9cca65fa15f0b9fe0679eff8b228) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every field in the product is now drawn the same way, and the search page no longer breaks on a long phrase.
  
  The last screens move onto the field kit: spaces, people, search and the
  command palette, the board, check-ins, the copilot, documents, initiatives,
  the OAuth consent, the scorecard, tasks and the workspace switcher. A space's
  mission grows with the text. The search boxes are search fields, held to the
  length the search takes, and the search page cuts a longer phrase from its
  address to that length instead of failing to draw.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`c3f2d2b`](https://github.com/open-okr/open-okr/commit/c3f2d2b4b9a269046bb4421b2d296d4f78856beb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Sign-in, sign-up, password reset, setup and the welcome wizard check an email
  address with the server's own rule.
  
  An address like `priya@northwind`, which the browser accepts and the server
  refuses, is now caught when you leave the field, with a sentence saying what
  it needs, and the form does not send it. The forgot-password page used to say a
  reset link was on its way for such an address. A space a phone's autocomplete
  adds after the address is taken off.
  
  Every password field, on sign-in and reset too, now has a "Show what you typed"
  toggle. Password fields stop at 128 characters, where the server does, and a
  field near its limit says how much of it is used. These screens, the backup
  code page and the single sign-on form share one field style, with the error
  and the hint read out with the field.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`2edd845`](https://github.com/open-okr/open-okr/commit/2edd845d18662a0647efbb0e97696239764d09bb) Thanks [@agungksidik](https://github.com/agungksidik)! - A new objective can be filed under a space when it is drafted.
  
  The drafting form on phase 4 created every objective with no space, so a
  space's weekly session had no key results to vote on, its page listed no
  goals, and a quarterly review in it could grade nothing. The form now has a
  space picker, and "Open drafting" on a space's page starts it on that space.
  
  Filing a new objective under a space asks edit on that space, the same
  question moving one there already asks, and refuses a space that is not in
  the workspace.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`37a1fdc`](https://github.com/open-okr/open-okr/commit/37a1fdc1cbb3369deefc3985cc31e82ec40f5276) Thanks [@agungksidik](https://github.com/agungksidik)! - The account the setup wizard creates is verified, so an instance with mail
  configured before its first run no longer locks its operator out.
  
  With mail configured, a verified address is required to sign in, and the
  wizard's account was created unverified: finishing setup failed, and every
  later sign-in was refused with the same words as a wrong password. The first
  account is now created verified and signed in straight away. The data-change
  `0025_verify_first_account` verifies the earliest account on an existing
  instance (run `pnpm db:change`). A correct password on an unverified address
  now says to open the confirmation link instead of "Those details did not
  match".

- [#120](https://github.com/open-okr/open-okr/pull/120) [`fa1e580`](https://github.com/open-okr/open-okr/commit/fa1e5808188883be09d431245ce573fc7b8db6e6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A check-in's narrative can be formatted.
  
  The narrative box on the check-in screen and in the OKR drawer is now the
  same small editor comments use: bold, italic, strikethrough, code, bulleted
  and numbered lists, and links. The check-in history shows each narrative as
  it was written, lists and all, rather than as one line of text.
  
  Correcting a check-in from its history now opens the narrative itself, with
  its formatting. The old one-line box could only replace a narrative of several
  paragraphs with a single line. Leave it as it is, and the narrative is kept.
  
  Bulleted and numbered lists show their bullets and numbers again, in the
  editor and wherever rich text is read: comments, check-ins and a person's
  bio. Inline code has a background, and links are coloured.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`58dda46`](https://github.com/open-okr/open-okr/commit/58dda46ac532e1c57dc60f87676c8509f03e7b9a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The cycle's written fields can be formatted: the annual frame's mission,
  vision, strategy and what is not being done, phase 2's three baseline health
  columns, and phase 5's record of what was cut.
  
  Each is the same small editor as comments and check-ins, and opens on what
  was written, formatting included. Before, the frame and the baseline columns
  opened as plain text, and saving them turned any formatting written through
  the API back into plain paragraphs. Where the cycle is read rather than
  edited, the text is shown as it was written.
  
  Baseline health columns and what was cut take up to 4000 characters, as they
  did. The limit is now held by the server as well as the screen, so
  `workflow.setBaselineHealth` and `workflow.setCapacityNotes` refuse a longer
  document, saying how long it is. `workflow.read` also returns the stored
  documents, as `baselineHealthDocuments` and `capacityCutsDocument`, beside
  the plain text it already returned.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`f1ef43b`](https://github.com/open-okr/open-okr/commit/f1ef43b8d9d92fec98a794dcd482eb57e90805e3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A goal's retrospective, an initiative's description in the decompose panel,
  and what the number does not show in a quarterly review can be formatted.
  
  All three use the same small editor as comments and check-ins: bold, italic,
  strikethrough, code, bulleted and numbered lists, and links. The closed goal
  and the review stage show what was written with its formatting, where they
  showed one line of plain text.
  
  The decompose panel still takes up to 1000 characters for each description.
  Near the limit the field counts what is used, and past it says how much to
  take out, and Create waits until it fits. The limit applies to that panel
  only: an initiative created through the API or an import keeps its whole
  description.
  
  A retrospective of nothing but spaces is refused, as an empty one always was.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`f96ba67`](https://github.com/open-okr/open-okr/commit/f96ba6743d62ff947edaac82d6589c9c06cbce84) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Documents have a formatting toolbar.
  
  The document editor shows the same toolbar as comments, plus Heading 1,
  Heading 2, Quote and Insert a table, which the `/` menu already offered.
  A button is greyed out where what it makes could not be saved: there is no
  heading inside a list item, and a table cell holds text and lists only.
  
  A review's written-up minutes open in the document editor, so a draft can be
  given headings and lists before it is saved as a document.
  
  Fixed: a document with a heading, and a comment, check-in note or review
  note with a link or a mention, could not be saved. The editor handed those
  parts over in a shape the server could not read, so the save was refused.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`f30243a`](https://github.com/open-okr/open-okr/commit/f30243abf8e8ae89b845d15c7efdaf5745540c67) Thanks [@agungksidik](https://github.com/agungksidik)! - Gate 6's "Set the publication date" goes to the deadline field.
  
  It opened Admin, Rhythm, which has no publication deadline. It now jumps to
  the Cycles card on the cycle page, where the deadline is set.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`525fb6c`](https://github.com/open-okr/open-okr/commit/525fb6ce7295b3a6e107a50bae23f8debc220e79) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Admin > General says why a save was refused, instead of failing.
  
  A timezone the server does not know, or a trusted domain that is not a domain,
  sent the administrator to the error page, and any other refusal saved nothing
  and said nothing. The card now stays where it is and names the problem, for
  example "priya@northwind is not a domain", keeping what was typed so it can be
  corrected. A save that works now says "Saved."

- [#121](https://github.com/open-okr/open-okr/pull/121) [`003b152`](https://github.com/open-okr/open-okr/commit/003b152e47374fec02f036d5842acf41b42d9575) Thanks [@agungksidik](https://github.com/agungksidik)! - A guest with no space is told what they can see, not that something was lost.
  
  A guest invited to no space yet saw "No spaces yet ... an empty list means it
  was archived." on Spaces and "You do not have access to this workspace. Ask a
  workspace administrator to restore it." on Inbox. Both now say that their
  access is limited to what they were invited to.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`390ebea`](https://github.com/open-okr/open-okr/commit/390ebead58e57b299363b220b8c1b9457a9c0b0b) Thanks [@agungksidik](https://github.com/agungksidik)! - Inbox rows for a check-in to review, a mention or a comment say what they are.
  
  A check-in waiting for acknowledgement, and a comment on something followed,
  reach the inbox without an activity behind them, so every such row read
  "Something happened here." They now say what they are, from their reason.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`d7d812d`](https://github.com/open-okr/open-okr/commit/d7d812dfac7a928908ee5e1eda969fa80f0ca93f) Thanks [@agungksidik](https://github.com/agungksidik)! - The inbox says who commented and what. A comment's notification carried no
  activity, so it read "Something new here, which you follow." It now reads,
  for example, "Priya Raman · Commented on a goal: Blocked?". Every notification
  a write makes in its own words is linked to that write's activity.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`760b0a7`](https://github.com/open-okr/open-okr/commit/760b0a7d5cd65266688d9770afaf87394894bd0b) Thanks [@agungksidik](https://github.com/agungksidik)! - A KPI's healthy and watch thresholds follow the workspace unless the KPI sets
  its own, so moving them on Rhythm recolours existing KPIs.
  
  Each KPI used to copy the workspace's thresholds when it was created, so a
  change on /admin/rhythm reached only KPIs created afterwards. Migration 0139
  makes both columns optional, where empty means the workspace's current value,
  and changing either threshold recomputes every KPI that follows it. A KPI
  given its own line through `kpis.update` keeps it; sending null returns it to
  the workspace. Run `pnpm db:change` after upgrading: data change
  `0026_kpi_corridor_follows_workspace` clears every stored line that equals
  the workspace's current one or the canon's 90 and 70, and rereads the band
  of each KPI judged on the ratio.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`200c017`](https://github.com/open-okr/open-okr/commit/200c0170b061a43f6499b76a9f150676ff2746e5) Thanks [@agungksidik](https://github.com/agungksidik)! - A KPI's ID is shown on its page, and the grid links to that page.
  
  The kpi-records import names each KPI by its ID, and no screen showed one, so
  a spreadsheet filled in with KPI titles had every row skipped. The ID is now
  under the KPI's title on its own page, and each title in the KPI grid opens
  that page, which before could only be reached from a tree.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`149f16e`](https://github.com/open-okr/open-okr/commit/149f16ea69d791c1e6d4b6abcd84c14f13cc9dc7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - KPI numbers are easier to type and check.
  
  The KPI add form, a tree's new driver, how a KPI is judged, the KPI grid,
  the suggestion and a recovery's from and to all use number fields that show
  numbers grouped the way you read them and step with the arrow keys. In the
  grid the arrow keys still move between cells.
  
  Adding a KPI or a driver now asks for its unit, suggesting the units your
  KPIs already use and common ones. How a KPI is judged says straight away when
  its red value sits on the wrong side of green, with the same sentence a save
  would be refused with, and shows the KPI's unit beside each value. A range's
  band is labelled "Green from" and "Green to", where the second was only "to".

- [#121](https://github.com/open-okr/open-okr/pull/121) [`9229546`](https://github.com/open-okr/open-okr/commit/9229546ea329e52152c9bc18ddc3072ca22b026a) Thanks [@agungksidik](https://github.com/agungksidik)! - A mail relay without TLS can be used when somebody chooses to.
  
  The instance always required STARTTLS, so a local relay such as Mailpit,
  which the staging guide recommended, failed every send. A new instance
  setting, `mail.requireTls` (`OPENOKR_MAIL_REQUIRE_TLS`), turns that off. It
  stays on by default, and the staging guide says when not to turn it off.

- [#123](https://github.com/open-okr/open-okr/pull/123) [`e00d918`](https://github.com/open-okr/open-okr/commit/e00d9185b2fda42956f56911e019724816e430a9) Thanks [@agungksidik](https://github.com/agungksidik)! - Agents built on the current MCP SDK can connect and read the tool list.
  
  The handshake echoed a protocol version the endpoint then refused on the
  next request, so a client asking for 2025-11-25 failed right after
  connecting; it is now answered with 2025-06-18. One tool's input schema had
  no object type at the top, which made the whole tool list unreadable to the
  official client. `resources/list` answers with an empty list instead of
  "method not found".

- [#124](https://github.com/open-okr/open-okr/pull/124) [`cb18797`](https://github.com/open-okr/open-okr/commit/cb18797ad48ff0715a051e57821f51e38ea186a3) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent can open the four prompts the MCP endpoint lists (weekly check-in,
  review against the quality checks, prepare my review, what do I owe). The
  endpoint listed them but answered "method not found" when a client asked for
  one; each now answers with its starting question and the tools that answer it.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`9c4eb58`](https://github.com/open-okr/open-okr/commit/9c4eb58f1fc97715778b56945c16faeb355a4075) Thanks [@agungksidik](https://github.com/agungksidik)! - The work map stops counting toward the publication deadline once the set is
  published.
  
  After publishing, the strip said "Published. The set is live." and, in red,
  "Publication deadline passed 8 days ago". The countdown now shows only while
  the set is unpublished.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`dd0db12`](https://github.com/open-okr/open-okr/commit/dd0db12b8c7f3b6ddca31997d5c5713c231d33cf) Thanks [@agungksidik](https://github.com/agungksidik)! - Nudge volume counts what quiet hours held back.
  
  A reminder due inside a member's quiet hours waits for the window to end,
  which is right, but Nudge volume's "Why it stayed quiet" never listed quiet
  hours, so an administrator could not see that anything had waited. It now
  counts them under "Quiet hours".

- [#120](https://github.com/open-okr/open-okr/pull/120) [`ba0488e`](https://github.com/open-okr/open-okr/commit/ba0488e4787f05b21570d30f9e30d39bdfa962da) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Numbers on the OKR screens are easier to type and read.
  
  Values, targets, baselines and weights in the OKR list, drawer and diagram,
  on a goal's page and in drafting show numbers grouped the way you read them
  (1,234.5), step with the arrow keys, and show the measure's unit beside them.
  A value field also says where the measure starts and where it is going, for
  example "from 40 to 75 %". Emptying a field records nothing rather than 0.
  
  The unit field suggests the units the cycle already uses, then common ones
  (%, people, US$, days, hours, points), and still takes any unit you type.
  
  Breaking for API clients: a weight must be from 0 to 100. A goal or key
  result sent with a weight outside that range is now refused with a message,
  where it used to be stored as 0 or 100 without saying so. Both importers
  still bring a weight outside the range in as 0 or 100, as before.

- [#119](https://github.com/open-okr/open-okr/pull/119) [`86a5bdc`](https://github.com/open-okr/open-okr/commit/86a5bdc7878ee32fcbbc186083182bb9e08c4b47) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Fixes from a review of the 0.2.0 practice work. What changes for a workspace:
  
  - **The rhythm diagnostic counts the week a late check-in was late for.** A
    team that checks in three days after every Monday no longer reads as on
    time for the following week, so §8.6 can name a rhythm problem it used to
    hide. A check-in early for its own due date still counts.
  - **Easing a target is judged by direction.** Lowering an increase target or
    raising a reduce target asks for the reason, wherever the baseline sits; a
    maintain key result eases when its band widens. A target changed in the
    same edit as its baseline is judged against the baseline it had.
  - **Four company objectives no longer warn.** OBJ-5 holds the company to its
    own cap of five, and counts each team's objectives within the team.
  - **A company space's quarterly review can close its scoring stage.** The
    screen lists every objective the stage asks about.
  - **Nothing the weekly ceiling holds back is lost.** Held messages join the
    inbox with the morning summary, or at once for a member who turned the
    summary off, and one run can no longer send a member past the ceiling.
  - **A recovery's own key result shows recovery.** It reads from the KPI's
    reading at launch to its healthy boundary, so it starts at 0%.
  - **Carrying forward keeps a maintain key result's band.**
  - **A leave delegate can acknowledge** a check-in owed by the reviewer they
    stand in for, and past leave no longer blocks adding more.
  - **Holidays and a slower check-in frequency move a goal's open blockers**
    with its next check-in.
  - **A confidence fall in a session's first round is seen**, measured from what
    the key result held before the session.
  - **Smaller fixes:** reset to profile restores the profile's value; moving an
    objective into a running cycle is judged as adding it there; withdrawing an
    agreed annual frame needs a reason; a required reviewer defaults to the
    writer's manager where they have one; a stopped draft cannot be published; a KPI owned by an imported person is
    accepted; the feed says the right counts; the timeline matches METHOD §2.4.
  - **On screen:** typing a "why now" reason no longer jumps the caret to the
    title; the diagram shows conflicts and errors; `+ New` opens the form on the
    OKRs screen too; a first baseline of 0 is recorded from the drawer.
  - **The demo:** no check-in dated after today, the year builds in every
    calendar year, personas are offered only once they have joined, and
    `demo:prepare` refuses any workspace that does not hold the demo's own
    objectives.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`17f2471`](https://github.com/open-okr/open-okr/commit/17f2471a184b37c676cb71e21bf2578ab9b7580a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Saving your profile no longer deletes your quiet hours.
  
  The quiet-hours boxes on your profile were always empty, even when a window
  was set, and two empty boxes mean "off". So saving anything on the profile,
  such as a new timezone, turned quiet hours off, and nudges could reach you at
  night. The boxes now show the saved window. On both the profile and Where to
  reach you, filling in one time without the other is refused with a message,
  instead of being read as "off".

- [#120](https://github.com/open-okr/open-okr/pull/120) [`4cf905e`](https://github.com/open-okr/open-okr/commit/4cf905e430ce611d630c1d2601aa6228a8339291) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A refused save says why.
  
  Four forms failed quietly. An operator's lifecycle change and a site message
  left the form as it was when refused, and an administrator's edit of somebody
  else's name, title or manager threw its answer away, so a refused save and a
  saved one looked the same. Each now says why under its button, keeps what was
  typed so it can be corrected, and says so when it worked.
  
  An operator's plan change no longer goes to the error page when a value is
  refused, and a refused support request now says the refusal in a sentence
  instead of as raw validation output.
  
  For API clients: a member's name of only spaces is refused with "A member
  needs a name."

- [#120](https://github.com/open-okr/open-okr/pull/120) [`04bddd1`](https://github.com/open-okr/open-okr/commit/04bddd137037b8427c32c6af5248c6114f7eda9c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A weekly session's note for leadership is written with the editor.
  
  The coordinator's note can carry bold, lists and links. The digest, its
  narration and a post to the space's channel still carry it as one line
  after "For leadership:". Migration 0142 adds a document column beside it,
  and data change 0031 (`pnpm db:change`) turns every note written before
  into a document with the same paragraphs; until it runs, each reads exactly
  as before.
  
  For this release the note is written twice, the document and its plain
  text, so the release before still reads it during an upgrade.
  `sessions.setCoordinatorNote` takes editor JSON, and still takes plain
  text, which is wrapped as a document; `sessions.digest` returns
  `noteDocument` beside the plain `note`. The plain column, and the plain
  text input, go a release later. `RichTextField` takes `hideLabel`, for a
  field a heading beside it already names.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`0020453`](https://github.com/open-okr/open-okr/commit/0020453719e5ac8bf330e4d185f9f7e46322be81) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A monthly review's shifts note and its decisions are written with the editor.
  
  The resource or priority shifts and each decision can carry bold, lists and
  links, and a decision shows as written on the review, the goal page and the
  cycle page. Migration 0140 adds a document column beside each, and data
  changes 0027 and 0028 (`pnpm db:change`) turn every note and decision
  written before into a document with the same paragraphs; until they run,
  each reads exactly as before.
  
  For this release both are written, the document and its plain text, so the
  release before still reads them during an upgrade. `sessions.setShifts` and
  `sessions.recordDecision` take editor JSON, and still take plain text, which
  is wrapped as a document; the read actions return `shiftsDocument` and each
  decision's `textDocument` beside the plain text. The plain columns, and the
  plain text input, go a release later.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`376b799`](https://github.com/open-okr/open-okr/commit/376b799a9ff7223868645d8050cc9fc233b60d7c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A quarterly review's management retro answers and the facilitator's private
  stage notes are written with the editor.
  
  Each answer and each note can carry bold, lists and links, and an answer
  shows as written on the review. The minutes still give each answer on one
  line. Migration 0141 adds a document column beside each answer, and data
  changes 0029 and 0030 (`pnpm db:change`) turn every answer and stage note
  written before into a document with the same paragraphs; until they run,
  each reads exactly as before.
  
  For this release an answer is written twice, the document and its plain
  text, so the release before still reads it during an upgrade. A stage note
  lives in a map with no second column, so the release before shows a note
  written in this one as empty; the facilitator alone reads it.
  `sessions.setManagementAnswer` and `sessions.setStageNote` take editor JSON,
  and still take plain text, which is wrapped as a document;
  `sessions.managementRetro` returns each answer's `bodyDocument` beside the
  plain text, and `sessions.read` returns each stage note as a document. The
  plain column, and the plain text input, go a release later.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`832595b`](https://github.com/open-okr/open-okr/commit/832595bf39d5f4996567a3bb7d1813a4fec34a32) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A quarter's revalidation notes, what changed and the focus areas, are
  written with the editor.
  
  Both notes can carry bold, lists and links. A member who cannot edit the
  cycle sees them as written rather than as a form they cannot submit.
  Migration 0143 adds a document column beside each, and data change 0032
  (`pnpm db:change`) turns every note written before into a document with
  the same paragraphs; until it runs, each reads exactly as before.
  
  For this release each note is written twice, the document and its plain
  text, so the release before still reads it during an upgrade.
  `workflow.setRevalidation` takes editor JSON, and still takes plain text,
  which is wrapped as a document; `workflow.read` returns
  `revalidationDocuments` beside the plain `revalidation`. The plain columns,
  and the plain text input, go a release later.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`d8d4f9d`](https://github.com/open-okr/open-okr/commit/d8d4f9d89fa81137f7a0c4c9706ffd09eb339b61) Thanks [@agungksidik](https://github.com/agungksidik)! - Account security lists the passkeys an account holds, each with the date it
  was added and a way to remove it. Adding a passkey used to leave nothing on
  the page to show it had worked, and a lost device's passkey could not be
  taken away.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`91dfef3`](https://github.com/open-okr/open-okr/commit/91dfef374fe56afcd684f31f4ee526e97cf5b1e8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every session and KPI field is labelled, limited, and sized for what it holds.
  
  The session stages' notes and answers (the coordinator's note, the monthly
  review's shifts and decision, a management answer, a private stage note, a
  retro note) grow with the text and count near their limit, where several
  were boxes of a fixed size or one line. Every title, reason and note on the
  session and KPI screens stops at the length the server accepts, rather than
  being refused after the press. The room pulse asks for one word and says so
  as you type a second. The fixed lists on these screens keep the browser's
  own dropdown, and the score slider stays the browser's own, with the same
  labelling as every other field.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`48dee0a`](https://github.com/open-okr/open-okr/commit/48dee0a3e4aeea11d0c16afd5ff3b35d75314d78) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Comments, and your bio, can be formatted.
  
  The comment box is now a small editor with a toolbar: bold, italic,
  strikethrough, code, bulleted and numbered lists, and links. Type `@` to
  mention somebody, who is told. Editing a comment keeps the formatting it had;
  the old box turned every edit back into plain text. Comments are shown as
  they were written, with their formatting, lists and links.
  
  Rich text can now hold underlined text, and every screen, email and export
  shows it. Nothing can add it yet: that arrives in the next release, once every
  running copy of the app can read it.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`f43618d`](https://github.com/open-okr/open-okr/commit/f43618de2c5a5e5d86dd312c9be48b4a4e0e5e46) Thanks [@agungksidik](https://github.com/agungksidik)! - A space name that is already taken is refused with a sentence.
  
  Creating or renaming a space to a name another space holds sent the screen to
  "We could not load the spaces" with a reference number. It now says the name
  exists and asks for another, the same way roles already do.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`4e214f3`](https://github.com/open-okr/open-okr/commit/4e214f35761330cb722a995c3a9af70db2f95c33) Thanks [@agungksidik](https://github.com/agungksidik)! - An operator can be let into a workspace again after an earlier support
  session ended. The guest the first session left was taken for a membership,
  so every later request answered "You are already a member of this
  workspace". It is now woken by the next grant, at that grant's level.

- [#122](https://github.com/open-okr/open-okr/pull/122) [`f96cfd4`](https://github.com/open-okr/open-okr/commit/f96cfd40c5561aead7f2d256b0321f09005e164f) Thanks [@agungksidik](https://github.com/agungksidik)! - A support session sees the workspace as a member does, never past the level
  the customer granted.
  
  A read-only support session saw no goals and no spaces: its binding was on
  the workspace alone, and every goal and space has access of its own. The
  operator now gets the built-in Viewer role (Member for an edit grant), and
  access treats them like a member up to the granted level, so a read-only
  session reads everything a member reads and still changes nothing.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`000d621`](https://github.com/open-okr/open-okr/commit/000d621124e294ece6d98c3259c64b5d00545acc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Reasons get room to be written, and every goal and cycle field is labelled and limited.
  
  A goal's close reason, the gate override reason, a strategy's meaning, a
  frame revision's reason and the revalidation notes are now boxes that grow
  with the text, with a count as you near the limit, where several were one
  line that scrolled sideways out of sight. Every title and reason on the goal
  and cycle screens now stops at the length the server accepts, rather than
  being refused after Save.
  
  The annual frame's strategies are labelled, where only a placeholder named
  them. The fixed lists on these screens (status, outcome, decision, level,
  kind, impact, direction) keep the browser's own dropdown, and take the same
  look and labelling as every other field. The cycle's publication deadline
  is the date field every other date uses.

- [#118](https://github.com/open-okr/open-okr/pull/118) [`07da458`](https://github.com/open-okr/open-okr/commit/07da458fd132b25ce590918713b1c473c02c824a) Thanks [@agungksidik](https://github.com/agungksidik)! - The people directory lists the OKR Coach and the OKR Champion.
  
  Both are members of every workspace and the org chart on the same screen
  already named them, but the Directory tab filtered them out. They are now
  listed with an Agent badge, and their profile carries the same badge.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`dd08538`](https://github.com/open-okr/open-okr/commit/dd08538ffd39a6313b88bb2a646f9128a520aca1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Times say whose clock they are on.
  
  A site message's window is now read on the operator's own clock. Before, the
  two times were read in the server's zone, so a message set for 09:00 in Kuala
  Lumpur on a server running in UTC went up at 17:00 there. The form names the
  zone beside each time.
  
  Scheduling a session names the workspace zone beside its date and time, and
  booking a cycle beside its hour. The daily summary's time has a full label and
  names your own zone.
  
  Quiet hours, on the profile and on Where to reach you, open on the saved
  window, which may run overnight (22:00 to 07:00). Setting one time without
  the other is held back with a message under the empty one, instead of being
  sent and refused.
  
  A save on a form now leaves it showing what was just saved. Before, the quiet
  hours just saved could be shown as the ones they replaced.
  
  For API clients: quiet hours, the daily summary time and a cycle booking's
  time follow one rule. A time is HH:MM from 00:00 to 23:59. "9:30" is accepted
  and stored as "09:30", and a time such as "99:99", which quiet hours used to
  accept, is refused with a message.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`67c66d6`](https://github.com/open-okr/open-okr/commit/67c66d6ff63f6c8f57304988f080ad95a99aae5a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A timezone is chosen from a list rather than typed.
  
  The welcome wizard, Admin > General and your profile now offer every timezone
  the server knows, each shown with its city, its offset today and its name, and
  grouped by region. Type a city, an offset such as `+8` or `GMT+8`, or the zone's
  everyday name ("Malaysia Time") to find one, and use this device's zone in one
  press. A timezone saved before that is not on the list still shows, marked, and
  nothing is changed until you pick another.
  
  The server now accepts only a name on that list. It used to accept anything the
  runtime could resolve, such as `EST`, `+08:00` or a name in the wrong case, and
  stored it exactly as typed.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`da23cfd`](https://github.com/open-okr/open-okr/commit/da23cfd3f6f65ba2dbc2f0c0690684b12d7e9701) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Lists of domains, hosts, scopes and terms are entered one entry at a time.
  
  Trusted email domains, a link's allowed domains, SSO's scopes and email
  domains, the hosts an AI request may reach, and a workspace's own word-list
  terms now turn each entry into a chip as you type or paste. A wrong entry is
  marked where it stands and says why, and the form will not save while one is
  there. Each word list's box is now named with its list.
  
  A link's allowed domains and an SSO connection's email domains must now be
  domains, like example.com, as trusted domains already had to be. Before, any
  word was stored and matched nobody's address. API clients sending
  `invitations.createWorkspaceLink` with an entry such as "@example.com" now
  get a refusal that says so.

- [#121](https://github.com/open-okr/open-okr/pull/121) [`6a466c0`](https://github.com/open-okr/open-okr/commit/6a466c09c7216161e30b5c96117bf3dbc7bbaf9f) Thanks [@agungksidik](https://github.com/agungksidik)! - A goal that does not exist, or is not yours to see, reads as not found.
  
  Opening one showed "We could not load the goals. This is our fault, not
  something you did." with a reference number. It now shows the not-found page,
  the same answer for a goal that is hidden as for one that does not exist.

- [#120](https://github.com/open-okr/open-okr/pull/120) [`32249ab`](https://github.com/open-okr/open-okr/commit/32249ab9c1dedc24cce58dabc8071a5e9100e9d0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Addresses and ids are checked as they are typed, and the server checks them too.
  
  Single sign-on's discovery, authorization, token and user info addresses
  must now be whole https addresses, or plain http on localhost only, and the
  screen marks one that is not before Save. Nothing checked them before, so a typo was stored and found at
  somebody's sign-in. A refusal now shows on the field it is about, including
  the three addresses that had nowhere to show one. The provider ID lowers
  capitals as you type and marks anything that is not a lowercase letter, a
  number or a hyphen.
  
  An AI provider's base URL must be a whole http or https address, and a
  custom model's id one word of at most 200 characters. A refusal on the AI
  screen is now a sentence rather than a block of JSON.
  
  A space's Slack and Teams channel ids are drawn monospace, without
  spellcheck, and marked when they hold a space, the rule the server already
  applied.
  
  The audit filter's action and target type are chosen from the names this
  workspace's trail holds, rather than typed. A new read action,
  `audit.names`, answers them.
  
  API clients sending `ai.updateProviderConfig` with a base URL that is not a
  whole address, or `ai.addCustomModel` with a model id holding a space, now
  get a refusal that says so.

- [#123](https://github.com/open-okr/open-okr/pull/123) [`ca715ae`](https://github.com/open-okr/open-okr/commit/ca715aee40d0595062eb1f87afe8f0d77ba8f11c) Thanks [@agungksidik](https://github.com/agungksidik)! - The invitation, the notification digest and every agent nudge sent by email
  now arrive in the product's mail layout, beside the plain text, in the
  workspace's name, colour and language (English or Malay).
  
  The invitation names the workspace and who sent it, and when it expires. The
  digest says who did what, with a chip for why it reached you, and its "and N
  more" line is now in the HTML part as well as the text. A nudge shows the
  agent that sent it, the action as a button, and the rule it follows; the
  daily summary lists its rows. Every link opens a page the instance serves.
- Updated dependencies [[`13d99be`](https://github.com/open-okr/open-okr/commit/13d99be2b275b8b46f320551e41b3515d252c6d1), [`ad8a192`](https://github.com/open-okr/open-okr/commit/ad8a1929697ff892f88d2b85568f152064e5a3cc), [`ddbdb29`](https://github.com/open-okr/open-okr/commit/ddbdb294dc95416d9e1f9c15ef7dd1569e84cc45), [`89a8ef7`](https://github.com/open-okr/open-okr/commit/89a8ef7d66ed717b2fb72d9edde62f8423897e47), [`ad52c4d`](https://github.com/open-okr/open-okr/commit/ad52c4d98758caf45cea2e3540d850433c858f3f), [`7eaa3a9`](https://github.com/open-okr/open-okr/commit/7eaa3a95e1652c13c4008b4aebac79f190f870e2), [`18bcbe9`](https://github.com/open-okr/open-okr/commit/18bcbe95fd03358e7c60a728813762d323b13263), [`6b1d4a8`](https://github.com/open-okr/open-okr/commit/6b1d4a8673551d518dff5c3f4908a8b2fcabed79), [`1a89c72`](https://github.com/open-okr/open-okr/commit/1a89c72bedafc2793d70cd11b24e1853f213706b), [`4c56446`](https://github.com/open-okr/open-okr/commit/4c56446682dd38d2001f8472c275c1cbc39965ca), [`c4bd792`](https://github.com/open-okr/open-okr/commit/c4bd792505d9a9e4f641512ed328bc38b1a604ee), [`ad1f083`](https://github.com/open-okr/open-okr/commit/ad1f083d07829f761422dafbae254ddce81c55e2), [`3e6780e`](https://github.com/open-okr/open-okr/commit/3e6780e6538e32ea9c37e439f75a369623eb249f), [`26845fd`](https://github.com/open-okr/open-okr/commit/26845fd21b91520ad01b84cec49876dd6bc6364f), [`8286bd1`](https://github.com/open-okr/open-okr/commit/8286bd1afe19f4d39ef6f31bf891b5c5d722f1d7), [`f016bdb`](https://github.com/open-okr/open-okr/commit/f016bdb9bb7a078b80f9d43c57354ea363bed5ea), [`c4505e0`](https://github.com/open-okr/open-okr/commit/c4505e06aa128f848173cf6c431388426683934f), [`553c840`](https://github.com/open-okr/open-okr/commit/553c840c2ab7fcae6bf08b11d9fe1ec7f0ede131), [`21c5a00`](https://github.com/open-okr/open-okr/commit/21c5a004c4f32901beda610a771705d8bd218ff2), [`e43d670`](https://github.com/open-okr/open-okr/commit/e43d6700f63c9cca65fa15f0b9fe0679eff8b228), [`c3f2d2b`](https://github.com/open-okr/open-okr/commit/c3f2d2b4b9a269046bb4421b2d296d4f78856beb), [`2edd845`](https://github.com/open-okr/open-okr/commit/2edd845d18662a0647efbb0e97696239764d09bb), [`37a1fdc`](https://github.com/open-okr/open-okr/commit/37a1fdc1cbb3369deefc3985cc31e82ec40f5276), [`fa1e580`](https://github.com/open-okr/open-okr/commit/fa1e5808188883be09d431245ce573fc7b8db6e6), [`58dda46`](https://github.com/open-okr/open-okr/commit/58dda46ac532e1c57dc60f87676c8509f03e7b9a), [`f1ef43b`](https://github.com/open-okr/open-okr/commit/f1ef43b8d9d92fec98a794dcd482eb57e90805e3), [`f96ba67`](https://github.com/open-okr/open-okr/commit/f96ba6743d62ff947edaac82d6589c9c06cbce84), [`003b152`](https://github.com/open-okr/open-okr/commit/003b152e47374fec02f036d5842acf41b42d9575), [`390ebea`](https://github.com/open-okr/open-okr/commit/390ebead58e57b299363b220b8c1b9457a9c0b0b), [`d7d812d`](https://github.com/open-okr/open-okr/commit/d7d812dfac7a928908ee5e1eda969fa80f0ca93f), [`760b0a7`](https://github.com/open-okr/open-okr/commit/760b0a7d5cd65266688d9770afaf87394894bd0b), [`200c017`](https://github.com/open-okr/open-okr/commit/200c0170b061a43f6499b76a9f150676ff2746e5), [`149f16e`](https://github.com/open-okr/open-okr/commit/149f16ea69d791c1e6d4b6abcd84c14f13cc9dc7), [`9229546`](https://github.com/open-okr/open-okr/commit/9229546ea329e52152c9bc18ddc3072ca22b026a), [`e00d918`](https://github.com/open-okr/open-okr/commit/e00d9185b2fda42956f56911e019724816e430a9), [`cb18797`](https://github.com/open-okr/open-okr/commit/cb18797ad48ff0715a051e57821f51e38ea186a3), [`dd0db12`](https://github.com/open-okr/open-okr/commit/dd0db12b8c7f3b6ddca31997d5c5713c231d33cf), [`ba0488e`](https://github.com/open-okr/open-okr/commit/ba0488e4787f05b21570d30f9e30d39bdfa962da), [`4cf905e`](https://github.com/open-okr/open-okr/commit/4cf905e430ce611d630c1d2601aa6228a8339291), [`04bddd1`](https://github.com/open-okr/open-okr/commit/04bddd137037b8427c32c6af5248c6114f7eda9c), [`0020453`](https://github.com/open-okr/open-okr/commit/0020453719e5ac8bf330e4d185f9f7e46322be81), [`376b799`](https://github.com/open-okr/open-okr/commit/376b799a9ff7223868645d8050cc9fc233b60d7c), [`832595b`](https://github.com/open-okr/open-okr/commit/832595bf39d5f4996567a3bb7d1813a4fec34a32), [`d8d4f9d`](https://github.com/open-okr/open-okr/commit/d8d4f9d89fa81137f7a0c4c9706ffd09eb339b61), [`91dfef3`](https://github.com/open-okr/open-okr/commit/91dfef374fe56afcd684f31f4ee526e97cf5b1e8), [`48dee0a`](https://github.com/open-okr/open-okr/commit/48dee0a3e4aeea11d0c16afd5ff3b35d75314d78), [`f43618d`](https://github.com/open-okr/open-okr/commit/f43618de2c5a5e5d86dd312c9be48b4a4e0e5e46), [`4e214f3`](https://github.com/open-okr/open-okr/commit/4e214f35761330cb722a995c3a9af70db2f95c33), [`f96cfd4`](https://github.com/open-okr/open-okr/commit/f96cfd40c5561aead7f2d256b0321f09005e164f), [`000d621`](https://github.com/open-okr/open-okr/commit/000d621124e294ece6d98c3259c64b5d00545acc), [`07da458`](https://github.com/open-okr/open-okr/commit/07da458fd132b25ce590918713b1c473c02c824a), [`dd08538`](https://github.com/open-okr/open-okr/commit/dd08538ffd39a6313b88bb2a646f9128a520aca1), [`67c66d6`](https://github.com/open-okr/open-okr/commit/67c66d6ff63f6c8f57304988f080ad95a99aae5a), [`da23cfd`](https://github.com/open-okr/open-okr/commit/da23cfd3f6f65ba2dbc2f0c0690684b12d7e9701), [`32249ab`](https://github.com/open-okr/open-okr/commit/32249ab9c1dedc24cce58dabc8071a5e9100e9d0), [`ca715ae`](https://github.com/open-okr/open-okr/commit/ca715aee40d0595062eb1f87afe8f0d77ba8f11c)]:
  - @openokr/core@0.3.0
  - @openokr/ui@0.3.0
  - @openokr/formats@0.3.0
  - @openokr/method@0.3.0
  - @openokr/adapters@0.3.0
  - @openokr/agents@0.3.0
  - @openokr/config@0.3.0

## 0.2.0

### Minor Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`d44d1d7`](https://github.com/open-okr/open-okr/commit/d44d1d7f700983c5e82a82c9e4d2eab5a7de9eae) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A member now hears at most five nudges a week, where it was ten (METHOD.md
  §11). Anything past the ceiling is held and listed in the member's next
  morning summary, with the rule it cites and a link to what it is about, so
  nothing held back is lost. The morning summary itself is not held by the
  ceiling and does not count against it, and an escalation about somebody
  else's work still always gets through.

- [#111](https://github.com/open-okr/open-okr/pull/111) [`70250f5`](https://github.com/open-okr/open-okr/commit/70250f51c36031b1bf16a99b2da10e1f7a3d6639) Thanks [@agungksidik](https://github.com/agungksidik)! - A cycle and an objective ask for less before they will accept anything.
  
  A cycle demanded a sponsor, a facilitator and a publication deadline before
  phase one would read green, and every one of those is a question the person
  making it could usually only answer with their own name or a guess. The
  sponsor and the facilitator now default to whoever creates the cycle, and the
  publication deadline to the day before it starts.
  
  Nothing in the method loosened. Phase one still asks that a sponsor and a
  facilitator be named, and this names them; the publish gate still asks for a
  date before day one, and the default is the latest date that satisfies it,
  which is the only one the product can choose without making a judgement that
  belongs to a facilitator. Any of the three is changed on the cycle screen.
  
  An objective can be created from a title alone. Champion and reviewer default
  to whoever typed it, wherever an objective is created: the OKR screen, the
  drafting surface, the annual frame, the command line and the API all behave
  the same way, because the default sits in the one place they all pass
  through. A reviewer who is also the champion is reported by the quality checks
  rather than refused, which is what makes it something you can fix.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`af81a77`](https://github.com/open-okr/open-okr/commit/af81a77752342bd6bc939364608e58ffa9b7c7b2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The weekly session's step 2 is now "Discuss what dropped" (METHOD.md §7.2).
  It lists every key result scored low, and every one whose confidence fell
  since the last session that scored it. A low score needs a next action and
  its owner, due by the goal's next check-in, before the session moves on; a
  blocker is raised beside it only where something is actually blocked, and a
  blocker's own next action answers the score too. The session used to ask for
  a blocker on every low score.
  
  Two new actions, `sessions.setNextAction` and `sessions.lowScores`, and three
  columns on a session's confirmed confidences hold the next action, its owner
  and when it is due (migration 0129).

- [#111](https://github.com/open-okr/open-okr/pull/111) [`3ee286a`](https://github.com/open-okr/open-okr/commit/3ee286a6a8e50437155e532c99a453b89d391362) Thanks [@agungksidik](https://github.com/agungksidik)! - Roles and permissions have a screen.
  
  The matrix arrived in the previous release with five actions and no page, so
  the only way to answer "who may edit an objective" was the command line. It is
  at Admin, Roles and permissions now, and it takes the same level as
  invitations and support access, because deciding what a role may do is
  deciding who can change what.
  
  Two cards. The matrix says what each role may do in each domain: objectives,
  KPIs, initiatives, tasks, comments, spaces and the workspace itself, each at
  nothing, view, comment, edit or manage. The list below says who holds which
  role, and offers "no role", which is a real answer: a member with none holds
  exactly what their bindings give them.
  
  Owner is drawn and drawn as fixed, with the reason on the row. Hiding it would
  leave somebody wondering where the most powerful role went.
  
  The screen says the rule that surprises people, rather than leaving them to
  discover it: a role raises what somebody may do and never lowers it. Lowering
  Member on objectives does not take away the edit a champion holds on their own
  objective.
  
  A role somebody still holds cannot be removed, and the screen says who would
  be stranded rather than moving them somewhere by itself.

- [#111](https://github.com/open-okr/open-okr/pull/111) [`edc2863`](https://github.com/open-okr/open-okr/commit/edc2863e894ff931e3acc11d9530c75b987c6045) Thanks [@agungksidik](https://github.com/agungksidik)! - A space no longer decides who may edit an objective in it.
  
  It did, and that was the only answer to the question: every member of the
  owning space held edit on every objective in it. The rule could be stated only
  by reading the access tables, it could be changed only by moving people between
  spaces, and no screen showed it.
  
  The workspace role answers it now, on the roles screen an administrator can
  edit. That is what makes the screen mean anything: before this, lowering Member
  on objectives changed no level anywhere, because the space binding still
  granted the edit underneath it.
  
  Nobody loses the edit when this release lands. The role backfill runs first and
  gives every active member the Member role, which grants edit on objectives, so
  the level is the same number from a different source. What changes is that an
  administrator can now change it.
  
  Who can **see** an objective is untouched. Every member of the workspace reads
  every objective, as they always have.
  
  An initiative follows the same rule: its space no longer grants edit either,
  and the role decides. The owner keeps full control of their own initiative.
  
  A space still decides its own membership, its session cadence and everything
  that reads them.
  
  **A review is unchanged for everybody in the room.** Scoring a key result,
  writing the narrative, taking the close decision and revealing the votes used
  to ask for edit on the objective, which worked only because a space granted it
  to everybody. They ask to see the objective now, and being in the room is what
  says you may take part. Somebody outside the room still cannot, and somebody
  holding the narrowest role can still score with their team, which is what the
  method asks for.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`9d1b0e4`](https://github.com/open-okr/open-okr/commit/9d1b0e4a9f1234ffcc79df704bf23077d24f3ff1) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A space's check-in frequency now takes effect (METHOD.md §7.1). It was stored
  and read by nothing, so a team that chose every two weeks went on being asked
  every week. A goal created in the space takes the space's frequency, and
  changing it moves the open goals that follow it, each with its next due date
  counted from the new frequency; a goal set to a frequency of its own keeps it.
  The space card no longer offers "quarterly", which no goal checks in at.
  
  A quarter's planning now opens four weeks before it starts, where it was
  three.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`9172e0b`](https://github.com/open-okr/open-okr/commit/9172e0b4189661d644ef232c122428b49bf04189) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The rhythm streak now counts a space's own check-in periods (METHOD.md §7.4):
  weeks, fortnights for a space on every two weeks, or months for a monthly
  one. A team on every two weeks no longer breaks its streak in the week
  between, and the streak-at-risk warning reads the same periods. Booking a
  cycle's rhythm books one check-in per period, and whether the cycle is booked
  is judged the same way.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`4e38c5a`](https://github.com/open-okr/open-okr/commit/4e38c5acb1c17e7c2e9d2f0c111524724e94f34d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result may now be saved before its target is known, and an addition
  says what it still lacks (METHOD.md §2.9). `goals.addKeyResult` no longer asks
  a metric or a maintain key result for its `targetValue`; one saved without it
  reads "no target yet", fails the completeness check, reads 0% progress and
  forecasts nothing, and its first target asks for no reason. `targetValue` is
  `null` in every read until it is set. An objective or a key result added
  mid-cycle is live once it passes the checks set to block, and until then the
  OKR list, the drawer and the diagram mark it "Draft: needs" what is missing,
  such as a target or a due date. `goals.tree` answers the same as a `draft` on
  each objective and key result, null when it is live.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`fecd1c1`](https://github.com/open-okr/open-okr/commit/fecd1c18556e938627c4f5094b22a751297aedca) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stage 9 of the quarterly review is "Keep, modify, abandon or defer"
  (METHOD.md §8.8). An objective now closes as one of five decisions:
  achieved, keep, modify, defer or abandon, each with its meaning on the
  screen. An unfinished aspirational objective shows "Proposed: Keep" where
  the workspace carries forward, and the room still chooses.
  
  A deferred objective is fed forward to the next cycle's issue list when the
  cycle is archived, at the carry-forward impact, once.
  
  Migration 0136 widens the close decision on goals and on review decisions.
  Every stored decision stays valid.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`39c25e8`](https://github.com/open-okr/open-okr/commit/39c25e873ed707bbfef909b85396dd499db601b7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective or key result started mid-cycle now says so (METHOD.md §2.9).
  Once the team publication window has closed and the cycle's set is published,
  anything new is marked "Added mid-cycle" with its date in the OKR list, the
  drawer, the diagram, the monthly review and the quarterly review's scoring
  stage, and it is no longer judged by the set-level publish gates. Where the
  workspace's "Reason when adding mid-cycle" is Required, the add rows and
  "+ New objective" ask why before they save, and `goals.create` and
  `goals.addKeyResult` refuse an addition without a `reason`; the reason is kept
  in the objective's activity either way. Imports never mark anything.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`cf05f9d`](https://github.com/open-okr/open-okr/commit/cf05f9d7a9e82c6710c4d3fc36b11375ae9668b6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result's score is now computed from its progress at the close, and the
  review may adjust it with a reason; both numbers are kept (METHOD.md §3.3).
  The quarterly review's scoring stage shows the computed score, starts the
  slider there in hundredths, and says what each grade means for its kind. The
  score bands are now 1.0, 0.6 and 0.3: an aspirational key result reads
  achieved, on target, partial or little progress, and a committed one is met
  or missed. A workspace may choose Doerr's score colours, 0.7 and 0.4, or
  forbid adjusting a computed score, which is then refused. `sessions.scoringStatus`
  answers `computed`, `band` and `adjustment`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`336072f`](https://github.com/open-okr/open-okr/commit/336072ff81fe9e427082525c5248c8f9abd11b83) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Alignment health is now a share (METHOD.md §5.2): of the goals below company
  level, how many align to a parent or say why they stand alone. 90% and above
  is healthy, 80% to below 90% is watch, and below 80% is a gap; a cycle with no
  company objective at the top reads as a gap whatever the share. The fixed
  penalties are gone, so the same unaligned goals no longer cost the same points
  in a small company and a large one.
  
  - A goal may now record why it stands alone, through `goals.update`
    (`standaloneReason`), and then counts as aligned. Setting a parent clears the
    reason, and setting a reason clears the parent.
  - A parent in another space or another cycle, such as an annual objective,
    aligns a goal, and an annual company objective anchors the quarter under it.
  - `alignment.read` adds `band`, `watchThreshold`, `anchored`, `measured` and
    `counted`. The score is a percentage, and the screens show it with "%".
  - The "Alignment penalties" threshold is retired, and data change 0019 removes
    it from stored settings. "Alignment watch threshold" (80) is new, and the
    "Alignment healthy threshold" default moves from 75 to 90. A workspace that
    set its own healthy threshold keeps that number, which now reads as a share.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e51b714`](https://github.com/open-okr/open-okr/commit/e51b7143fd56843d5c4b4f7d3127e5804be30302) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The alignment checks now coach at the level METHOD.md §4.3 gives them. A
  level skip (AL-3) and a possible silo (AL-6) are off by default, so neither
  is listed nor sent as a nudge unless a workspace turns the check on in its
  practice settings; a skip is measured over the levels the cycle uses, so a
  cycle without departments never counts one. AL-1 warns rather than fails,
  passes a goal that states its contribution, and warns on a contribution under
  the new "Contribution minimum" (3 words). The health panel lists every goal the
  share did not count, and the drawer's alignment tab asks an objective with no
  parent why it stands alone. Publish gate 3 accepts that reason.
  `alignment.read` adds `uncounted`, and an identical nudge raised twice in one
  run is now sent once.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`ddd38dd`](https://github.com/open-okr/open-okr/commit/ddd38ddcba4b96f335bb4995976ca63e57181c07) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An annual cycle closes with the same review a quarter gets (METHOD.md §8).
  Booking an annual cycle books its "Annual review", over the annual
  objectives, in the week before the next year's drafting opens, and books no
  weekly check-ins or monthly reviews of its own: those belong to its quarters.
  A review held after the next year's drafting began does not count as the
  year's review.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`b400b98`](https://github.com/open-okr/open-okr/commit/b400b98a12cdddee585aa1ebfbca7c0894f4cbfe) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An agreed annual frame can be revised within its year, with a written reason
  (METHOD.md §2.1). Phase 0 asks why once the frame is agreed, refuses a revision
  without a reason, and lists every revision beneath the frame with what changed
  and why; `frame.set` takes the `reason` and `frame.read` answers `revisions`.
  Editing the same year's mission, vision, strategy or not-doing list is now
  saved: it used to be answered as saved and dropped.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`3496285`](https://github.com/open-okr/open-okr/commit/349628515a31a14323c1dd74c4ad69a33a42d593) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Anybody who can edit a space can now draft an objective or a key result at
  any time. The cycle screen no longer refuses drafting while the input pack,
  the diagnosis or the direction is incomplete; it lists what those phases
  still miss beside the form instead.
  
  A workspace that runs a formal planning process can make the phases binding
  with `practice.update` (`"phases.enforcement": "binding"`), or choose to
  create new objectives only in the planning window. Either refusal now comes
  from one place and reaches the cycle screen, the REST API, the `okr` command
  line and the AI agents alike, with the reason and the setting that caused it.
  Imports are never refused, because they record work that already happened.
  
  A workspace's first cycle no longer has to be declared: with no earlier cycle
  of its kind, the prior-cycle condition of phase 2 is met on its own.
  
  Two §11 thresholds changed. "Team publication window", two weeks after a
  cycle starts, is new. "Strategic issue bounds" (3 to 10) became "Strategic
  issue minimum" (3): the upper bound was never checked. A workspace that had
  raised the floor reads 3 until `pnpm db:change` runs, which carries the
  raised floor onto the new minimum.
  
  The `guided` field on `goals.create` and `goals.addKeyResult` is accepted
  and ignored for this release, and removed in the next.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`42559ce`](https://github.com/open-okr/open-okr/commit/42559ce57469a7efd73c90a6d434f99761364b9c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A blocker's next action is now due by the next check-in of the goal it
  blocks, not 24 hours after it is opened (METHOD.md §7.3). The owner is
  reminded the day before that check-in, and the coordinator hears when it
  passes with the action still open. The sponsor hears only where the
  workspace turns on "Sponsor in escalation ladders", once the check-in after
  that one has passed too. The board, the space home, the session and the
  weekly digest all read the same clock, and the session shows each blocker's
  due date.
  
  Blockers gain two types, "approach not working" and "other". The rhythm
  settings lose "Blocker clock", and "Blocker ladder" is now one number: how
  many days before the check-in the owner is reminded. A data change drops the
  old hour-based values and moves each open blocker's deadline to its goal's
  next check-in, never earlier. `sessions.blockerStatus` returns `dueOn`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`bf256ef`](https://github.com/open-okr/open-okr/commit/bf256eff36f8e8b601559bc381c624b2fa2ad9eb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Closing a cycle carries every kept or modified objective into the next one
  as a draft (METHOD.md §8.9). Each key result starts from the last value it
  recorded, with the same target. A milestone already done stays behind, and
  a measured baseline comes back as a metric with its target to set. The
  draft is an ordinary objective: it passes Phase 4's checks and Phase 5's
  gates like any other, and one somebody deletes stays deleted. An objective
  whose champion has left is named on the closed cycle instead of carried.
  
  A deferred objective reaches the issue list whether it was deferred at the
  review or from its own page, whichever was decided later. The lowest
  process-health statement is now called the next cycle's improvement action
  in phase 3.
  
  Stage 10 of the quarterly review is "Learnings". The minutes report the
  committed key results met apart from the cycle score, on the screen and in
  both exports.
  
  Migration 0137 adds `goals.carried_from_goal_id`, nullable, with a unique
  index per cycle. `cycles.feedForward` and `cycles.close` report `drafts`
  and `notCarried`, and `workflow.read`'s closure reports `carriedDrafts` and
  `notCarried`. `sessions.minutes` reports `summary.committed`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`3095abb`](https://github.com/open-okr/open-okr/commit/3095abbc829ae8aea84ff6a4c947fd174ea13252) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quality checks now coach rather than refuse, following METHOD.md §4 as
  revised for Phase 9, and each one can be set to block, warn or off.
  
  - **Objectives.** An objective that starts with an action, such as "Launch
    an Awesome MVP", is a warning rather than a failure: Doerr's and Wodtke's
    own examples do it. "Cannot tell" now passes with a tip instead of warning
    on most well-formed objectives. A four-digit year no longer counts as a
    metric, there is no lower word limit, and going over five company
    objectives warns.
  - **Key results.** Six or more key results, a key result with no numbers in
    its text, and an activity measure all warn. A key result tagged leading is
    never flagged as activity. Tagging leading or lagging is optional, and an
    all-lagging set is a note rather than a warning. A missing target, due date
    or owner still blocks; a missing baseline warns.
  - **Word lists.** "to" is no longer read as a reason, so "Increase revenue
    from $2M to $3M" is flagged as a metric movement. "bring" counts as a
    movement verb.
  - **Levels.** `practice.update` sets any check to block, warn or off
    (`"checks.OBJ-1": "block"`), and strict mode raises every check to block.
    "Coach strictness" at strict still means the same.
  
  Two §11 thresholds changed: "Objective length bounds" (4 to 18) became
  "Objective length limit" (18), and "Strength score warn weight" (0.5) is new.
  A workspace that had changed the length bounds reads 18 until `pnpm
  db:change` runs, which carries its upper bound across.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`fa5b9d2`](https://github.com/open-okr/open-okr/commit/fa5b9d2d03e12d93b22014facd8adb3d5de4d1d7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - METHOD.md is the revised method in full. The facilitator notes on every
  phase follow its §9, and a nudge for a situation METHOD.md §10 names now
  carries the coach's line under its headline, in the document's own words:
  a stale check-in says "This goal is stale. It cannot quietly stay green."
  
  The terminology card offers "Owner" beside "Champion". It fills both fields
  and saves only when the card is saved. The terms' explanations follow the
  revised method.
  
  `packages/method` exports `COACH_LINES`, `coachLineFor`, `coachSentence`
  and `suggestedTerm`, and the conformance suite now compares §9's guidance
  and §10's lines with the package, both ways.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`b54e3ae`](https://github.com/open-okr/open-okr/commit/b54e3ae0a87f73a55e5ee9bf18700e7a5e1a3f92) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The weekly check-in's third step is now "Commitments and wins" (METHOD.md
  §7.2). Last week's commitments are closed with a line on why where it helps,
  each with its own delivered or not-delivered answer; until now the form let
  only one be answered per press. This week's are three or four, where it was
  two or three, and the session names the week's wins.
  
  The weekly digest names the wins, lists open blockers with their next
  actions, and names the space's stale goals when there are any, which is how
  the sponsor sees them now that the check-in ladder stops at the coordinator.
  
  `sessions.setWins` names the wins, `sessions.closeCommitments` takes a note
  per commitment, and `sessions.read` returns `wins` (migration 0130).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`f9a01eb`](https://github.com/open-okr/open-okr/commit/f9a01eb31a4bce97b654094187326573755c503e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A committed key result below the confidence floor, 7 in 10 by default
  (METHOD.md §3.2), is now raised. The draft coach and both check-in composers
  say "A commitment nobody believes in is a risk. Escalate now, or make it
  aspirational" as soon as the confidence is set there, and the Coach sends the
  same message to the objective's champion when such a commitment is drafted or
  checked in, under the new rule `quality.committed_floor`. An aspirational key
  result at the same confidence is told nothing.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`215eb6d`](https://github.com/open-okr/open-okr/commit/215eb6dd28650e0fe8165d1b6b4bc0d84ed719f3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective is now committed or aspirational (METHOD.md §2.8). A new one
  starts aspirational, or committed where the workspace uses committed OKRs
  only, and every existing objective reads as aspirational. The kind shows as a
  chip in the OKR list, the drawer and the diagram, where a writer can change it
  and is asked why; the change and its reason are kept in the objective's
  activity. "+ New objective" and the cycle screen's drafting form offer the
  kind, the list can be filtered by it, and `goals.setKind` is the new API
  action. A workspace that uses one kind sees none of this.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1654325`](https://github.com/open-okr/open-okr/commit/16543256eedb48cbc05835194ce936ea70777ab8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A cycle keeps the OKR levels it began with.
  
  A cycle now takes the practice's levels in use (company, department, team,
  and individual where it is on) when it is created. Turning a level on or off,
  or choosing a profile that does, changes the cycles that have not started
  and leaves a running or closed one as it was, so no objective is ever left at
  a level that no longer exists.
  
  The level picker when drafting, the level chips on the OKRs screen and a new
  objective added from the list offer only the levels the cycle uses, plus any
  level an objective in it already has. Creating an objective at a level its
  cycle does not use is refused with the reason, from every surface.
  `cycles.levelsInUse` answers which levels a cycle offers.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e25e80f`](https://github.com/open-okr/open-okr/commit/e25e80f28894092ec835baa581ad5754fe3f7f5e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A closed cycle keeps the rules it was graded under (METHOD.md §12). Closing a
  cycle records the practice settings and every threshold in force, and the
  quarterly review and phase 7 read a closed cycle's bands from that record, so
  changing the score bands or colours afterwards repaints only open cycles. A
  cycle closed before this release reads today's canon. A new read,
  `cycles.rules`, answers which rules a cycle is read under.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`a3bf087`](https://github.com/open-okr/open-okr/commit/a3bf0873f72572a82a51b3caf73977f21b3729d0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The demo is now Northwind Labs' year. `pnpm db:seed` builds the scenario in
  `docs/scenarios/northwind-year` as of today: every step dated before today
  has happened and nothing after it exists, so a public demo moves through the
  year with the calendar. `pnpm db:seed --quarter` builds the smaller
  one-quarter demo the walkthrough follows. `pnpm demo:prepare` and the
  demo sign-in page now offer twelve people, the year adding Hugo, Nadia,
  Kofi, Leo and Yuki to the original seven.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e2d2de2`](https://github.com/open-okr/open-okr/commit/e2d2de21d6f0ecc62bebdf86d379cfdd48b7e87e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review's diagnostic reads the rhythm a team actually kept
  (METHOD.md §8.6). The rhythm is the share of due check-ins published on time,
  measured from the check-ins with holiday weeks left out, where it was the
  average of two survey answers; those two answers are shown beside it as a
  cross-check. The cycle score averages the aspirational key results, with the
  committed ones reported as the share met. The lines are 0.6 for the cycle
  score and 75% on time for the rhythm, and the diagnoses read as hypotheses:
  "Likely a strategy or OKR-quality problem", "Likely a rhythm problem". A
  diagnostic read earlier keeps the verdict and numbers it was read on.
  
  The lowest process-health statement becomes an improvement action with an
  owner and a date, recorded with the review's actions.
  
  `sessions.diagnostic` returns the measured share and its counts and the
  committed share met (migration 0135). A workspace's own rhythm-score
  threshold is removed by data change 0024, since its five-point number has no
  meaning as a share.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`5146abd`](https://github.com/open-okr/open-okr/commit/5146abd463c6369deb76ae7004c7c18e8d9d8612) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKR Coach now says when a goal reported on track has a metric key result
  that has not moved in four weeks (METHOD.md §3.5). The finding names the key
  result and carries the existing `quality.divergence` rule, so it reaches the
  champion and the reviewer the way every divergence does. The window is the
  "Divergence window" threshold, four weeks by default.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`39e86fc`](https://github.com/open-okr/open-okr/commit/39e86fcc46b5e110f0ca81dc7f4611a4bedb159f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - "New objectives mid-cycle start as" now does what it says (METHOD.md §2.9).
  Under "Draft published by its owner" or "Draft approved by the reviewer", an
  objective added after the team publication window starts as a draft that owes
  no check-in. Its champion publishes it from the OKR list or the drawer, and it
  goes live, or waits for its reviewer's approval where the workspace asks for
  that; only the reviewer approves. Two new actions, `goals.publishDraft` and
  `goals.approveDraft`, refuse anybody else with a reason that names the
  setting. `goals.tree` answers each objective's `draftState` and the reader's
  `viewerId`. Under the default, "Live", nothing changes.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`ac15b05`](https://github.com/open-okr/open-okr/commit/ac15b05329584d37bcbfcc52ea59b9f3cce18680) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A dependency nobody can confirm can now be escalated to the cycle's sponsor
  (METHOD.md §5.4), from the dependency register or through
  `goals.escalateDependency`. The sponsor's review inbox lists it until the
  providing team confirms it or somebody is named to carry the risk. An
  escalated dependency settles publish gate 4, as a confirmation or a risk owner
  does, and no longer draws the unowned-dependency nudge. Nothing new is sent:
  the inbox carries it. `alignment.read` adds who each entry was escalated to,
  when, and the cycle's sponsor.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`7a7ca6b`](https://github.com/open-okr/open-okr/commit/7a7ca6b4617bf2321e4e654d235cd33e7ddb39fe) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Only structural defects hold a set back from publishing now, and a cycle can
  publish its company OKRs first and its department and team OKRs after.
  
  - **Gate levels.** Each publish gate blocks, warns or is off. By default
    gates 1 and 2 block (every objective has a title, a champion and key
    results, and nothing fails a check set to block), gates 3 to 5 warn
    (alignment, dependencies, capacity) and gate 6 (a publication date) is off.
    A gate that warns is shown and coached on the publish screen and never holds
    publication. The governed profile makes gates 3 to 5 block.
  - **An empty set cannot be published.** With every other gate passing on an
    empty set, gate 2 is what refuses a cycle with nothing drafted.
  - **Two steps.** "Publish the company set first" publishes the company OKRs
    on their own, judged on their own, before the cycle starts; "Publish the
    department and team sets" follows. "Publish the set" still publishes
    everything in one go. The REST API takes `step: "company"` or `"teams"`.
  - **Override.** Publishing past a gate that blocks still needs an
    administrator and a written reason, and a workspace can turn the override
    off ("Gate override" in its practice settings).
  - **Binding phases** also hold publishing until drafting is complete.
  
  A migration adds `cycles.company_published_at`. A cycle published before this
  release reads as published in one go.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`c59b4ab`](https://github.com/open-okr/open-okr/commit/c59b4ab178ff413b03f6d91f3160d30d14c33b2a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Health now says what happened (METHOD.md §3.5). An objective stopped
  mid-cycle reads Abandoned rather than missed. The stored check-in status
  `caution` reads "At risk", a term a workspace can rename. An outdated goal
  shows the status it last reported beside it, such as "Outdated, last on
  track". Health reads in words everywhere rather than as its stored code, and
  `goals.tree` answers `reportedStatus` for an outdated goal.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e680a06`](https://github.com/open-okr/open-okr/commit/e680a06755c98f8369522b33990b3f49420411c5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The method now judges ambition by the kind of promise an objective makes,
  committed or aspirational (METHOD.md §2.8). Every objective reads as
  aspirational until the kind can be chosen, so what changes today is the
  aspirational half: drafting confidence has four bands (near certain above
  0.90, comfortable above 0.70, the sweet spot from 0.30, a moonshot below),
  "too safe" at the close is three quarters or more of the key results at 1.0
  rather than scores clustering above 0.85, and a quarterly review asks a root
  cause below 0.6 instead of 0.7.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2b93ce6`](https://github.com/open-okr/open-okr/commit/2b93ce66710f2c7c8819387918d47b14a18cec70) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every key result now has a kind, metric, maintain, milestone or baseline
  (METHOD.md §2.10), and existing key results written with a maintain direction
  become maintain key results when the data changes run. A milestone or a
  baseline can be added without numbers; a milestone is marked done through
  `goals.updateKeyResult`, `goals.patchKeyResult` or a check-in, and a baseline
  is done by its first recorded value, which becomes its baseline. Both read 0%
  until then and 100% after. A kind the workspace has turned off is refused.
  
  **An objective's progress no longer counts the goals aligned beneath it by
  default** (METHOD.md §3.1): a child's work usually also moves its parent's own
  key results and would be counted twice. A workspace that wants the old
  behaviour turns on "Progress roll-up from aligned goals" in its practice
  settings.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`4440ee7`](https://github.com/open-okr/open-okr/commit/4440ee74b8d402d9358d3a29e0148667f62f7532) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quality checks know the four kinds of key result in METHOD.md §2.10:
  metric, maintain, milestone and baseline. KR-2 is now "Verifiable" and judged
  by kind, so a milestone with a date or a baseline passes where a metric would
  need its numbers. KR-3 asks a target only of a metric or a maintain key
  result, and a baseline only of a metric. KR-7 derives a metric's direction from
  its baseline and target, asks no other kind for one, and when the two numbers
  are the same asks whether the key result is a maintain or a milestone. Every
  existing key result is a metric until the kind can be stored, so the visible
  change today is KR-7 no longer refusing a metric whose numbers give its
  direction.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`72b004d`](https://github.com/open-okr/open-okr/commit/72b004d90ee01f702d194a0df28e4da6db4c19a8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result's kind can be chosen where it is shown: in the OKR list, the
  drawer and the diagram. A milestone asks only whether it is done, with a
  checkbox there and in both check-in composers. A baseline asks for its first
  value, which then reads as the value it found. A maintain key result shows
  its band. The draft coach and the quality panel judge each key result by its
  kind as the server does, and a kind the workspace has turned off is not
  offered.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`4aa6381`](https://github.com/open-okr/open-okr/commit/4aa63814fa6bbe1365c1b653614f330b0f838953) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The spreadsheet templates have an optional kind column: committed or
  aspirational for objectives, and metric, maintain, milestone or baseline for
  key results, where a milestone or a baseline row needs no direction or
  numbers. A file without the column is imported with the default kinds, and
  the import's report now says so in a new "assumed" list, in the wizard and at
  the command line. The FlowyTeam importer, whose source has no kind of either,
  says the same in its notes. `imports.previewTable` and `imports.runTable`
  answer the new `assumed` field.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1f8a5d5`](https://github.com/open-okr/open-okr/commit/1f8a5d57b364ecba9873516bc9e33e52ce563d9d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A KPI can now be judged in its own units (METHOD.md §6.2, §6.4). `kpis.create`
  and `kpis.update` take a target type (stay at or above, stay at or below,
  increase to, decrease to, stay within a range) and green and red values, or a
  green band for a range. With them, inside green is healthy, past red is
  unhealthy, and between is watch, so uptime at 95% against a red boundary of
  99.5% now reads unhealthy where the ratio to target called it healthy. A KPI
  with no thresholds keeps the ratio as before, and every read says which basis
  it used. The grid colours each period by its own band. Two aggregates join:
  last value and first value, for balances and headcounts. Existing KPIs take
  the target type their direction implies.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`9fce422`](https://github.com/open-okr/open-okr/commit/9fce422767703bc5175770400d002fd687e0963d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Escalation now stops at the coordinator (METHOD.md §11). A missed check-in
  reaches the champion, the reviewer where the goal has one, and the
  coordinator at seven days; the sponsor is a step at fourteen days only where
  the workspace turns on "Sponsor in escalation ladders".
  
  Confidence escalates on a drop, not a level (§3.2). When a key result's
  confidence falls into the low band, from a session or a check-in, its space's
  coordinator is told the same day, and a company objective's goes to the
  company space's coordinator. A key result drafted low that stays low no longer
  escalates every week. At 0.3 and below the sponsor hears too, only where the
  workspace turns on "Critical confidence escalation", which is off by default.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`aa557df`](https://github.com/open-okr/open-okr/commit/aa557df465a58afe6dc7b96d87cec2b5212a2582) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A member can mark their leave on their profile, with somebody to stand in
  (METHOD.md §7.4). An administrator can mark anybody's. While somebody is away
  nobody nudges them: the check-in on a goal they champion and the reviews they
  would receive go to their delegate, and any other nudge is recorded and held
  with the reason "leave". A check-in published while its reviewer is away is
  the delegate's to acknowledge. Roles do not move; leave is not a
  reassignment.
  
  `people.setLeave`, `people.setMemberLeave` and `people.leave` (migration
  0132).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e512a2c`](https://github.com/open-okr/open-okr/commit/e512a2c995f4fa65b34d8f3bf84f0f8c6c73a848) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective can move to another space, for a team that merges, splits or is
  renamed (METHOD.md §2.9). The OKR list's row and the drawer show the space an
  objective belongs to, and choosing another moves it there with its key
  results, check-ins, dependencies and alignment, recorded as one dated change
  naming both spaces. `goals.moveToSpace` needs edit on both spaces and refuses
  otherwise; only an objective a space owns can move.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`7161203`](https://github.com/open-okr/open-okr/commit/7161203e535d2548d82b328cfaf7c0cc8da7befd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Check in from the OKR drawer, opened by each objective's own check-in action, with nothing written before Publish. The goal page adds key results in place, and a confidence changed there is published as a check-in with its one line and status, rather than being ignored.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1efd07d`](https://github.com/open-okr/open-okr/commit/1efd07dd35d523a4e59f03a4f45894c3eb30a8c4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKR diagram's cards are edited where they are drawn: a title, a key result's value and target, and a new key result or a new aligned objective added from the card itself, with nothing written before Enter. Enter on a focused card edits its title and Space opens the drawer.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`ae0036f`](https://github.com/open-okr/open-okr/commit/ae0036f4c3d1bf4521c0dddb093704421c4f4d5b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective is moved on the OKR diagram: drag its card's handle onto another objective, a key result, the annual band or the cycle, with Undo for six seconds, or use "Move under…" from the keyboard. A card dragged sideways, or moved with Alt and an arrow, takes its place among its siblings in the list's order too.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`da29c34`](https://github.com/open-okr/open-okr/commit/da29c3482e18935aff91ff16f82c9a44fd4c5089) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKRs screen's Diagram view draws the cycle as a tree of cards from the same data as the list: key results inside each objective, objectives aligned to a key result hanging from it, parents from another cycle above, dependencies on a toggle, collapse, a minimap, and the keyboard. A card opens the drawer. Past 150 objectives it opens collapsed below company level.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e27d866`](https://github.com/open-okr/open-okr/commit/e27d8662608a082c360e114ab6390258f21885bb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Adding objectives and key results from the list, and being told why not.
  
  The topbar has a `+ New` that opens a new objective on the OKRs screen. An
  objective added from the list opens with a key result draft under it, and a
  new key result is owned by the objective's champion and due on the cycle's
  last day. Nothing is written until Enter, Escape leaves nothing behind, and a
  refusal keeps what was typed with the reason.
  
  Where the workspace holds new objectives back, for instance a Governed
  workspace outside its planning window, "+ New objective" opens the reason
  and a link to what resolves it instead of a field the server would refuse.
  `goals.creationPolicy` answers whether a new objective may be written in a
  cycle now.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1efe0f8`](https://github.com/open-okr/open-okr/commit/1efe0f8b0c1db47d1ad8bb1b155ee0da6fdd64a7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKRs list opens an objective in a drawer beside it: every field of the objective and its key results, the check-ins, the value and target history, and the alignment, kept in the address so a link opens it. A change in the drawer moves the row behind it at once.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`7887455`](https://github.com/open-okr/open-okr/commit/7887455a3f789bc557f89659f5dde5dac60ced45) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKR list changes as you type, and stays in step across tabs.
  
  Renaming an objective or a key result, typing a value, and removing a key
  result on the OKRs screen now show at once, before the server answers. If the
  server refuses, the row goes back to what it was and the reason is shown
  beside the table. If somebody else changed the same title first, nothing is
  overwritten: the list says who changed it and what it now reads, and offers
  to keep yours or take theirs. Removing a key result offers Undo for six
  seconds.
  
  A change made in one tab appears in your other tabs without a reload, and a
  change another member makes appears shortly after they make it.
  
  "Mine" on the list and the diagram now also covers objectives where you own
  a key result. The list's data is kept in memory and no longer written to the
  browser's storage.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`cf96952`](https://github.com/open-okr/open-okr/commit/cf96952215657fb5caa6a33c3ba80cdfa3b6ae5a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every part of an OKR can be edited in the list where it is read.
  
  On the OKRs screen an objective's title, its champion, and a key result's
  title, owner, current value, target, unit, baseline and due date are each
  edited in place. Enter or leaving the field saves it, Escape puts it back,
  and an unchanged value sends nothing. While a title is typed, the quality
  checks that judge its wording show beside it, before anything is saved.
  
  Easing a target, moving it toward its baseline, asks for the reason under
  the row before it is sent, where the workspace asks for one. A change the
  server refuses shows its reason under the row with Retry and Discard. A
  reader who cannot edit sees the values as plain text, with nothing that
  looks editable.
  
  `goals.tree` returns each key result's `indicatorType`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`e95bc74`](https://github.com/open-okr/open-okr/commit/e95bc7448bd0f4018f65ef905f798c3ab166cf6d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Objectives and key results can be put in order on the OKRs screen.
  
  Each row has a grip: drag it onto another row of the same set, or press Alt
  with the up or down arrow anywhere in the row, and the row moves at once and
  stays there. The server keeps the whole order, so objectives a filter hides
  keep their place. `goals.place` and `goals.placeKeyResult` put one row after
  another, or first.
  
  Deleting an objective from the list now offers Undo for six seconds, like
  removing a key result.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2230f4a`](https://github.com/open-okr/open-okr/commit/2230f4a6dee8a94745a3b72a9edfdfb28003b458) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - One read for a cycle's OKRs, and edits that never overwrite somebody else's.
  
  `goals.tree` returns a cycle's objectives with their key results, their
  owners, their alignment and the dependencies between them, in one call. A
  parent outside what it returns, such as the annual objective a quarter's
  objectives hang under, comes back as read-only context. `scope: "mine"`
  narrows it to what the reader champions, reviews or owns a key result under.
  
  `goals.patch` and `goals.patchKeyResult` change a few fields at once. Each
  sends the values it read beside the values it sets. If somebody changed one
  of those fields in the meantime, nothing is saved and the call is refused as
  a `conflict`, which the REST surface answers with 409 and the values stored
  now, who changed them and when. A field the caller is not changing, or a
  progress figure recomputed underneath it, never causes a conflict. The target
  and the current value keep their own actions.

- [#109](https://github.com/open-okr/open-okr/pull/109) [`3bc8548`](https://github.com/open-okr/open-okr/commit/3bc85482a6d238874d1f3f7b90f00e6aee15859e) Thanks [@agungksidik](https://github.com/agungksidik)! - OKRs can now be written on the screen where they are read.
  
  The goals screen listed objectives and refused to create one. The empty state
  pointed at the cycle screen, the cycle screen's form refused while the planning
  phases were incomplete, and a key result could only be added on the drafting
  surface. Four steps to reach a form that might then say no.
  
  The set is now editable in place. An objective's title and a key result's title
  are fields rather than text: click, type, press Enter. Add objective sits under
  the set and Add key result under each objective's measures, and neither writes
  anything until a title is typed, so a mis-click leaves nothing behind. Hover a
  row, or reach it with the keyboard, and the open and delete controls are there.
  
  A value typed into the table is recorded as history by the same action a
  check-in uses, so the progress beside it moves and the history behind it has no
  hole where somebody used the quicker door.
  
  Three things deliberately did not move. Health is shown and never set: it is
  derived from the check-ins and the confidence, and a second place to type it
  would be a second opinion. Publishing still happens on the review screen, with
  its gates. An objective added here is a draft, and the quality checks judge it
  the moment it is saved rather than refusing it on the way in.
  
  Two further views of the same cycle. Diagram draws the cycle, its objectives
  and their key results as a tree of cards that pans and zooms. Tree is the
  previous table, which is the only one of the three that indents by the
  alignment parent.
  
  The cycle on screen is chosen from a searchable picker beside the title rather
  than from a row of chips that gained one every quarter, and a cycle can be
  created from it. That creates the period's frame; the phases and their gates
  are still set up on the cycle screen.
  
  One new action, `goals.removeKeyResult`, which takes a measure off a goal. It
  soft-deletes, so the value history behind it survives for the audit.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`b4118d7`](https://github.com/open-okr/open-okr/commit/b4118d7c182350c759b1e8b89dfc2472a2a596dd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKRs screen, and a sidebar grouped by what it holds.
  
  "Goals" is now "OKRs" in the sidebar and on its screen. The sidebar has an
  OKR block (Cycle, OKRs, KPIs) and a Work block (Initiatives, Board). Sessions
  and Scorecard are now tabs inside Cycle. Check in is a button on the OKRs
  screen, on each goal, and on Review. The command palette still finds all
  three.
  
  The OKRs screen gains scope tabs (All, Mine, My team, Company), a champion
  and a space filter, and a summary line with objectives, key results, average
  progress, how many are at risk and how many are outdated. Every choice is
  kept in the address, so a link opens the same view.
  
  Choosing a cycle from the OKRs screen's cycle picker now opens it. Its links
  had carried no cycle since the picker arrived.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`4ec4ef0`](https://github.com/open-okr/open-okr/commit/4ec4ef029d7db482e9a8306464173ca60674d14e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The progress signal knows the date (METHOD.md §3.7). By default it compares a
  goal's progress with the progress expected for the day of its cycle: on pace
  is green, more than 10 points behind is amber, more than 25 behind is red, so
  a goal is no longer red just because the quarter is young. A workspace may
  choose the absolute signal instead, which reads 75% and 50% as before. The
  trend forecast now waits for four values and is drawn only for metric key
  results (§3.6).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2849172`](https://github.com/open-okr/open-okr/commit/2849172b724f596d4f0b035a0fcca30371db7cc7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every workspace now has a practice profile and practice settings, readable
  and changeable through the API and the `okr` command line.
  
  METHOD.md §12 lists the choices an organisation makes about how it runs OKRs:
  who may write and when, whether planning phases bind, how hard each quality
  check and publish gate is, whether goals need a reviewer, which levels and
  kinds of key result it uses, and how the quarterly review and close behave.
  Five profiles set them as a group: Recommended, Google-style, Radical Focus,
  Lightweight and Governed.
  
  Three new actions: `practice.read`, which any member may call, and
  `practice.update` and `practice.applyProfile`, which need full access and are
  recorded in the audit log. Every workspace starts on Recommended with nothing
  changed, and a migration adds the two columns that hold the choice.
  
  Nothing in the product follows these settings yet, so this release behaves
  exactly as the last one did. The settings screen and the behaviour arrive with
  the rest of 0.2.0.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`f713518`](https://github.com/open-okr/open-okr/commit/f7135183dee9bab37161a523a84a765b42de6087) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An admin can choose how the workspace runs its OKRs from the browser.
  
  Admin, Practice lists the five profiles: Recommended, Google-style, Radical
  Focus, Lightweight and Governed. Choosing one shows what it would change
  before anything is written, and what the workspace changed itself, which is
  kept. Below it, every practice setting sits on its group's card with its own
  save: who may write and when, phase enforcement, the model, each quality
  check and publish gate, levels in use, scoring, the rhythm, the review and
  KPIs. A setting the workspace changed is marked, with the profile's own value
  beside it, and "Reset to profile" puts a card back.
  
  Choosing a profile now also sets the numbers it carries. Lightweight makes
  check-ins fortnightly and Radical Focus caps objectives at one per team, and
  switching away puts them back, unless the workspace had changed them itself.
  `practice.applyProfile` returns the thresholds it changed and the ones it
  kept, and `practice.read` returns each option's words as METHOD.md §12.1
  writes them.
  
  Strict mode is now the one switch that makes every quality check refuse
  rather than coach. "Coach strictness" has left the rhythm card, and a data
  change turns strict mode on for every workspace that had set it to strict. A
  space's own strictness is unchanged.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`f23b611`](https://github.com/open-okr/open-okr/commit/f23b6110023f1af56a3733fdbcd6a47c71353421) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A KPI under a recovery objective now shows its real band, with "recovering"
  beside it, never instead of it (METHOD.md §6.4). The grid, the KPI page, the
  recovery board and the driver trees all read the band, and the recovery's own
  progress sits next to the reading rather than a projected "displayed health".
  The board keeps a KPI on it for as long as its recovery is open, whatever its
  band. `kpis.grid`, `kpis.detail`, `kpis.recoveryBoard` and the tree reads add
  `recovering`, the stored state is never `recovering` any more, and existing
  rows are rewritten to their band. Driver tree links say whether a KPI is part
  of its parent's formula or believed to move it.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`31c92c6`](https://github.com/open-okr/open-okr/commit/31c92c69b8ee136e877949cd26f2f6fabb21a320) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A drafted recovery OKR now passes the product's own checks (METHOD.md §6.5).
  It is committed; its objective names what the KPI protects with no number in
  it ("Operating margin back where the business can rely on it"), and its
  description names the KPI and leaves the why to its owner. The first key
  result is the KPI itself, from its reading to its healthy boundary, and reads
  the KPI. Then come up to three leading drivers that are below their own
  targets and have an owner; a driver already at or past its target is skipped,
  which removes the key result that asked a number to go the wrong way. The
  "define the first leading driver to move" placeholder is gone. The coach now
  proposes a recovery at once when a KPI falls from healthy to unhealthy in one
  period, and after two unhealthy periods otherwise. `kpis.recoveryDraft` adds
  `description`, `kind` and each key result's `kpiBacked`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`5373fd8`](https://github.com/open-okr/open-okr/commit/5373fd8424de6e82b28bd4fde0d19038f7091190) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - **0.2.0: the practice becomes yours to adapt.** OpenOKR still ships one OKR
  method, METHOD.md, and now ships it as defaults rather than as locks. Every
  rule says how strongly it applies, every workspace starts on the
  Recommended profile, and an administrator adapts it in Admin, Practice
  (METHOD.md §12).
  
  What an upgraded workspace will notice, each described in its own entry
  below:
  
  - Anybody can write an objective or a key result at any time; the planning
    phases guide rather than refuse.
  - Only structural defects block publishing: gates 1 and 2 block, gates 3
    to 5 warn, gate 6 is off. The quality checks coach rather than refuse.
  - Committed and aspirational objectives, and metric, maintain, milestone
    and baseline key results. Existing objectives are aspirational and
    existing key results metrics, or maintains where their direction said so.
  - A reviewer per goal is optional.
  - Additions, stops and eased targets mid-cycle are recorded with their
    reasons, and the close reads them.
  - "At risk" is the label for caution, health reads the pace of the cycle,
    and a check-in that disagrees with the data is flagged.
  - Scores can be adjusted with a reason, and a closed cycle keeps the rules
    it was graded under.
  - A space can set its own check-in frequency and holidays, and a member on
    leave has a stand-in.
  - The quarterly review is 90 minutes in four acts, about two weeks before
    the end, with five close decisions; a kept objective arrives in the next
    cycle as a draft.
  - Nudges say the coach's line for the situation, in METHOD.md's words.
  
  **The way back is the Governed profile**, which binds the phases, blocks on
  gates 1 to 5 and requires a reviewer, among the rest of 0.1's strictness.
  Choose it in Admin, Practice.
  
  **Upgrading.** `./openokr upgrade` as usual, then run the data changes once
  (`pnpm db:change`). The upgrade runbook's "0.1 to 0.2" section,
  docs/runbooks/upgrade.md, has the whole list.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`5512a25`](https://github.com/open-okr/open-okr/commit/5512a2547be27e5f3a625e22cb7bbfb3503c4ae7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review is ninety minutes in four acts, Open, Review, Retro and
  Reset (METHOD.md §8). Scoring has twenty minutes, narratives twelve, the team
  retro ten and the management retro eight, so the review fits what it asks a
  room to do. Stage minutes stay defaults a workspace can change.
  
  Booking a cycle now puts the review about two weeks before the cycle ends,
  at the review preparation lead, so there is time to act on what it decides;
  a review already booked at the close still counts as booked.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`7a8d6ed`](https://github.com/open-okr/open-okr/commit/7a8d6ed3910286d2a53c96cf57b0c7b95b1432aa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review can be held as two sessions (METHOD.md §8). With
  "Quarterly review format" set to "Review and retrospective separately",
  booking a quarter books the review, stages 1 to 4, and two working days later
  the retrospective, stages 5 to 11. The retrospective reads the scores its
  review recorded, so its root causes, diagnostic, close decisions and minutes
  are the same as in one session. Each session's rail shows its own stages and
  still counts them out of eleven.
  
  `sessions.read` returns `reviewPart` and `reviewSessionId` (migration 0133).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`02e86cf`](https://github.com/open-okr/open-okr/commit/02e86cf21d3f8cc8a2cdeb2d030aaa36d2b1f3ea) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A goal no longer has to name a reviewer.
  
  The reviewer is now a practice setting: off, optional (the default) or
  required. A goal without a reviewer owes no acknowledgement on its
  check-ins, and no escalation ladder names one. With reviewers off, every
  existing reviewer stays on their goals and is simply not asked to
  acknowledge. With reviewers required, creating a goal without one, or taking
  one off, is refused with the reason, from the screen, the API and the
  command line alike.
  
  The drafting form offers "No reviewer" after the members, and the goal page
  can take a reviewer off ("Nobody"). Taking a reviewer off clears the
  acknowledgements they still owed. `goals.read` and `goals.list` return
  `reviewer: null` for a goal without one, and `goals.reassignRole` accepts
  `memberId: null` for the reviewer.
  
  A migration drops the database's requirement for a reviewer. Every existing
  goal keeps the one it has.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`46a1d76`](https://github.com/open-okr/open-okr/commit/46a1d763f3929c90475e460d57f44e3483dd5295) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The quarterly review's scoring and root causes follow METHOD.md §8.3 and §8.4.
  Scoring cannot close while a committed key result is below 1.0 with no
  explanation; the refusal names each one. Root causes are asked of every
  aspirational key result below 0.6 and every committed one below 1.0, where
  every key result used to be held to 0.6. A ninth cause, "Other, described in
  a line", is named with its line, and a second cause can be named beside the
  first. Where a workspace makes root causes optional, the stage says so. The
  minutes count key results below their own threshold.
  
  `sessions.setRootCause` takes `secondaryCauseKey`, and `sessions.rootCauses`
  returns `thresholds`, each row's `kind` and second cause, and `required`
  (migration 0134).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`9d04c38`](https://github.com/open-okr/open-okr/commit/9d04c38eb156798859c981eec79ea8d7e46500fa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The method's rules now read each objective's kind. KR-6 judges only the
  aspirational key results; publish gate 5 and the cycle screen's capacity panel
  hold back only committed work left at "exceeds", and an initiative counts as
  committed when it serves a committed objective; the "too safe" nudges at
  drafting and at the close leave committed key results out. The quarterly
  review's scoring stage marks committed key results, asks a committed miss for
  its explanation and little progress for its root cause, shows how many
  committed key results were met, gives its verdict over the aspirational ones,
  and says when the aspirational targets were too safe. The cycle archive's
  verdict reads the aspirational key results too. `sessions.scoringStatus` and
  `initiatives.capacity` gain the fields that carry this.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`266b234`](https://github.com/open-okr/open-okr/commit/266b23425109f0bcff5a483000f3e283054764bb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The scorecard reads each closed cycle under the rules it was graded with
  (METHOD.md §12): every row shows the bands it was graded on and colours its
  result by them, and a new section lists what moved in each cycle, each
  adjusted score beside its computed one, each eased target beside its
  original, how many OKRs were added mid-cycle, and each change of kind with its
  reason. `cycles.scorecard` answers `bands`, `resultBand` and `moved` per
  cycle, and no longer lists a deleted cycle.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`0bffead`](https://github.com/open-okr/open-okr/commit/0bffead0a8dac8fa429af332f5b1b1a7c40d5a96) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A space can mark its holidays (METHOD.md §7.4). The space home lists them and
  lets whoever manages the space add or remove one. No check-in is due in a
  holiday: a goal that would have been due moves on to the period after it, on
  the same weekday, including goals already open when the holiday is marked. A
  check-in or commitment nudge about the space on a holiday is recorded and not
  sent, with the reason "holiday". The streak does not break across a holiday,
  and booking a cycle's sessions leaves holiday weeks out.
  
  A check-in period counts as a holiday when its last working day is inside a
  marked span. `spaces.setHolidays` writes the list and `spaces.holidays` reads
  it (migration 0131).

- [#110](https://github.com/open-okr/open-okr/pull/110) [`fe540d2`](https://github.com/open-okr/open-okr/commit/fe540d2beede8d9ea51d61faa2fb5e8865488bca) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stage ten of the quarterly review, Learnings, no longer drafts the next
  cycle (METHOD.md §8.10: hold the review before drafting). The draft form
  and the assist that proposed drafts from the carried learnings are gone;
  a line under the learning composer says an idea for the next cycle is a
  learning marked to carry, which reaches the next cycle's issue list, and
  kept or modified objectives reach its Phase 4 as drafts on their own.
  Drafts written before still show, read-only, and in the minutes.
  
  `sessions.draftNextCycle` and `sessions.proposeFromLearnings` are
  deprecated and will be removed in 0.3, with the `next_cycle_drafts`
  table.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`f2d3100`](https://github.com/open-okr/open-okr/commit/f2d3100407ab47dce2b938569852e86760e2a3c9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective that no longer matters can be stopped (METHOD.md §2.9). The OKR
  list's row has a Stop control that asks, in place, why it no longer matters;
  the objective closes as abandoned with that one line as its account, owes no
  further check-in, and a toast offers Undo, which reopens it. `goals.stop`
  does the same from the API and the command line, and refuses a stop with no
  reason. Until the abandoned outcome arrives, a stopped objective reads missed.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`55ccd3c`](https://github.com/open-okr/open-okr/commit/55ccd3ceeb1e8a67b9b39f8918e99399c091dde6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The alignment studio is now the OKRs screen's diagram. Its health and review panel sits beside the canvas, linking two objectives into a dependency is on the diagram's toolbar, and a dependency is taken apart from the drawer's alignment tab. Old links to the studio open the diagram of the same cycle.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`61cf764`](https://github.com/open-okr/open-okr/commit/61cf7647efa144575057a3958c49b63c842273e3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A target change is kept on record, and easing one asks why.
  
  Every change to a key result's target is now recorded with who made it, the
  old and new values, and whether it eased the target, which means moving it
  toward its baseline. Easing a target needs a written reason unless the
  workspace made the reason optional in its practice settings. Making a target
  harder never needs one. The rule applies the same way through the new
  `goals.changeTarget`, through `goals.updateKeyResult` (which takes
  `targetReason`), from the API and from the command line. An import is never
  refused. `goals.targetHistory` lists the changes.
  
  A key result removed on its own now appears in Admin, Deleted items, with
  who removed it, and Restore brings it back with its value history through
  `goals.restoreKeyResult`. One deleted along with its objective still comes
  back when the objective is restored.
  
  A migration adds the `key_result_target_changes` table.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`304c8f9`](https://github.com/open-okr/open-okr/commit/304c8f93a031619eebc16ea722eec4c241a1a99d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A target now moves under one rule all cycle, and the once-a-cycle calibration
  is retired (METHOD.md §2.9, §7.6). Phase 6 states the rule rather than
  offering a calibration form, and `workflow.calibrate` is removed from the API,
  the command line and the agent tools; a calibration recorded before still
  shows, as history. The quarterly review's scoring stage now shows, beside a
  key result whose target moved, the target it began the cycle with and the
  reason it was eased, and `sessions.scoringStatus` answers both as
  `originalTarget` and `easedBecause`.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`c1a6de2`](https://github.com/open-okr/open-okr/commit/c1a6de29f2e94f377df8a2a60cddc18f3151b184) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The KPI form now sets how a KPI is judged (METHOD.md §6.2, §6.4): its target
  type, and green and red values or a green band for a range. Without them it
  says what the ratio to target does not suit: uptime, ratings, NPS, or anything
  that can go negative. The KPI page gains a "How it is judged" block to change
  the type, the thresholds, the owner and the tier afterwards.
  
  A KPI can now name one person who owns it, separately from where it lives.
  That person hears when it leaves its corridor; a KPI with nobody named keeps
  the old recipients. The form names whoever adds the KPI, a KPI on a member's
  own list is owned by that member, and `kpis.create` and `kpis.update` take
  `ownerMemberId`. The tier is optional: `kpis.create` leaves it empty unless one
  is given, and the reads return null for a KPI without one.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`64ab134`](https://github.com/open-okr/open-okr/commit/64ab134a476c1cf850fb95eb5c762e1730379f52) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The monthly review has a fifth panel, "Continue, update, start or stop"
  (METHOD.md §7.5). It lists what was started mid-cycle, which key results had
  their target updated once the plan was published, with the value each
  replaced, and which objectives were stopped, with their reason. An objective
  can be stopped from the review itself: it closes as abandoned with a line on
  why, exactly as it does from its own page.
  
  `sessions.monthlyRecord` returns `stops` and `updates` beside `additions`.
  Nothing new is stored.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`d3c6b4f`](https://github.com/open-okr/open-okr/commit/d3c6b4f8bf0ab57c2902934fa50c6d0b023302cf) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An unhealthy KPI now asks for a decision (METHOD.md §6.5). Its card on the
  recovery board offers three: fix it now, as a task with an owner, a date and a
  space; add a key result for it to an open objective in the current cycle, or
  name one that already answers it; or launch a recovery OKR, with the draft
  shown first. Once answered, the card shows the answer until the task is done
  or the objective closes, and then asks again if the KPI is still unhealthy.
  
  A new action, `kpis.recordResponse`, records which task or key result answers a
  KPI (migration 0127), and `kpis.recoveryBoard` returns it with each card's space
  and named owner. Answering a KPI another way settles a pending proposed
  recovery for it, and the coach proposes none while that answer is open. A
  proposed recovery in the review inbox links to the other two responses.
  
  The practice setting "Unhealthy KPI response" now takes effect: "Draft a
  recovery OKR at once" has the coach propose on the first unhealthy period.

- [#109](https://github.com/open-okr/open-okr/pull/109) [`2f59dd5`](https://github.com/open-okr/open-okr/commit/2f59dd5ead44863b1d186e18999592cf821c1551) Thanks [@agungksidik](https://github.com/agungksidik)! - Who may edit an objective now comes from a role, not from a space.
  
  A workspace has roles, and a role is a level per domain: objectives, KPIs,
  initiatives, tasks, comments, spaces and the workspace itself, each at view,
  comment, edit or manage. Four arrive with every workspace. Owner and Admin can
  do everything, Member edits the work and comments, Viewer reads. An
  administrator can change any of them except Owner, and can add their own.
  
  Before this, who could edit an objective was decided by membership of the space
  that owned it. That rule could only be stated by reading the binding table, it
  could only be changed by moving people between spaces, and it had no screen.
  
  **A role raises access and never lowers it.** A champion still holds their own
  grant on their own objective, and no role takes it away. That is the same rule
  two overlapping grants have always followed, and it is why this release changes
  nothing for anybody: every member keeps what they had, and gains whatever their
  role adds.
  
  Existing workspaces are given the four roles and their members a role each: the
  oldest member becomes Owner, anybody managing or coordinating a space becomes
  Admin, everybody else becomes Member. A guest keeps no role at all, because a
  guest was invited into one space and a workspace-wide role would hand them the
  workspace.
  
  The method is untouched. The phase gate before drafting and the six publish
  gates are exactly where they were.

### Patch Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`214ffc7`](https://github.com/open-okr/open-okr/commit/214ffc717c27e4b123c2090a7ff0015f838caa36) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The demo shows what 0.2.0 ships. Its current quarter holds a milestone key
  result beside the metrics, Amara's agreed definition of a 90-day renewal,
  alongside its committed and aspirational objectives. Its finished quarter
  has an objective started in week three, which the scorecard counts among
  what moved and whose check-ins begin that week. The user guide describes
  writing and changing OKRs, the kinds, the three responses to an unhealthy
  KPI and the quarterly review as 0.2.0 has them.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`55ccd3c`](https://github.com/open-okr/open-okr/commit/55ccd3ceeb1e8a67b9b39f8918e99399c091dde6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The OKR drawer underlines the tab that is open, which it did not do before.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1aaf715`](https://github.com/open-okr/open-okr/commit/1aaf715b768d646ce6a0c3fce52ad0f763651dab) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now closes the year. 2028's planning opens in
  November and its offsite replaces the achieved strategy; the annual review
  of 2027 runs before 2028 is drafted, grades the annual objectives on their
  latest values with A4's eased target beside its original, and closes the
  year into 2028, whose annual set publishes in December. Q4 is graded,
  reviewed and closed with the margin recovery achieved, and Q1 2028's
  company set is drafted from what was kept and published.
  
  A KPI's recovery now follows its objective across a cycle's close: kept,
  the recovery continues in the next cycle's draft; closed as achieved,
  abandoned or deferred, it ends and the KPI leaves the recovery board.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`1766c7c`](https://github.com/open-okr/open-okr/commit/1766c7c2eb98858dface92e91495522949dcd27f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` builds the Northwind year: the scenario in
  `docs/scenarios/northwind-year` placed on the real calendar, with every
  event dated on or before today written and nothing after it. Each date
  keeps its distance from its quarter's first Monday, so a Monday check-in
  stays a Monday in any year.
  
  This first part writes the year's frame: fourteen people with the days they
  arrive and leave, nine spaces with Support archived and Growth formed on
  their own dates, "Team" in terminology, the year's practice settings
  changes on their dates, eleven KPIs judged by their own thresholds with a
  reading for every month as it is recorded, and the annual frame with its
  four objectives, published. The quarters follow in later parts.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`43b8b6d`](https://github.com/open-okr/open-okr/commit/43b8b6db386387a900195c21f146e5b3547b4944) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now writes the pilot quarter and Q1's plan. The pilot
  runs with Product and Customer Success, checks in every Monday from
  October, takes Tomás's confidence down to 3 in 10 in week five, is reviewed
  with two learnings for Q1's input pack, and closes at 0.55, its scores
  landing in Q1's prior-cycle list. Q1 opens four weeks ahead, ranks four
  issues, revalidates the frame, books its rhythm, publishes the company set
  first and the teams' set on 15 January, with the peer review's rewrites,
  its two objectives turned into initiatives, a deleted duplicate, two
  confirmed dependencies and the capacity cut on record.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`8ff439e`](https://github.com/open-okr/open-okr/commit/8ff439e5cf01c77503d89f387f6218e02d3e758c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now runs Q1 and closes it. Every objective checks in
  weekly from the teams' publication to the week before the review, Marketing
  once on a Wednesday, inside the grace. Tickets per account turns unhealthy
  and C2.3 is added for it on 1 February as the KPI's answer. Two monthly
  reviews each record a decision, a blocker on guided setup is raised and
  resolved, and both milestones are ticked done on their own days. The review
  on 18 March grades every key result, with one adjustment, names the causes,
  reads "results delivered", decides all fourteen objectives and closes Q1
  with eleven drafts in Q2.
  
  A review recorded after its day now reads that day. The diagnostic measures
  the rhythm as of the review's day rather than when it was written up, so the
  check-ins due since are not counted as missed. A decision is dated by its
  session's day. A milestone that an imported check-in marks done is dated by
  that check-in.
  
  The quarterly review in the company space now covers every objective in the
  cycle, so one review can decide them all, as METHOD §8 has it. A team's
  review still covers only its own.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`a0319a9`](https://github.com/open-okr/open-okr/commit/a0319a96071d699ca29ddd304de190f69b867806) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now runs Q2 to its close. Brightline launches in week
  6; two days later a leadership session starts C5, stops C4, moves CS2 and
  M1, makes C2 aspirational and eases S2.1, each with its reason and its day.
  Ben leaves and S2.1 moves to Jonas, the questionnaires meet a decision and a
  trust-centre page, and C5.1 finds the win rate C5.4 aims from. The review and
  the retrospective are held two days apart, the diagnostic reads a strategy
  or OKR-quality problem at 0.59 with the rhythm kept, and Q3's revalidation
  eases A4's win rate and revises the not-doing list.
  
  `sessions.create` takes a `part`, so a review held in two sessions can be
  scheduled by hand as booking schedules it. Revising the annual frame keeps
  its strategies, and the objectives aligned to them, when the strategies did
  not change. A stopped objective's key results no longer hold up a cycle's
  close, and the scorecard shows an eased target beside the target the plan
  published with rather than a draft's.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`330dac8`](https://github.com/open-okr/open-okr/commit/330dac8c9f5cbbc51c42d5e2a88ce99db9a2dd03) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now plans Q2 and runs it to its first monthly review.
  The eleven objectives Q1 kept or modified come back as Q2's drafts, each key
  result starting where Q1 left it, and are redrafted: retargeted, given Q2's
  due dates and capacity verdicts, aligned again, and joined by four new
  objectives. The company set publishes on 29 March and the teams' on
  15 April, past OBJ-1 with the override reason on record. Engineering's third
  objective becomes an initiative, Yuki follows Product's objective, and
  Customer Success's dependency on Product is escalated and confirmed. The
  company checks in from week 1, the teams from week 3, and the May review
  gives each company objective a trend.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2299409`](https://github.com/open-okr/open-okr/commit/229940932ba8624e2e81a45cd273370084c8f717) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now runs Q3 to its close. Product marks two holiday
  weeks and checks in nothing in them, Amara stands in for Sara and Leo for
  Mei, Support merges into Customer Success with SU1 moved first, and the
  Growth team starts G1 with a baseline and sets its target once it is found.
  F3's milestones and the SOC 2 report land on their days, and the review and
  retrospective, held apart, grade 0.66 with seven of eleven commitments met
  and read results delivered with the holiday weeks left out.
  
  A retrospective scheduled by hand now names the review scheduled before it,
  rather than a review booked later for the same cycle.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`86ea55e`](https://github.com/open-okr/open-okr/commit/86ea55e61c0df2126f18bdf23a1203accc02c8b7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now plans Q3 and launches the margin recovery. Q2's
  kept and modified objectives are redrafted for Q3 beside the deferred
  expansion on Phase 2's list, C2 is committed again, and the company step
  publishes on 28 June. On 6 July C6 is launched from the operating margin
  KPI, which has read unhealthy for two months: committed, at company level,
  its first key result the KPI itself from 7.6% to 13.5%, with the renewal
  discount in place of two drivers other objectives already own, and the
  expansion KPI answered by C6.2. The teams add S3 and F3 and publish on
  14 July, and Sales checks in every two weeks.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2df3862`](https://github.com/open-okr/open-okr/commit/2df386225b3c25704dffe531e743eca74cdc0d72) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now plans Q4 and runs it to December. Expansion comes
  back first on the issue list as C8, CS1 rises to company level as C7 for
  renewal season, and C2 becomes Customer Success's CS3; both steps publish.
  Mei returns and takes E1 back, the failover outage of 3 December turns
  uptime unhealthy and is answered with a task rather than a recovery, and
  November's margin reads healthy with the recovery still open.
  
  A company objective can now be moved into a space, where it becomes that
  space's objective, as a modified objective carried to the team that will
  run it next. A person's objective still cannot.

- [#110](https://github.com/open-okr/open-okr/pull/110) [`da29c34`](https://github.com/open-okr/open-okr/commit/da29c3482e18935aff91ff16f82c9a44fd4c5089) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The roles screen lists its members by name, so a member's row stays where it was after their role changes rather than jumping to the end of the list.

- [#116](https://github.com/open-okr/open-okr/pull/116) [`9a7d66c`](https://github.com/open-okr/open-okr/commit/9a7d66c7f39f3394630e4e33351f2379af76eb73) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A screen reader now hears what the rich text editor is for.
  
  The editor on a document and the bio on a profile were announced as a blank
  text field. A document's editor is now named by the document's title, and the
  bio by "Bio". Both say they take more than one line.
- Updated dependencies [[`fecd1c1`](https://github.com/open-okr/open-okr/commit/fecd1c18556e938627c4f5094b22a751297aedca), [`bf256ef`](https://github.com/open-okr/open-okr/commit/bf256eff36f8e8b601559bc381c624b2fa2ad9eb), [`fa5b9d2`](https://github.com/open-okr/open-okr/commit/fa5b9d2d03e12d93b22014facd8adb3d5de4d1d7), [`214ffc7`](https://github.com/open-okr/open-okr/commit/214ffc717c27e4b123c2090a7ff0015f838caa36), [`a3bf087`](https://github.com/open-okr/open-okr/commit/a3bf0873f72572a82a51b3caf73977f21b3729d0), [`1aaf715`](https://github.com/open-okr/open-okr/commit/1aaf715b768d646ce6a0c3fce52ad0f763651dab), [`1766c7c`](https://github.com/open-okr/open-okr/commit/1766c7c2eb98858dface92e91495522949dcd27f), [`43b8b6d`](https://github.com/open-okr/open-okr/commit/43b8b6db386387a900195c21f146e5b3547b4944), [`8ff439e`](https://github.com/open-okr/open-okr/commit/8ff439e5cf01c77503d89f387f6218e02d3e758c), [`a0319a9`](https://github.com/open-okr/open-okr/commit/a0319a96071d699ca29ddd304de190f69b867806), [`330dac8`](https://github.com/open-okr/open-okr/commit/330dac8c9f5cbbc51c42d5e2a88ce99db9a2dd03), [`2299409`](https://github.com/open-okr/open-okr/commit/229940932ba8624e2e81a45cd273370084c8f717), [`86ea55e`](https://github.com/open-okr/open-okr/commit/86ea55e61c0df2126f18bdf23a1203accc02c8b7), [`2df3862`](https://github.com/open-okr/open-okr/commit/2df386225b3c25704dffe531e743eca74cdc0d72), [`fe540d2`](https://github.com/open-okr/open-okr/commit/fe540d2beede8d9ea51d61faa2fb5e8865488bca)]:
  - @openokr/core@0.2.0
  - @openokr/method@0.2.0
  - @openokr/agents@0.2.0
  - @openokr/ui@0.2.0
  - @openokr/adapters@0.2.0
  - @openokr/config@0.2.0

## 0.1.2

### Patch Changes

- [#103](https://github.com/open-okr/open-okr/pull/103) [`9ea1aee`](https://github.com/open-okr/open-okr/commit/9ea1aeed09f38f5ddab91dcdf366215379a2d7de) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - 0.1.1 was tagged but never published either, so this is the first release of
  OpenOKR you can install. Everything listed under
  [0.1.1](https://github.com/open-okr/open-okr/blob/main/apps/web/CHANGELOG.md#011)
  and
  [0.1.0](https://github.com/open-okr/open-okr/blob/main/apps/web/CHANGELOG.md#010)
  in the changelog is in it.
  
  Before it publishes anything, the release run boots the Compose target from
  nothing and checks it. That check read the logs of a stack named `openokr`,
  while the release run had started its stack under another name. It found no
  log and reported that migrations had not run, when they had.
  
  `deploy/docker/smoke-test.sh` now checks whichever stack `./openokr up`
  started: the one `COMPOSE_PROJECT_NAME` names when it is set, and `openokr`
  otherwise. If you run the smoke test yourself under a project name of your
  own, it now tests that stack rather than one that is not there.
- Updated dependencies []:
  - @openokr/adapters@0.1.2
  - @openokr/agents@0.1.2
  - @openokr/config@0.1.2
  - @openokr/core@0.1.2
  - @openokr/method@0.1.2
  - @openokr/ui@0.1.2

## 0.1.1

### Patch Changes

- This is the first release of OpenOKR you can install. 0.1.0 was tagged but
  never published.
  
  The release run checks every test against the tagged commit before it builds
  anything. For 0.1.0, one test planned a cycle in November 2026. On 1 October
  2026 that quarter became the current one, which every workspace already holds,
  so the test failed and nothing after it ran. No image, Helm chart or release
  page exists for 0.1.0, so there is nothing to upgrade from. The test now plans
  its cycle two quarters ahead of the day it runs.
  
  Everything 0.1.0 was meant to ship is in this release. Those changes are listed
  under 0.1.0 in
  [the changelog](https://github.com/open-okr/open-okr/blob/main/apps/web/CHANGELOG.md#010).

- [#100](https://github.com/open-okr/open-okr/pull/100) [`0970ab1`](https://github.com/open-okr/open-okr/commit/0970ab10d3d7dabfcb892ceddf4d887bc52e9a1d) Thanks [@agungksidik](https://github.com/agungksidik)! - One scrollbar on a long screen, not two.
  
  Tailwind's `sr-only` is `position: absolute`, and an absolutely positioned box
  with no positioned ancestor resolves against the initial containing block. Its
  scrollable overflow then lands on the document rather than on the pane it sits
  in.
  
  The cycle drafting phase carries one `sr-only` label per form field, a few
  hundred rows down, so the browser drew a document scrollbar beside the one the
  content pane already had. The outer one moved nothing. Measured at 1440x900 on
  `/cycle?phase=4`: `html.scrollHeight` 6151px against a `body` of 900px.
  
  The content pane is now the containing block, so that overflow stays inside the
  pane that owns it. Every screen keeps its own single scrollbar.
- Updated dependencies []:
  - @openokr/adapters@0.1.1
  - @openokr/agents@0.1.1
  - @openokr/config@0.1.1
  - @openokr/core@0.1.1
  - @openokr/method@0.1.1
  - @openokr/ui@0.1.1

## 0.1.0

### Minor Changes

- [#92](https://github.com/open-okr/open-okr/pull/92) [`62e5d9e`](https://github.com/open-okr/open-okr/commit/62e5d9ea652a7e10a1948f7a5b896ee12af9843f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace's brand colour and its own words for the method's terms now reach
  its screens.
  
  Both were saved on the admin screens and read by nothing. The branding card
  said a saved colour was "in force across this workspace" while every screen
  stayed indigo, and a workspace that renamed "Space" to "Team" still read
  "Spaces" everywhere.
  
  **The brand colour** becomes the buttons, links, progress bars and focus rings
  on every screen of the workspace, in light and dark, without a rebuild. Each
  shade is weighted so its text stays readable at WCAG AA: a colour too light to
  carry white text is darkened for buttons, and the card names the shade in
  force. Red, amber and green are refused, on the card and through the API,
  because they mean off track, at risk and on track; the card says so in words
  instead of appearing to save. A status colour stored before this release is
  not applied, and the card says that too. The sign-in page and emails do not
  carry the colour.
  
  **A renamed term** shows in the sidebar and in the main screens' headings,
  create buttons, counts and empty states: the Spaces, KPIs and Cycles pages,
  drafting's Add objective and Add key result, the goal page's key results,
  search and inbox labels, and the champion, reviewer, sponsor and facilitator
  fields. A rename is the organisation's own word, so it reads the same in
  English and Bahasa Melayu; a term nobody renamed reads in each person's own
  language. Rule names, coaching messages, longer explanatory sentences, emails
  and chat messages keep the method's words.
  
  Two English headings changed wording so they can hold any term: "Add a KPI"
  is now "New KPI" and "Create a space" is now "New space".

- [#87](https://github.com/open-okr/open-okr/pull/87) [`5d03240`](https://github.com/open-okr/open-okr/commit/5d032405c58639f57bc76cf7171e635f88dccb08) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An administrator can make another member an administrator, and step down.
  
  Until now only the person who created the workspace could ever have full
  access: invitations grant standard access at most, and nothing on screen or
  in the API could change it. A workspace whose founder left had no
  administrator. Each person's profile now has "Make administrator" and "Remove
  as administrator" for administrators to use. The last administrator cannot
  step down, and is told to hand over first. Agents and guests cannot be made
  administrators. New API action: `people.setAdministrator`.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`2aefe9c`](https://github.com/open-okr/open-okr/commit/2aefe9c9d5e2b68e48a11870f80d390e8aaaeb70) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A local AI agent can connect with a token, every public door is rate limited,
  and a token can no longer administer tokens.
  
  An agent that cannot open a browser, such as a coding agent in a terminal or a
  desktop assistant set up from a file, had no way to reach the agent endpoint:
  it only accepted tokens from the browser consent flow. On **Account, then API
  tokens**, a token can now be made for **An AI agent**. It is shown once, already
  inside a configuration the agent can read, and the agent sends it as a bearer
  token to `/api/mcp`. It carries your own access narrowed by the scopes you
  choose, exactly like an agent you approve in the browser, and it works at the
  agent endpoint and nowhere else. A REST token is refused there and told which
  kind to make. The tokens list now says which kind each token is.
  
  The agent endpoint, OAuth client registration, the OAuth token endpoint and
  SCIM directory sync are now rate limited, as the REST surface already was. A
  refusal is a 429 with `Retry-After`, in each protocol's own error shape. The
  REST surface and the device login now send `Retry-After` too.
  
  | Door | Counted per | Limit |
  |---|---|---|
  | `/api/mcp` | Approved agent, or agent token | 600 a minute |
  | `/api/mcp/register` | Caller address | 10 a minute |
  | `/api/mcp/token` | Caller address | 600 a minute |
  | `/api/scim/v2` | Directory token | 600 a minute |
  
  The caller address is the one the sign-in lockout already counts: a single
  address in `X-Forwarded-For` or `X-Real-IP`, as the shipped proxy writes it.
  The device login used to trust the first entry of a forwarded chain, which the
  caller can write, and now does not.
  
  **Behaviour change.** Minting a token, revoking one and approving a terminal
  now work only in the browser, signed in. A call to `tokens.create`,
  `tokens.revoke` or `tokens.approveDevice` through the REST surface, the agent
  endpoint or chat is refused, whatever the token's scopes. Before this, a token
  with write scope could mint itself one with destructive scope.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`17d147a`](https://github.com/open-okr/open-okr/commit/17d147a98049de07eff9e74ed23c5a8029335c16) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Coach and the Champion read only what they are bound to, and an agent in
  sandbox mode no longer changes anything.
  
  Both agents were given access to named spaces and never to the whole
  workspace, and then read every goal, KPI, blocker and session regardless. The
  Coach sent the titles it read to the AI provider. They now read through their
  own access, the same way a person does. So that nothing drops out of their
  sight, both are also given access, by name, to every company goal, individual
  goal and KPI that belongs to no space, as each is created. `pnpm db:change`
  does the same for the ones that already exist, and gives each such KPI the
  access record it has never had.
  
  Sandbox mode was supposed to commit nothing. The two built-in agents ignored
  it and sent their nudges and wrote their proposals anyway. A sandboxed run now
  works everything out, records what it would have done as simulated, and
  changes nothing else. The demonstration instance runs both agents once before
  putting them in sandbox, so its nudges still come from the product.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`1ec5af5`](https://github.com/open-okr/open-okr/commit/1ec5af57cc992b7dde1064edb0913daa00c46431) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An administrator now decides what may leave for an AI provider, and the product
  enforces it on every AI request.
  
  The privacy card on the AI console was three paragraphs of text. Nothing it
  described could be changed, and one paragraph was not true: it said an assist
  sends only the text it drafts from, while the copilot sent the passages it found
  and the search index sent every item's text to be embedded.
  
  The card is now a form with four controls:
  
  - **What may be sent.** Everything a feature needs (as before), assists only,
    or nothing. With assists only, the copilot shows its passages without a
    written answer and nothing is sent to build the search index. With nothing,
    every assist falls back to its manual path and the agents run without
    drafting, as they do with AI off.
  - **Replace email addresses and phone numbers** with a placeholder before a
    request leaves. On by default, including on workspaces upgraded from an
    earlier release. Names are sent as written.
  - **Ask the provider not to keep or train on what is sent.** OpenRouter takes
    this on every request and routes only to providers that do not collect data.
    The card says plainly that Anthropic, OpenAI and Google take no such
    instruction. Off by default.
  - **Hosts an AI request may reach.** Empty allows any provider you enable. A
    request to any other host is refused before it is sent.
  
  None of the four applies to a provider at localhost or at a private network
  address written as numbers, because nothing sent there leaves your network. A
  name such as `ollama` is still governed, since only a name server knows where
  it points; list it if you use the allow-list. When every tier is answered
  locally, the card says so and greys the controls out.
  
  Each request a control refuses or changes is written to the audit trail with
  its host and how many addresses and numbers were replaced. The text itself is
  never recorded. Nothing about how the product decides anything changes: with AI
  off, or with a control withholding a request, every rule, score, gate and nudge
  works exactly as before.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`533dc64`](https://github.com/open-okr/open-okr/commit/533dc6445731b2faf4ddc589771fbb7b7ef0215a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An instance now carries the name its operator gave it, everywhere a person
  sees one.
  
  `OPENOKR_INSTANCE_NAME` and the setup wizard's name field were both stored and
  never read. Every tab, heading, email and chat message said "OpenOKR" whatever
  the instance was called, and the public demo, which sets the variable to
  "OpenOKR demo", said "OpenOKR" on every page.
  
  The name now reaches the browser tab, the sign-in and setup headings, the error
  page shown when the app cannot start, the feed's name for the product acting,
  the chat linking prompt and its reply, password-reset and address-confirmation
  emails, invitations, every nudge and the morning summary, the blocker card, the
  channel test message, the command line's consent screen and connections list,
  the name an AI client shows for the agent endpoint, the title of the live API
  document, and the app name an AI provider's dashboard lists. With nothing set,
  all of them still say "OpenOKR".
  
  The wizard pre-fills the name the instance already has and stores one only
  when you type a different name. It used to pre-fill "OpenOKR" and store
  whatever the field held, which silently replaced the variable for good.
  
  General in admin gains the name on a self-hosted instance. A name saved there
  wins over the variable; clearing the field hands the choice back to it. Every
  rename is recorded on the instance audit chain. Authenticator apps and passkey
  prompts show a new name after the next restart, and the card says so. On a
  managed cloud the name belongs to the operator and the card is not shown.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`beccda2`](https://github.com/open-okr/open-okr/commit/beccda2497580e6aa5c05783eb8bc95ee94a2de5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A workspace archive now moves between instances with its people and its files.
  
  - **A passphrase seals it.** Exporting asks for a passphrase of at least 12
    characters, and any instance given it can import the archive. Archives used
    to be sealed with the exporting instance's own encryption key, so moving
    from the cloud to a self-hosted install would have meant handing over the
    cloud's key. Archives from earlier releases still import on the instance
    that wrote them.
  - **People can claim themselves.** Every member now travels with their email
    address. When that person joins the receiving workspace, they take over
    their member and everything it wrote, instead of getting a second, empty
    membership. The same applies to people a FlowyTeam import brought in.
  - **Files come back.** An import writes every file's bytes back into the
    receiving instance's storage. Before, files arrived as names with nothing
    behind them.
  
  The export card on the admin imports page also works again: it could not seal
  an archive at all, because it was never given what it needed. The archive
  format is now version 2.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`02bc075`](https://github.com/open-okr/open-okr/commit/02bc0758fb4bb090c47d5a2a68801efbe42926b7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The AI assists are on the screens they were built for, and two that were
  promised now exist.
  
  Six assists had been built and nothing in the browser offered them. With a
  provider configured they now appear beside what they help:
  
  - a narration of a KPI's trend, under its chart;
  - a KPI suggested from a sentence, under the add-a-KPI form;
  - a summary of a space's open blockers, above the blocker board;
  - a draft retrospective from a goal's check-ins, in the close form;
  - a prose write-up of a quarterly review, on the minutes screen, which can be
    kept as a draft document on the session;
  - next-cycle objectives proposed from the learnings the room carried forward,
    on the learnings stage of the review.
  
  Two assists the requirements listed are new. A goal's discussion can be
  summarised, with the questions it left open, and a summary that quotes words
  nobody in the thread wrote is refused rather than shown. A key result can be
  broken into a few initiatives with their first tasks, drafted as rows you edit
  and untick before anything is created in the space you choose.
  
  Every draft lands in fields you edit before you save; nothing is written on its
  own. Each assist is hidden when AI is off, when the workspace's privacy
  settings keep assists from the provider, or when an administrator switched that
  assist off on the AI console, where both new assists now have their own switch.
  
  The copilot can now propose a key result for an objective, an initiative behind
  a key result, or a task, as well as an objective. It only offers spaces,
  objectives and key results you may change, and applying a proposal still runs
  as you. A proposal card names the change ("New task") instead of printing the
  action's internal name.
  
  The recovery board now shows what launching a recovery would create, the
  objective and its key results, before you press the button.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`6594cf3`](https://github.com/open-okr/open-okr/commit/6594cf3f91401be64e481f9a6322632dde3551a4) Thanks [@agungksidik](https://github.com/agungksidik)! - The audit trail has a screen, and an isolated network has a guide.
  
  **An administrator can check the chain and take the trail away.** Every
  sensitive action has been recorded since the first release and hash-chained
  since the performance work, and reading either needed a shell on the server.
  Now `/admin/audit` says whether the chain is intact and, when it is not, which
  position broke and why. The export narrows by date, action or target and hands
  over a CSV carrying each row's position and hash, so the file and a later
  verification can be lined up against each other by somebody who was not there.
  
  Taking a copy of who did what is itself recorded, with the filter that was
  used. An auditor reading the file finds the export at the end of it.
  
  Both are administrator actions. The trail names every actor and the payloads
  carry the detail, which is not a thing to hand out in bulk.
  
  **Running with no route to the internet is documented and checked.**
  `docs/runbooks/air-gap.md` says what works with nothing configured, what stays
  off until it has a connection, and how to install from a loaded image. Its
  checklist is not prose: `pnpm check:air-gap` checks each row against the
  source and fails if the guide and the product disagree in either direction.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`13c5a0a`](https://github.com/open-okr/open-okr/commit/13c5a0aa32a1fe1187def568d923ad535de65724) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Bahasa Melayu is a real translation rather than a copy of the English.
  
  About 1,500 of the Malay catalogue's entries were the English text. They are
  now translated, along with about 800 sentences that never reached the
  catalogue at all: text chosen inside a screen's code, messages returned after a
  save, error headings and label lists. Sentences that built English plurals or
  dropped English words into a Malay sentence now pick a whole sentence instead.
  The workspace language setting is a picker rather than a box expecting "ms".
  
  The method's own texts, such as phase names and coaching prompts, stay in
  English. The translation has not yet been reviewed by a native speaker.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`d3984f0`](https://github.com/open-okr/open-okr/commit/d3984f09b866cd84be50f241f68a793f9be8a92e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The board shows who else has it open, there is a board for each initiative
  and each key result, and a card can be moved anywhere with the keyboard.
  
  Each board now shows the faces of the other people looking at it, with their
  names read out to a screen reader. Only people who can read that board are
  shown, and somebody who loses access leaves everybody's board at once. When
  live updates are unavailable the board works as before and shows nobody.
  
  An initiative's page and each key result on a goal's page open their own
  board. A key result's board holds the tasks that name it and the tasks of
  every initiative serving it, the same work its "linked work" count adds up. A
  task added on an initiative's board belongs to that initiative. Asking for the
  board of a space, initiative or key result you cannot see now answers "not
  found" rather than showing an empty board, in the app and in the `tasks.board`
  API, which also says what the board is of.
  
  Each card has a move handle. Press Space or Enter to pick the card up, the
  arrow keys to carry it up and down its column or across to the next one, then
  Space or Enter to put it down, or Escape to put it back. Each step is
  announced. The card is saved once, when it is put down, exactly as a drag
  saves it.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`ac34feb`](https://github.com/open-okr/open-okr/commit/ac34feb2863404447f031d19d13779cd7c57bb5d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Closing a cycle is one act now, and it feeds the next cycle by itself.
  
  The method says that at the close the product hands the next cycle its
  inheritance automatically. It did not. Recording the result was a button on the
  scorecard, handing over to the next cycle was another, and nothing ever marked a
  cycle closed, so a cycle stayed open for good and the next one inherited only
  what somebody remembered to press. The feed-forward button on phase 7 did not
  work at all.
  
  Phase 7 now has **Close the cycle**, and the scorecard offers the same close for
  a cycle that has stopped being current. It waits until every key result is
  scored and the retrospective is written, and lists what is still missing until
  then. Closing records the result on the scorecard, marks the cycle closed and
  feeds the next cycle: every score and each carried item into phase 2, the
  learnings into the phase 1 input pack, and the lowest-scoring process-health
  statement into phase 3.
  
  **The next cycle does not have to exist yet.** The review comes before anybody
  drafts the next cycle, so usually it does not, and when it is created it
  receives the same inheritance then. Phase 7 of a closed cycle shows its result,
  its verdict and what the next cycle received.
  
  **The lowest process-health statement is a phase 3 priority again**, as the
  method's table says, rather than a phase 2 issue. Existing issues written the
  old way are left where they are.
  
  For API clients: `cycles.close` is new. `cycles.feedForward` stays as a re-run,
  and its result reports `processPriority` (the statement, or null) in place of
  the `processHealthIssue` flag. `cycles.snapshot` refuses a closed cycle, whose
  result was fixed when it closed, and `cycles.feedForward` refuses to feed into
  one.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`91bdf61`](https://github.com/open-okr/open-okr/commit/91bdf6184c028531f87214c4eda0bd639d62e3d2) Thanks [@agungksidik](https://github.com/agungksidik)! - Cloud signup, the workspace lifecycle, and a verification rule that helps
  self-hosted instances too.
  
  **A sign-in now waits for a verified address as soon as the instance can
  actually send mail.** `requireEmailVerification` has been off since the first
  release with a good reason: a fresh instance has no mail server, and blocking
  the first login on a link nobody can receive makes the product unusable out of
  the box. That reason stops applying the moment `mail.transport` is something
  other than `console`, and it stops applying whether the instance is a managed
  cloud or somebody's own server. An unrecognised transport does not count as
  delivering, so a typo cannot lock everybody out.
  
  The answer is resolved once at boot, so changing the mail transport needs a
  restart before sign-in behaviour follows.
  
  **A cloud instance keeps registration open.** The existing rule closes
  registration once somebody has claimed the instance, which is right for a
  server that belongs to whoever set it up and wrong for a cloud, where it would
  mean exactly one customer ever signed up. An operator setting
  `registration.policy` to invitation-only still closes it, because an explicit
  choice beats a computed default.
  
  **A cloud workspace can be suspended, closed and reopened.** A suspended
  workspace is read-only and a closed one is frozen, through the permission
  overlay that already refuses those writes rather than through a second check.
  Member and settings management keeps working in both, which is what lets a
  suspension be lifted.
  
  **Nothing is ever erased without somebody choosing a number.**
  `cloud.closureRetentionDays` is zero out of the box, and the sweep reads that
  setting and returns before it looks at a single row. `pnpm cloud:sweep` reports
  what retention is set to and which closed workspaces a future erasure would
  name. It deletes nothing.
  
  **A row-level security fix.** The tenant policy on `tenants` now treats an
  empty setting as absent. On a pooled connection that had already served a
  request, the previous expression raised an error rather than returning no
  rows: fail-closed either way, and nothing ever leaked, but it stopped a
  second permissive policy from applying.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`c79702c`](https://github.com/open-okr/open-okr/commit/c79702c0c8687231ebb669715b3f59bc5c8d9756) Thanks [@agungksidik](https://github.com/agungksidik)! - The groundwork for a managed cloud, with nothing visible on a self-hosted
  instance.
  
  A new `tenants` table records what a vendor knows about a customer it
  operates the product for: a plan, a seat count, a trial end, a region and a
  lifecycle state. It is written by workspace provisioning, in the same
  transaction as the workspace itself, and only when the instance has been told
  it is a cloud one.
  
  **Three new instance settings, all defaulting to the self-hosted answer.**
  `cloud.enabled` is off, so an instance that is never told otherwise writes no
  tenant row and behaves exactly as it did before. `cloud.region` is recorded on
  every tenant and never routed on. `cloud.closureRetentionDays` is zero, which
  means a closed workspace is never erased: a number out of the box would
  delete data on every instance that never chose one.
  
  **Nothing on the product path may read the tenant row**, and the architecture
  boundary gate now refuses one that tries. A plan key read by a goal list or a
  check-in would fork the self-hosted product from the cloud one, and the fork
  would stay invisible until a self-hosted instance met the null.
  
  Self-hosted behaviour is unchanged in every respect. No screen, no setting to
  answer, no seat limit and no billing surface.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`70eb0bc`](https://github.com/open-okr/open-okr/commit/70eb0bcf288ba8ba1c084a35523686d0070a7508) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Comments, mentions, check-ins and closed goals now tell the people following
  them.
  
  A mention used to subscribe the person and tell them nothing, and a new
  comment told nobody at all. Now a mentioned person gets a notification
  straight away, marked as a mention, and everybody following the goal, key
  result, check-in, cycle or document gets one for each new comment. Mentioning
  somebody in an edit tells them too, once. A published check-in and a closed
  goal reach the goal's watchers. Nobody is told about their own comment or
  check-in, nobody gets the same event twice, and a person who can no longer
  see the item is not told about it.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`24fec55`](https://github.com/open-okr/open-okr/commit/24fec55eef4526fb898a5ee001abebc652b1c7eb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every planning phase of a cycle can now be completed from the browser.
  
  Several things the cycle's phases check had no control on any screen, so
  those phases could never turn green and every publish needed an override:
  
  - **Phase 1:** name the sponsor and facilitator, book the four planning
    sessions, and declare a first cycle.
  - **Phase 2:** record baseline health in its three columns: stable,
    declining, business as usual.
  - **Phase 3 (quarterly):** revalidate the annual frame, and choose which of
    the year's key results this quarter focuses on.
  - **Phase 5:** record what was cut, which capacity gate 5 requires.
  
  A quarter now finds its year's key results by the calendar, so a quarter
  under a year with key results is asked to choose among them rather than
  getting by with a note. A sponsor or facilitator must be an active person in
  the workspace. New API action: `workflow.setFocusKeyResults`.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`7e00584`](https://github.com/open-okr/open-okr/commit/7e005845f46ff310b2c82ca45a7442dca712aa40) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A deleted goal, initiative, task or document can be brought back, by an undo
  straight after the delete or from a new Deleted items screen later.
  
  The delete button on each of those four pages said "an administrator can bring
  it back", and nothing could. Deletes were always soft, so nothing was lost, but
  there was no restore and no list to find a deleted item on.
  
  Deleting is now one press. The page you land on shows a message that says what
  a delete is here and offers Undo for six seconds; pressing it restores the item
  and takes you back to it. This replaces the old second "are you sure" press,
  which the interface design never called for on something that can be undone.
  
  Later, **Admin, Deleted items** lists what was deleted that you could restore,
  newest first, with who deleted each one and when. Restore brings the item back
  with what the delete took with it: a goal's key results, an initiative's links
  to key results, a task's assignees and checklist. A task on a deleted
  initiative, or a document on a deleted goal or initiative, is refused until the
  parent is restored, and the refusal names the parent. Restoring asks the same
  access the delete asked, and is recorded in the feed and the audit trail.
  
  New API actions: `goals.restore`, `initiatives.restore`, `tasks.restore`,
  `documents.restore` and `workspace.deletedItems`.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`b54e21c`](https://github.com/open-okr/open-okr/commit/b54e21c503411d7aea9816789cfc96f4bf19b638) Thanks [@agungksidik](https://github.com/agungksidik)! - The demo now holds a quarter that is already over.
  
  `pnpm db:seed` used to build one quarter, mid-flight, with an empty scorecard.
  The note beside it was honest about why: scoring at the quarterly review had not
  been built yet, and seeding invented scores would have put a number on a screen
  that no review agreed. Scoring shipped, and the note stayed.
  
  So the demo of a product whose closing argument is "did we miss because the
  strategy was wrong, or because the cadence broke" had nowhere to show that
  argument. It does now. The seed runs a whole review of the previous quarter
  through the ordinary actions: two objectives, five key results each graded with
  a one-line reason, the scores revealed, the process-health survey answered, the
  diagnostic recorded, the session closed and the cycle snapshotted.
  
  The result is a scorecard with last quarter on it, goal pages with scores, and
  a diagnostic reading "strategy or OKR-quality problem" out of a cycle score of
  0.58 against a rhythm score of 4.0. Nothing writes that verdict. It is derived
  from the two numbers, so changing either threshold changes what the demo says.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`8f81678`](https://github.com/open-okr/open-okr/commit/8f816783d810f53bb8d9f2d065e3c0b7b421dab5) Thanks [@agungksidik](https://github.com/agungksidik)! - A public demonstration instance, and a reset that rebuilds it from nothing.
  
  `deploy/demo/` is an overlay on the Compose target rather than a second
  deployment. It changes two things: the sign-in page names the seven people
  anybody may sign in as and publishes the password they share, and Postgres is
  published on the loopback address so the seed can reach it. Nothing is switched
  off, no gate is loosened, and no feature is hidden.
  
  `deploy/demo/reset.sh` destroys the demo compose project including its volumes,
  starts it again with fresh secrets, waits for health, claims the instance,
  seeds the organisation and gives the cast their accounts. Put it in cron and
  the instance is the same one every visitor sees.
  
  It destroys everything every time. An instance strangers can write to
  accumulates whatever they wrote, and a reset that deleted only what visitors
  added would be a delete path across 129 tables that nobody exercises. The
  compose project name is fixed in the script rather than read from the
  environment.
  
  Also fixes a defect this work sat next to: `/api/sso-providers` has been
  fetched by the sign-in page since single sign-on shipped and was never on the
  proxy's public list, so on a deployed instance every request for it was
  answered with a redirect to the sign-in page. The page caught the failure and
  rendered no buttons, which is why nobody saw it: an instance with single
  sign-on configured showed no way to use it, and no error either.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`3c85a03`](https://github.com/open-okr/open-okr/commit/3c85a036ee2da87ca7ee89488710f130770fca7e) Thanks [@agungksidik](https://github.com/agungksidik)! - A demo workspace's people can be signed in as.
  
  `pnpm db:seed` has always written a believable organisation, and its seven
  invented people have always been members with nobody behind them. That is right
  for a seed on a laptop, where the presenter is signed in and the cast are names
  on a screen, and wrong for a public demo instance, where the visitor is nobody
  and the only way to see the product as the Head of Engineering sees it is to be
  her.
  
  `pnpm demo:prepare` gives each of them an account, attaches it to the member
  row the seed already wrote, puts both agent members into sandbox, and runs the
  Coach and the Champion once so the nudges on screen are ones the product
  produced rather than rows something inserted.
  
  It refuses a workspace the demo builder did not build, and never touches a
  member who already has a real person behind them. The password is published on
  purpose, because a demo account nobody can sign into is not a demo account.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`18cb948`](https://github.com/open-okr/open-okr/commit/18cb948a11cc351305d416fc1a9c8ffbf65089b0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Documents, files and comments are on every page that should carry them, not
  only the goal.
  
  **Where they are.** The documents panel is on a goal, an initiative, a space's
  home, a session and the cycle workspace. The files panel is on all of those and
  on a task and a document. The discussion, with reactions on each comment and on
  the thing itself, is on a goal, an initiative, a task and a published document.
  A task's page used to say that comments and files were not kept on a task; it
  now keeps both.
  
  **Who sees them.** A comment or a reaction is readable and writable by whoever
  reads what it is on, and by nobody else. `comments.create`, `reactions.add` and
  `reactions.list` now check that, as `comments.list` always did. Only a
  comment's author, or somebody who can edit what it is on, can delete it; before
  this any member could delete any comment. A draft document has no discussion:
  its author is told to publish it first, and anybody else gets not-found. A
  comment on a key result now resolves through its goal instead of failing.
  
  **The feed.** A file attached to a goal, a task, a space or an initiative is a
  line in that subject's feed. It used to be recorded as being on a document
  whatever it was on, so no feed showed it.
  
  Migration 0103 lets a comment hang on an initiative. It widens a check
  constraint and nothing else, so the previous release keeps working during a
  rolling upgrade.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`4e569ea`](https://github.com/open-okr/open-okr/commit/4e569ea0edbad8558099f71a1e1ac4252fc1fdef) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Drafting on the cycle screen now waits until the planning phases are done.
  
  The requirements say that drafting in phase 4 is refused, with the reason,
  while an earlier phase is incomplete. Before, the screen only showed a banner
  and let drafting go ahead. Now the add forms give way to a note, and the
  server refuses a draft from the cycle screen and names each missing item.
  Goals added anywhere else, by import, from a template or through the API
  without the new `guided` flag, are not held up. Each goal's progress bar on
  the drafting screen is now named after its goal for screen readers.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`c123cee`](https://github.com/open-okr/open-okr/commit/c123cee3f39c617d55dcdb5bbd12ac1777294c9d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Erasing a member now removes their name from everywhere a workspace can read
  it, and removes their sign-in account when this was their only workspace.
  
  The erasure's own feed entry used to record the erased person's name, and
  earlier entries about them kept it too. Neither does now, and existing entries
  are cleaned by a data change. When the person belongs to no other workspace,
  their account is anonymised, signed out and stripped of every way to sign in;
  otherwise it is left for the workspaces they are still in.
  
  Every member can also download what the workspace holds about them, from
  Account, Security, Your data, without asking anybody.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`473cd9d`](https://github.com/open-okr/open-okr/commit/473cd9d7ed1722a999aaa4acb3eb9cbcf7a887f5) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Anthropic, OpenAI, Google, a local Ollama and any OpenAI-compatible endpoint
  now work. Until now only OpenRouter did.
  
  Every model call was built as OpenRouter whatever a workspace had configured,
  so a workspace that set up any of the other five providers found every assist,
  the copilot and the agents' drafting behaving as though AI were switched off.
  Calls now go to whichever provider the workspace routes each tier to, with that
  provider's own key and address. A local Ollama, which needs no key, is picked
  up from its settings alone, which is what makes a fully air-gapped model work.
  
  On the managed cloud, the address an administrator gives for Ollama or an
  OpenAI-compatible endpoint is checked on every request, and a private or
  reserved address, or a redirect, is refused. On a self-hosted instance a
  private address is allowed, because that is where a local model runs.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`446374d`](https://github.com/open-okr/open-okr/commit/446374dd3c13bff57ec9364b5ea3465b6f017e93) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Twelve of the agents' messages that the product described but never sent now
  go out.
  
  The OKR Champion now:
  
  - tells a space's coordinator the same day a key result is scored at 0.3 or
    below;
  - sends the week's digest to the space and the sponsor after a weekly session
    closes;
  - reminds people of open commitments on the last working day of the week;
  - warns a coordinator on the Friday of a week with no session, when that would
    break the streak;
  - tells the facilitator when a planning phase's window closes with the phase
    unfinished.
  
  The OKR Coach now flags:
  
  - a draft whose confidence is too comfortable;
  - a key result whose forecast misses its target;
  - too many objectives at a level or in a team;
  - a direction set with no not-doing list;
  - capacity checked with nothing cut;
  - scores that cluster too high at the close;
  - the lowest-scoring process-health statement after a quarterly review, for
    the sponsor to carry into the next cycle.
  
  Every one is decided without AI, reads the workspace's own thresholds, and
  goes through the usual deduplication, quiet hours and weekly ceiling.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`20f3ac3`](https://github.com/open-okr/open-okr/commit/20f3ac3071225d3579395bd87703683c139315e2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Uploaded images are re-encoded and shown as previews, and files can be scanned
  for viruses.
  
  **Every uploaded image is written again before it is kept.** A PNG, JPEG, GIF
  or WebP is decoded and saved anew in the type it claimed. What is stored is
  pixels the instance drew rather than the bytes that arrived, so a photo's EXIF
  block, with the camera and, from a phone, where it was taken, no longer comes
  along. A file that says it is an image and is not one is refused with a message
  saying so, and so is an image of more than 100 megapixels. A portrait photo
  stays upright: the orientation the phone recorded is applied before the tag is
  dropped.
  
  **The file list shows what each file is.** An image has a small preview beside
  it, and anything else the icon for its type, with the type named beside its
  size. Images uploaded before this release keep their icon, because no preview
  was made when they arrived.
  
  **A virus scan is available, and off until you turn it on.** Set
  `OPENOKR_CLAMD_HOST` to a ClamAV daemon the instance can reach (and
  `OPENOKR_CLAMD_PORT` if it is not on 3310), in the environment, the Compose
  file or the Helm chart's `scan.clamd` values. Each new upload is then listed as
  being checked and cannot be opened until clamd answers. A file clamd flags, or
  refuses to scan, is held back for good and never served, and the signature is
  on the audit row. If clamd cannot be reached the file waits and the scan is
  tried again. With nothing set, files are available as soon as they are
  uploaded, as before, and nothing but Postgres has to run.
  
  Nothing needs doing on upgrade. The image carries the image library for its own
  platform, and nothing is downloaded when it first runs.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`49215e4`](https://github.com/open-okr/open-okr/commit/49215e4751fb368618b9fec93f583dc1dccf48a2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The spreadsheet importer offers a template for each kind of row, as a CSV file
  or an Excel workbook.
  
  Under Admin, then Import, the wizard now shows two links beside its choice of
  what the file holds, and lists the columns that kind of row cannot do without.
  Each template is a header row and one example row. The headers are the
  importer's own column names, so a filled-in template maps every column with no
  questions asked. The same files are at `/admin/imports/templates/<entity>.csv`
  and `.xlsx` for anybody with full access, and the imports guide lists every
  column and what it holds.
  
  The six examples name each other, so importing them in order (objectives, key
  results, KPIs, KPI values, initiatives, tasks) resolves every reference they
  make. Getting that right found two faults, now fixed: importing an initiative
  you own yourself, or a task assigned to you yourself, failed every time with a
  database error, from a spreadsheet and from FlowyTeam alike.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`a22401e`](https://github.com/open-okr/open-okr/commit/a22401e1b3a804c34af25589f2504c643ecb59bc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result can be measured by a KPI from the browser, and recording the KPI
  now moves it.
  
  Drafting a key result on the cycle's phase 4 has a new "Measured by" choice.
  It starts at "Measured by hand", which is how every key result worked before,
  and lists every KPI in the workspace beside it. A key result read from a KPI
  starts at the KPI's latest reading, takes its progress from the KPI's
  achievement, and refuses a typed value until it is unlinked. A key result
  drafted by hand can be linked later from the goal page, in the card that
  already unlinks one.
  
  Recording a value on the KPI grid used to move the KPI and nothing that read
  it. The key result kept its old value and its goal kept its old progress until
  somebody checked in on the goal for another reason. Now the same write moves
  the key result, its goal and every goal above it. The same is true when a
  calculated KPI changes because one of its sources did, and when a KPI's target
  or direction is edited. A closed goal is left as it was closed, and its key
  results cannot be linked until it is reopened.
  
  For the API and the command line there are two new actions: `goals.linkKpi`
  links a key result to a KPI, and `kpis.list` returns every KPI by title in one
  query, for a picker.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`88760f4`](https://github.com/open-okr/open-okr/commit/88760f478099aecdde6ee0ecf929eac28ac5241a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A member can keep their own AI key, and their own requests use it.
  
  An administrator could already let members supply their own key for a
  provider, and nothing in the product let a member do it. There is now a
  **Your AI keys** page in every member's account menu. For each provider the
  workspace opens to personal keys, a member pastes a key once, and from then on
  sees only whether one is stored, its last four characters, its status and the
  date it was stored. They can replace it or remove it. Nobody, including an
  administrator, can read it back.
  
  The key is used for that member's own requests: the assists they run and
  Copilot's answers to them. The workspace's key still answers everybody else,
  and the Coach and the Champion always run on the workspace's key. On a
  workspace that holds no key of its own, the assists now appear for a member
  who has stored one and stay hidden for everybody else.
  
  A key with a space, a line break or curly quotes inside it is now refused when
  it is pasted, for a workspace key as well as a personal one, instead of being
  stored and then refused by the provider on every request. The AI console says
  where members keep their keys, beside the setting that allows them.
  
  For the API: `ai.readOwnCredentialStatus` now says when each key was stored
  (`setAt`), and `ai.readAvailability` counts the caller's own key.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`ff18095`](https://github.com/open-okr/open-okr/commit/ff18095824049c9fef7180093163f346a5ab5386) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Reminders sent by email, Slack, Teams and Telegram now say what they are about
  and link to it.
  
  Every reminder except a blocker's used to read "You have a reminder waiting in
  OpenOKR", with no goal, no link and no button. Each one now opens with the
  rule's own name and what it concerns, for example "Check-in due today: Become
  the preferred platform for mid-market teams", and carries a link that opens
  the right page. A check-in reminder offers the check-in itself: a button
  straight to the check-in page by email, and a one-tap command that starts the
  check-in conversation in chat. The links go through the ordinary sign-in;
  nothing in a message signs anybody in.
  
  The daily summary and the blocker card now get their links too. The instance
  never passed its own address to them, so both went out without links.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`6f06e24`](https://github.com/open-okr/open-okr/commit/6f06e2428ca29b0db60005b8b0458ea07cd20786) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An objective that names an output now blocks publishing, and the drafting
  phase says when it is done.
  
  Publish gate 2 used to judge key results only, so an objective such as
  "Launch the new mobile app" could be published without a word. It now also
  refuses an objective that fails the outcome-not-output check, as the
  requirements always said it should. A warning still does not block, and an
  administrator can still publish over a red gate with a recorded reason.
  
  Phase 4 ("Draft OKRs") is now computed from the drafted set: it names each
  objective that still fails a quality check, and which checks. Phase 5's gate
  list now judges gate 2 as the publish button does, instead of reporting it as
  impossible to check.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`9a9d578`](https://github.com/open-okr/open-okr/commit/9a9d5783522bdbd25a5caaf454e95bb2f2458648) Thanks [@agungksidik](https://github.com/agungksidik)! - The cloud operator console has its first two screens.
  
  A list of every workspace on the instance, and a detail screen for one of
  them: who the customer is, how much of the product they are using, and the
  control that suspends or closes them.
  
  **Nothing a member wrote appears on either screen**, and that is enforced by
  the database rather than by the pages. An operator's connection returns
  nothing from any table holding a workspace's content.
  
  Both screens are absent on a self-hosted instance and to anybody without a
  live operator grant. Not hidden behind a disabled menu: the routes answer the
  same way they would for a page that does not exist.
  
  **The lifecycle control states its consequence before its controls** and names
  the workspace inside its own button, because the last thing somebody reads
  before freezing a customer's account should be whose account it is. The reason
  is required, and it is the sentence that customer's own members are shown.
  
  Usage figures carry the moment they were measured. They are refreshed on a
  schedule, and a number with no timestamp beside it invites somebody to act on
  a stale one.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`807c602`](https://github.com/open-okr/open-okr/commit/807c602ab8ab5ef61b6e7e1dea18bfc0eb4b2f7a) Thanks [@agungksidik](https://github.com/agungksidik)! - A cloud operator can suspend a workspace, and the workspace can see who did
  it.
  
  Suspension goes through the same lifecycle path a member would use, so the
  permission overlay that already refuses writes in a read-only workspace is
  what refuses them here too. A reason is required and the workspace's own
  members are shown it.
  
  **The audit row names the operator.** Until now an operator's action could
  only be recorded as an empty actor, because an operator is a member of no
  workspace and the actor column points at members. A support action that reads
  as the customer's own work is a falsified record, and a suspension a customer
  cannot see attributed is one they have to take on trust.
  
  Somebody without a live operator grant gets the same answer as somebody asking
  about a workspace that does not exist.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`43aa139`](https://github.com/open-okr/open-okr/commit/43aa139be5f9a195e7bf649d09160a446a0eaa4e) Thanks [@agungksidik](https://github.com/agungksidik)! - Per-tenant usage figures for the cloud operator, taken without loosening a
  single policy.
  
  An operator can see how many members, goals and check-ins a workspace holds,
  how much storage it uses, and when it was last active, without being able to
  read anything inside it. The numbers come from a snapshot refreshed by a
  scheduled measurement that opens each workspace properly and counts what a
  member of that workspace would count, so no content table gains a policy and
  no database role gains a privilege to make it work.
  
  The snapshot carries the instant it was taken, shown beside the numbers, so a
  figure from this morning cannot be mistaken for a live one.
  
  **A workspace can now read its own usage row**, which is the same set of
  numbers a plan and seats screen will want.
  
  Instance administration can also list workspaces now. Enumerating them needed
  a database role that could see past the tenant floor entirely; a select-only
  policy is a much smaller privilege and does the same job.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`6043fda`](https://github.com/open-okr/open-okr/commit/6043fda9fbfaa5695f3fc7bd444991bd28cee509) Thanks [@agungksidik](https://github.com/agungksidik)! - The cloud operator, and the wall between them and every customer's content.
  
  A new instance-level grant makes somebody an operator. An operator is not a
  member of any workspace, and reaching across workspaces goes through a narrow
  database key that names exactly three things: the tenant rows, the workspace
  rows, and the operator table itself. Every one of them is read-only.
  
  **No content table names that key, and none ever should.** An operator's
  connection returns zero rows from goals, check-ins, comments, documents and
  every other table carrying a workspace, whatever the application code above it
  does. That is proved against every such table rather than against a sample.
  
  Revoking a grant takes effect on the operator's next query rather than at
  their next sign-in, because the check is in the policy rather than in a
  session.
  
  **A row-level security fix.** One tenant policy, on workspace archive imports,
  compared against an empty setting rather than treating it as absent. On a
  pooled connection that had already served a request it raised an error instead
  of returning no rows. Fail-closed either way and nothing ever leaked, but the
  error stopped a second permissive policy from applying. Every other policy in
  the schema already had the guard.

- [#76](https://github.com/open-okr/open-okr/pull/76) [`1d7ebfa`](https://github.com/open-okr/open-okr/commit/1d7ebfa7c0aeadd036dcf64b4bfe1fbb13a841c0) Thanks [@bedddev](https://github.com/bedddev)! - One workspace can no longer slow down everybody else on the same server.
  
  A cloud deployment can now cap how many actions one workspace runs a minute
  and how many it runs at once. Both caps are off by default and stay off
  unless an operator sets a number, so a self-hosted instance is never limited
  by a value nobody chose.
  
  **The cap sits at the one door every surface comes through**, so it covers
  the browser, the REST API, the command line, an agent calling a tool and a
  slash command in chat. The rate limits that existed before this lived in the
  web routes, which meant an agent or a chat command was never limited at all.
  
  **A workspace over its cap is told when to come back.** The refusal carries
  the number of seconds until the window resets, and the REST API sends it as
  a `Retry-After` header, so a client waits instead of retrying in a loop.
  
  Nothing that was already agreed to is thrown away: a queued job is never
  dropped, and a side effect written inside a transaction that already
  committed is never refused.
  
  A number below its floor is refused when the instance starts, with a message
  naming the setting, rather than being accepted and quietly stopping the
  product.

- [#70](https://github.com/open-okr/open-okr/pull/70) [`234126e`](https://github.com/open-okr/open-okr/commit/234126e7ff1b2088ecbd36a0dc14bd9f7fdd4577) Thanks [@agungksidik](https://github.com/agungksidik)! - An instance can now watch itself, forget what it no longer needs, and hand a
  member their own data.
  
  **Observability.** A new `/api/metrics` endpoint serves this instance's own
  measurements to an instance administrator, in Prometheus format, over its own
  origin. Sixteen series cover every action with its duration and outcome, the
  Operations underneath them, authorisation decisions, the outbox queue's depth
  and age, scheduled jobs, nudges with the reason each was sent or held,
  channel delivery per provider, realtime fan-out, agent runs, and AI spend.
  Two dashboards ship as files and a Compose profile runs them locally, off
  unless you ask for it. Nothing leaves the host unless you set
  `observability.otlp.endpoint`, which is empty.
  
  **Privacy.** Erasing a member now removes the account they are known by on
  Slack, Teams, Telegram or WhatsApp, the codes that linked them, the tokens
  issued to them and their copilot conversations, and blanks the words inside
  messages addressed to them. What they wrote stays, under a placeholder
  identity, so a quarter's record is still readable and the audit chain still
  verifies. The erasure produces an export of their own data first, covering
  every table that holds them, and says in the file what it left out and why.
  
  **Retention.** `messageLogRetentionDays` sweeps the channel message log on a
  daily schedule. It defaults to zero, which means delete nothing: an instance
  upgrading into this loses no row it did not agree to lose. Nudge records and
  agent run logs are never swept, because they are the record of what the
  product did on your behalf.
  
  **Mail.** A misspelt `mail.transport` is now refused, naming the setting,
  instead of silently falling back to writing every message to the process log.
  Leaving it unset still gives you the console driver, and the general settings
  screen now says when an instance is using it, because that driver logs every
  address and every password-reset link rather than delivering them. The reset
  fallback no longer prints the link outside development.
  
  **Coaching.** The objective check that asks "could you complete this without
  anything actually improving?" fired on nineteen real drafts out of twenty. It
  now recognises an end state by the shape of the sentence rather than only by
  a list of words, so "Make onboarding something new customers finish by
  themselves" passes and "Launch the new mobile app" still does not.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`06f96a0`](https://github.com/open-okr/open-okr/commit/06f96a000201a6a5bdf0b31e15828a9a81fa1141) Thanks [@agungksidik](https://github.com/agungksidik)! - Seats, on the managed cloud only, and nothing else changes with a plan.
  
  **No feature is ever behind a plan.** There is no field in a plan definition
  that can name one, and that is the point rather than an omission: a plan is a
  number of seats and a monthly AI spend, and every plan includes everything the
  product does. A self-hosted instance has no plan at all and is never
  seat-limited.
  
  **An invitation holds a seat from the moment it is sent.** If it did not, a
  full workspace could invite a hundred people, every invitation would succeed,
  and every one of those people would be turned away at the moment they clicked
  the link. The refusal belongs with the administrator who sent it, not with the
  colleague who accepted it.
  
  Guests and the built-in agents are never seats. Sharing a space with somebody
  is not a decision about money, a support session costs nothing, and nobody
  pays for the Coach and the Champion. Somebody suspended stops holding a seat
  the day they are suspended.
  
  The limit is checked when an invitation is made and again when somebody
  actually joins. The second is what makes it true: one reusable link admits
  everybody who holds it, so a limit checked only at invite time can be
  overshot by any amount.
  
  A new Plan and seats screen shows what is used, what is left, and what the
  plans on this instance offer. On a self-hosted instance the screen is absent
  rather than empty, and so is its entry in the admin menu.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`516d8d1`](https://github.com/open-okr/open-okr/commit/516d8d1eb7ce5d3604679f1031cb9cccca7275eb) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace may let progress pass 100%.
  
  METHOD.md §3.1 clamped progress to 100 with a constant, so a key result that
  reached 150 of a 100 target read exactly the same as one that stopped on the
  number. The over-achievement survived only in the raw value and in the §3.6
  forecast, which is deliberately unclamped.
  
  The clamp is a §11 registry parameter now, `scoring.progressCeilingPct`. It
  defaults to 100, so nothing changes for a workspace that does not ask, and it
  may be raised as far as 200, which is the ceiling §6.4 already applies to KPI
  achievement. It is editable on the rhythm settings card like every other
  threshold.
  
  Raising it reaches the goal rollup as well as the key result. A goal holding one
  key result at 150% and one at 50% then reads 100% and looks complete while half
  the work was missed, which is stated in METHOD.md §3.1 so that a workspace
  raising the ceiling is accepting it rather than discovering it.
  
  A *maintain* key result is never above 100 whatever the ceiling. Its value is
  inside the stated band or on its way back, and there is no sense in which a
  value inside a band exceeded it.
  
  Scoring is untouched. A score is judged at the close by a person on the 0.0 to
  1.0 scale, and a key result that overshot is still one whose target was set too
  low.
  
  One defect fixed on the way: the KPI-linked progress path carried its own
  hardcoded cap of 100, so everything §6.4 measured above it was discarded and a
  KPI at 180 was indistinguishable from one at exactly 100 on the key result that
  linked to them.
  
  Progress bars still draw on a 0-to-100 track and understate a value above 100.
  That is a separate change.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`c101d95`](https://github.com/open-okr/open-okr/commit/c101d95127f185bb978ad3002c7c978055c1e4b6) Thanks [@agungksidik](https://github.com/agungksidik)! - Single sign-on speaks SAML, natively.
  
  Until now it spoke OIDC only, and SAML was reached by putting a bridge in front
  of the instance. The reason recorded for that was that Better Auth had no
  native SAML. It does: `@better-auth/sso` is a first-party plugin, and it is
  mounted here.
  
  `sso_connections` stays the one place a provider is configured, with the tenant
  policy it has always carried, and the plugin's own table is derived from it.
  Which identity provider a workspace trusts is business data and belongs behind
  the same floor as the rest of it.
  
  Somebody arriving through a SAML provider lands in the workspace that
  configured it, at the level every other joining path gives, and their session
  behaves like any other. That is one path shared with OIDC rather than a second
  one that looks similar.
  
  Three fixes came out of driving a real assertion through, and two of them
  affect OIDC as well:
  
  Just-in-time provisioning was refused on every invitation-only instance, which
  is every instance after its first account. The assertion verified, the audience
  matched, and the account was refused at the last step. Configuring a provider
  now counts as the workspace saying it will admit the people that provider
  vouches for, which is what a directory token already meant.
  
  An arrival through a provider could end up in two workspaces: the right one,
  and a private one nobody opens. The path that resolves which provider somebody
  came through only recognised one of the two protocols.
  
  Configuring a SAML provider is the next release. This one makes the sign-in
  work; there is no screen for it yet.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`51abffc`](https://github.com/open-okr/open-okr/commit/51abffc60b03e8c70da1b09eb7aa34daed77565a) Thanks [@agungksidik](https://github.com/agungksidik)! - A directory group becomes a space, and its membership becomes the space's.
  
  Adding somebody to a group in the identity provider puts them in the matching
  space here, with the access that space carries. Removing them takes it back.
  Renaming the group renames the space rather than making a second one.
  
  **Losing a group is not leaving the workspace.** Somebody removed from a group
  loses that space and keeps everything else; whether they are in the workspace
  at all is a separate question the user side of directory sync answers.
  
  **Deleting a group empties its space and leaves the space standing.** A
  directory saying who works together is not permission to put a workspace's
  goals, tasks and documents out of reach. Archiving a space stays an
  administrator's decision.
  
  A space with members needs somebody managing it and no directory says who, so
  the first person a group brings gets the role and a successor is appointed
  before the last manager leaves. An administrator can appoint whoever they meant
  to.
  
  Upgrading applies migration 0095.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`935e984`](https://github.com/open-okr/open-okr/commit/935e984ba232dd11154baa2ff6d95a41a2196f53) Thanks [@agungksidik](https://github.com/agungksidik)! - Directory sync provisions and deprovisions people.
  
  The SCIM surface could create a user and list members. It had no way to say
  somebody had left, which is the thing a directory integration exists for.
  
  `PATCH`, `PUT` and `DELETE` on a user now answer the one question an identity
  provider asks, in the shapes Okta and Entra actually send it. Somebody removed
  from the directory is suspended: every session, token and grant of theirs stops
  working, and nothing they wrote is erased. Restoring them in the directory
  brings them back.
  
  **Suspension, never deletion**, and a workspace will not suspend its last
  administrator, so a directory cannot lock a workspace out of itself. That
  refusal answers 409 with the reason, rather than failing quietly.
  
  Provisioning now writes the way the rest of the product writes: accounts
  through the authentication layer, membership through the one member funnel,
  and an audit row for every change. Somebody the directory adds lands in the
  workspace that issued the token rather than in a new workspace of their own,
  and they can be provisioned on an invitation-only instance, which is the kind
  that runs a directory.
  
  Listing supports the `userName eq` filter providers use to reconcile. A filter
  this surface cannot read is refused rather than answered with the whole
  membership.
  
  Groups are not mapped to spaces yet.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`a08637d`](https://github.com/open-okr/open-okr/commit/a08637d9a21b92a513d0bdd2dc4cc17877de1a19) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace can require everybody to hold a second factor.
  
  One-time codes and passkeys have been available since the first release, and
  until now a workspace could only ask people to use them. Switching the new
  setting on holds anybody without one in their security settings at their next
  page load: they can enrol, or sign out, and nothing else.
  
  **Off unless an organisation asks for it**, so nothing changes on upgrade.
  
  **The administrator who switches it on is held by it too.** That is what makes
  it a policy rather than a suggestion, and the setting says so beside the box.
  
  **An account managed by an identity provider is exempt.** The provider already
  enforces whatever second factor the organisation chose, and a second one here
  would be a factor the organisation cannot administer or reset.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`04052e8`](https://github.com/open-okr/open-okr/commit/04052e8379fc22c12b165c94b7e48ce460d99ebc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Sessions can be scheduled from the browser, and a whole cycle can be booked
  in one press.
  
  Until now nothing on screen could create a session: after onboarding's first
  weekly session, nobody could hold a check-in, a monthly review or a quarterly
  review. The sessions screen and every space home now carry two controls:
  
  - **Book the whole cycle** books a weekly check-in every week, a monthly
    review every month and the quarterly review at close, on the day and time
    you choose, in the workspace's timezone. Anything already booked is kept,
    nothing is booked in the past, and pressing it again books nothing.
  - **Schedule one session** books a single ritual or a planning session.
  
  The cycle's phase 6 ("Run the cadence") is now computed: it says which space
  is missing which weeks, months or the closing review, and whether a decision
  has been recorded. A session's time with no offset is read in the workspace
  timezone, and its facilitator must be an active person in the workspace.
  
  New API action: `sessions.bookCycle`.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`3214e24`](https://github.com/open-okr/open-okr/commit/3214e243a9ceb5dd171b93a202339574214541ef) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The workspace's first-day setup can be opened again from admin, it counts its
  own steps correctly, and everybody is offered a short tour on their first visit.
  
  **Setup can be opened again.** Skipping every step of the first-day setup is a
  working start, and until now it was also a final one: once finished, the setup
  refused to appear, and nothing could bring it back. General in admin now has a
  Workspace setup card. Opening the setup again takes you straight to it, and
  every step shows what the workspace holds now, so skipping a step keeps the
  answer you already gave. While it is open, every administrator is sent to it
  from the Work Map until somebody finishes it. Opening it is audited and shows
  in the activity feed.
  
  **The count is right.** The setup said "Four questions" above a "1 / 5"
  counter, because a fifth step, the starting templates, was added and the
  sentence was not. The sentence now takes its number from the list of steps, in
  English and in Bahasa Melayu.
  
  **A tour on the first visit.** The Work Map offers each person a five-stop tour
  the first time they open it: the map itself, Review, check-ins, the cycle strip
  and ⌘K. It is a card on the page, under its heading, rather than an overlay,
  so nothing is blocked while it is showing, and each stop outlines what it
  names when that is on screen. Finishing it or ending it early is remembered for that person on
  every machine.
  
  **Everybody already in a workspace sees the tour once too**, the next time they
  open the Work Map after this upgrade, because none of them has seen it either.
  One press ends it for good.
  
  This release adds a column to `workspace_members` (migration 0106). It is
  nullable and additive, so the previous release reads the table unchanged
  during a rolling upgrade.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`ed973cd`](https://github.com/open-okr/open-okr/commit/ed973cd271b5a6a8ada664e505d31fea291e7b96) Thanks [@agungksidik](https://github.com/agungksidik)! - The vendor can say something to everybody, and an operator can see what the
  instance is.
  
  A site message reaches every workspace, or only the ones it names. It carries
  a tone, a window it shows in, and whether people can dismiss it. **The window
  is required rather than optional**: a message with no end is a banner
  everybody learns to ignore, and the next one is ignored with it. A message
  whose window has passed stops showing without anybody removing it.
  
  **Dismissing belongs to the person, not to their membership.** Somebody in
  three workspaces meets an instance-wide sentence once and dismisses it once,
  and dismissing hides it from them and from nobody else.
  
  The message body is plain text. It reaches every customer at once, which is
  the worst place in the product to add a surface that needs sanitising, and a
  maintenance notice needs a sentence rather than a heading level.
  
  **The operator console lists the instance's own flags**, each with what it
  does, whether it is on, and whether that came from the database, the
  environment or the default. The list is derived from the settings registry, so
  a flag added later appears without anybody maintaining a second list. It is
  read-only there: changing a mail host from a console that lists every customer
  is a different job with a different blast radius.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`1451c6f`](https://github.com/open-okr/open-okr/commit/1451c6f070e4630c59d0c0cc71601f18be930bc2) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A space's home shows its goals and KPI trees, a member can set their own
  picture and bio, and a guest can be invited straight into one space.
  
  **The space home.** It now lists the space's open goals, drawn as the Work
  Map's table in the same tree order, and the KPI trees the space owns, drawn as
  the KPI tree screen draws them. Each shows only what the reader can open. Both
  cards load on their own, with a skeleton while they do and an error card of
  their own if they fail, so the rest of the page is never held up. A new read,
  `kpis.spaceTrees`, returns one space's KPIs grouped by tree and answers
  not-found to anybody who cannot open the space.
  
  **Your picture and bio.** Your own profile has a picture card and a bio in the
  shared rich text editor. The picture goes through the same upload path as
  attachments, so it is re-encoded and given a thumbnail, and it is shown to the
  rest of the workspace while it is your picture and withdrawn when you replace
  or remove it. `people.updateOwnProfile` now refuses an avatar that is not an
  image, or is a file you could not open, and an emptied bio is stored as no bio.
  An administrator still edits another member's name, title and manager, never
  their picture or bio.
  
  **Guests.** Admin, Invitations has an "Invite a guest" card: one address, one
  space, used once. Accepting makes a guest with nothing on the workspace itself
  and view on that one space, and a guest is not a seat. The join page tells the
  guest which space they will see. A guest put in a space by hand now sees it
  too, where before the space's standard group gave them nothing. A guest who
  signs in lands on the spaces they can open rather than on the Work Map.
  
  Migration 0101 adds `member_kind` and `space_id` to `invite_links`. It is
  additive, so the previous release keeps working during a rolling upgrade.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`37f21d3`](https://github.com/open-okr/open-okr/commit/37f21d3fffae23dcff0a42d3ab2e61fee4f8e2d1) Thanks [@agungksidik](https://github.com/agungksidik)! - Single sign-on enforcement does something.
  
  The setting has been stored since single sign-on shipped and read by nothing,
  so a workspace that switched it on watched password sign-in carry on working.
  
  A connection that enforces, and lists at least one email domain, now claims
  those addresses. Somebody on a claimed address signs in through that identity
  provider and through nothing else: a password, a sign-up, a password reset and
  a passkey are all refused, and the refusal names the provider to use. That is
  the point of enforcing. The organisation controls the account, so removing
  somebody there removes them here, and a local credential outliving that
  removal is the one thing the setting exists to prevent.
  
  The refusal lands before the password is checked, so it says nothing about
  whether the password was right.
  
  **Enforcing with no domains listed does nothing.** An empty list means "every
  member of this workspace" where the column is read per workspace, and the
  sign-in page has no workspace, so applying it there would claim every address
  on the instance. The provider form says so, and says how to undo an
  enforcement that locked somebody out.
  
  Enforcement is read live, so turning it off takes effect on the next attempt
  rather than the next restart.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`a5d1761`](https://github.com/open-okr/open-okr/commit/a5d17615f605ca3208ed03392e150e2141c8201d) Thanks [@agungksidik](https://github.com/agungksidik)! - Signing in through your organisation's identity provider puts you in your
  organisation's workspace.
  
  Until now it did not. A workspace configured a provider, an employee signed in
  through it, and they arrived alone in a brand new empty workspace of their own,
  never seeing the one whose provider they had just used. The workspace that owns
  the provider was read from the database at startup and then dropped before the
  sign-in path could use it.
  
  A first-time arrival now joins the workspace that configured the provider,
  through the same funnel an invitation uses and at the same level every other
  joining path gives. Nothing the identity provider sends decides what a new
  member may do.
  
  Somebody who is already a member is unaffected, and a repeat arrival adds
  nothing: the workspace feed records people arriving, not a directory checking
  its own work.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`dd50d8a`](https://github.com/open-okr/open-okr/commit/dd50d8a23884a90d7a960d03921fdd6c0ea40141) Thanks [@agungksidik](https://github.com/agungksidik)! - A new workspace can start from a template instead of from nothing.
  
  The onboarding wizard now asks a fifth question: which starting template to
  apply, or none. Three are offered.
  
  **OKR starter cycle** is the smallest real quarter: one company objective,
  three key results pairing a lagging proof with two leading signals, a KPI wired
  underneath, and the first weekly session in the calendar.
  
  **Company onboarding** is a company's first quarter: three objectives across
  customers, product and how the company works, because a first set that is all
  product is the commonest way OKRs become a roadmap with a new name.
  
  **Product team space** gives a product team its own space, two team objectives
  and a KPI tree of its own.
  
  A template is not the demo. The demo seeds a whole cast with months of history
  for somebody deciding whether to use the product; a template seeds the smallest
  real thing a team can work from and then edit. Everything it writes is ordinary
  content, written through the same actions a person writes through, so the
  quality checks run and the audit trail names whoever applied it.
  
  Skipping the step starts empty, and that stays a first-class answer. A template
  applies once: a workspace that already holds goals is left alone.
  
  `docs/handbook/ways-of-working.md` maps four common shapes of organisation onto
  spaces, cycles and initiatives, and names the four ways people lay a workspace
  out wrong.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`31d265c`](https://github.com/open-okr/open-okr/commit/31d265c11acdb90d39b2241554cb8fbf2092dea8) Thanks [@agungksidik](https://github.com/agungksidik)! - You can see who from OpenOKR is in your workspace, and end it from anywhere.
  
  A new Support access screen under Admin shows every request, every grant and
  every session that has ever run: who asked, why, who said yes, how long for,
  and how it finished. Answering a request means reading the reason first and
  then choosing how much access and for how long. Saying no is a real answer
  and it goes on the record.
  
  **While somebody from OpenOKR is inside, every screen says so.** The banner
  names them, says how long is left, and carries the reason they gave. It is the
  only banner in the product that cannot be dismissed, because the cost of
  forgetting it is that somebody outside your organisation is reading your
  objectives and nobody in the room remembers. Anybody who can see it can end
  the session, not only the person who granted it.
  
  **Somebody who is already in a workspace cannot be given support access to
  it.** They do not need it, and the two kinds of membership must not be
  entangled: ending a support session suspends the membership it created, and
  that must never be somebody's real one.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`747d900`](https://github.com/open-okr/open-okr/commit/747d90097a311a59a424a64500889fd0196b6924) Thanks [@agungksidik](https://github.com/agungksidik)! - Support access, and the promise that comes with it: nobody from outside gets
  into a workspace unless somebody inside it says yes.
  
  An operator asks, giving a reason. A member who can manage access reads the
  reason and decides, choosing how long and how much. There is no path in this
  release that lets an operator into a workspace on their own, and that is the
  product promise rather than a setting.
  
  **A granted session is a real guest membership**, created through the same
  funnel every other joining path uses. From that moment the operator is
  answered by the same permission checks as anybody else: a space they were not
  given reads as not-found, a write above their granted level is refused, and a
  suspended workspace refuses them too. Nothing about support access is a
  special case in the authorisation code, because there is no second path for
  one to live in.
  
  A session may be granted at view, comment or edit, and never at full. Full
  includes changing who has access, so an operator holding it could extend their
  own session.
  
  **Access stops the moment the time is up**, on the next thing the operator
  does, rather than whenever a background job next runs. The job still runs, and
  what it does is tidy up: it closes the session and suspends the membership so
  the customer's screen stops saying somebody is inside.
  
  The workspace keeps the whole record: who asked, why, who said yes, how long
  for, when it ended and how. The grant and the end are both in the workspace's
  own audit trail.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`faa60ee`](https://github.com/open-okr/open-okr/commit/faa60ee091baf131b2131dca4491ed0d0573334c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Teams checks in with a card, a space can post its digest to its own channel,
  and a rule sent to a channel somebody cannot be reached on falls back.
  
  **A rule's own channel is checked.** An administrator can send one nudge rule
  to one channel, for example Slack. A member who had never linked Slack still
  had that nudge sent to Slack, where it was dropped with nobody told. Now the
  rule's channel is checked the way a member's own is: when it cannot reach them,
  the nudge goes to their own channel, or by email when that cannot reach them
  either, and the nudge records why. Nobody is told to reconnect a channel the
  workspace chose for them.
  
  **Checking in from Microsoft Teams is one card.** Typing `checkin` with a goal,
  or pressing **Check in** on a reminder, answers with a card holding the three
  questions. Pressing **Publish** writes the check-in exactly as the browser and
  Slack do. It used to be four messages, one question at a time.
  
  **A space can post its weekly digest to Slack or Teams.** A space manager pastes
  the channel's ID into the space settings, for a provider the workspace has
  connected. Once a weekly session has closed, its coordinator presses **Post to
  the space's channel** on the session and the digest goes there once. The digest
  records where it went.
  
  This release adds a column to the nudges table. The upgrade runs it on its own.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`d7c9af0`](https://github.com/open-okr/open-okr/commit/d7c9af0101fb42b328b0a0e18fda13f4a5e51eee) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The annual cycle can be created and opened from the cycle screen, and the
  mid-cycle calibration can be recorded there.
  
  - The cycle screen's header has a Quarterly and Annual toggle, and a picker
    for any cycle in that horizon, including next quarter or next year before
    it starts. Creating a cycle makes one in the horizon you are looking at and
    opens it. Before this the screen only ever showed and made the quarter, so
    the annual frame's own cycle could not be reached.
  - Links inside the cycle screen stay on the cycle you opened, rather than
    falling back to the quarter.
  - Phase 6 has a form to record the one mid-cycle calibration a cycle allows,
    with its written reason, under the METHOD.md §7.6 rule in the method's own
    words. Once recorded, it shows the reason, who recorded it and when, and the
    form goes away. A closed cycle cannot be calibrated, and an unknown cycle is
    refused as "No such cycle" rather than failing on a database constraint.
  - Creating a cycle without naming a cadence keeps making quarters after an
    annual cycle exists. It used to follow the newest cycle, so opening next
    year's annual cycle turned the next "create" into another year.
  - The `cycles.create` action takes an optional `mode` (`annual` or
    `quarterly`), and `workflow.read` returns the cycle's `calibration`.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`0947b35`](https://github.com/open-okr/open-okr/commit/0947b350b14654e4ba6167de8b62cece55b2a198) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The audit trail can be read on the admin screen, not only verified and
  exported.
  
  Admin, then Audit trail, now lists the trail newest first, fifty rows at a
  time with older rows a click away. Each row says when (in the reader's own
  time zone, which the column names), who acted and through which channel when
  it was not the browser, the action, the target, and its position in the chain
  or that it is still waiting for one. A row's details stay out of the list; the
  export carries them and records that it was taken.
  
  - **One filter for the list and the file.** A date range, an action, a person
    or agent, and a target type. Show matching rows draws them; Export as CSV
    takes the same rows away. The person filter is new to the export too.
  - **Administrators only**, as the rest of the screen is. The read behind it,
    `audit.list`, is also on the REST surface, the command line
    (`okr audit list`) and the agent endpoint, refused below full access
    everywhere.
  
  The database gains one index, migration 0105, on the audit trail's workspace,
  time and id, so a page is read from the index rather than by sorting the whole
  trail.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`17d7edd`](https://github.com/open-okr/open-okr/commit/17d7eddb85bd52c0f13da9d20da83d7063fd0c89) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A managed cloud can now change a workspace's plan, and grant its first
  operator without writing SQL.
  
  Nothing wrote a tenant's plan or seat count after the tenant was created, so
  no seat limit could ever apply. An administrator now changes plan on Plan and
  seats, which also lists who holds each seat, and an operator sets a plan, or a
  seat count of their own, from the workspace's page in the console. Both follow
  one rule: a plan with fewer seats than are in use is refused, and the refusal
  names both numbers, because the product never chooses who loses access. The
  plan's AI allowance becomes the workspace's monthly AI cost budget.
  
  `pnpm cloud:operator --email <address> --granted-by <address>` grants the
  operator role and `--revoke` takes it away. Nobody grants it to themselves,
  once one operator exists only an operator may grant another, and every grant
  is written to the instance audit chain.
  
  Self-hosted instances are unchanged: they have no tenants and no plans.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`4666cad`](https://github.com/open-okr/open-okr/commit/4666cadbc9f692cfce23b3f476ee2c8ab119841a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The command palette (⌘K) jumps to anything by its name, offers actions, and
  asks the semantic index when an AI provider is on.
  
  It used to jump to a KPI by its short code and to nothing else, it had no
  actions, and it never asked the semantic index. Now it lists what you typed in
  groups. **Go to** holds objectives, key results, KPIs, initiatives, tasks,
  documents, spaces, sessions, cycles and people whose name holds every word,
  even a word only half typed. **Search results** holds full-text matches.
  **Related** holds semantic matches, and appears only when an AI provider is on
  and finds something. **Actions** holds a new objective, the theme switch,
  "search everything for" and every page your sidebar and administration area
  offer, and it is all the palette shows before you type.
  
  Every result is one you can open. A session is offered only to someone in its
  space, a guest is offered only what it has been let into, and a KPI's short
  code no longer names the KPI to a guest. A key result, a comment or a check-in
  in the results now opens the page it belongs to, rather than a page that was
  not there.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`0cf36eb`](https://github.com/open-okr/open-okr/commit/0cf36eb2d2defd1bb12741aef51eaada7f3431e3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The server no longer connects to its database as a superuser, the scheduler
  starts under the role it does connect as, and rotating the root key no longer
  breaks every stored AI key and chat credential.
  
  **The database role.** A Docker Compose install connected as the Postgres
  image's own role, which is a superuser. Postgres never applies row-level
  security to a superuser, so the rule that keeps one workspace out of another's
  rows was switched off on the default install. The product still checked access
  on every request, but the second line of defence was gone. The server now
  connects as `openokr_app`, which cannot bypass row-level security, and the
  image's own role is kept for migrations and backups. An existing install is
  moved over on its next `./openokr up` or `./openokr upgrade`, and its previous
  `secrets/app.env` is kept beside the new one.
  
  **The scheduler.** Under a restricted role the job queue could not create its
  own schema, so the scheduler logged one line and stopped: no Coach, no
  Champion, no reminders, no digests, no staleness sweep, while the instance
  reported healthy. A migration now creates that schema for the application
  role, and the scheduler lists workspaces through a read-only scan the database
  allows for exactly that purpose.
  
  **Saying so.** `/api/health` now reports whether the scheduler is running and
  whether the tenant floor is enforced, the status page counts a scheduler that
  failed to start as unavailable at once rather than two hours later, and
  `/admin/general` warns about either. The server also warns at boot when its
  database role bypasses row-level security, which a Kubernetes install pointed
  at a superuser can still do.
  
  **Root key rotation.** `./openokr rotate-key` re-wrapped the instance's own
  secrets and none of the ones workspaces hold. AI provider keys, chat channel
  credentials and single sign-on client secrets are sealed under the same key,
  and the command removes the previous key as soon as rotation finishes, so all
  of them became unreadable. Rotation now re-wraps every one, in every
  workspace, including deleted ones a restore could bring back. The command also
  waits for the instance to be serving again before it returns, as `upgrade`
  now does.
  
  **Restore.** `./openokr restore` ran a library file with no entry point and
  ignored the result, so migrations never re-ran after a restore. It now runs
  the container's own migrator, which also re-applies the application role's
  privileges that a restore does not carry, and fails loudly if it cannot.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`9ee8bc9`](https://github.com/open-okr/open-okr/commit/9ee8bc9ea1f6652a7b9328adf8c9992566df35ff) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A trusted email domain now lets people join.
  
  An administrator could list trusted email domains on the general card and the
  list changed nothing: no screen ever offered anybody the workspace. Now
  somebody whose confirmed address is at a trusted domain is offered the
  workspace when they sign in, and joins it with one press.
  
  - **With no workspace yet**, they land on a page listing the workspaces their
    domain admits, with a button to start one of their own instead. Sign-up no
    longer makes them an empty workspace of their own before they have chosen.
  - **With a workspace already**, the same offer sits at the top of their Work
    Map.
  - **An unconfirmed address is offered nothing**, because anybody can type an
    address at somebody else's company. Confirming an address needs mail, so an
    instance with no mail admits nobody this way, and the card now says so.
  - **A member somebody suspended or removed is not let back in** by their
    domain. Only an invitation does that. The seat limit applies as it does to an
    invitation.
  
  A trusted domain does not open registration on an invitation-only instance.
  
  The database gains one read-only policy, migration 0104, which lets a signed-in
  person find the workspaces trusting their domain by name and nothing else.

### Patch Changes

- [#83](https://github.com/open-okr/open-okr/pull/83) [`3cf2b24`](https://github.com/open-okr/open-okr/commit/3cf2b2406c9269b0320353d5a8c7f662e088a73d) Thanks [@agungksidik](https://github.com/agungksidik)! - A save that is refused now says so where you are looking, and keeps what you
  typed.
  
  On the rhythm and thresholds screen the reason a save was refused appeared at
  the top of the card. A card there runs to seventeen hundred pixels and its Save
  button stays in view as you scroll, so pressing Save near the bottom of one
  produced no visible response at all: the sentence was above the window, inside
  a card you were already in.
  
  Worse, the value that was refused did not survive being refused. Type 500 where
  the method allows 200, press Save, and the box was back to 200 before the
  refusal could be read, which left the message describing a number no longer on
  screen. That had been true since the card was first made editable.
  
  Three things carry the outcome now. A message appears in the corner of the
  window and clears itself. The field the method named is scrolled into view,
  given focus and marked as the invalid one, with the reason printed under it.
  And what was typed stays in the box, so fixing it means changing a digit rather
  than typing the whole thing again.
  
  The messages are new to the product generally, not only to this screen. The
  interface design has called for them since the beginning, for confirming a
  save, for offering an undo instead of an "are you sure" dialog, and for telling
  a screen reader that something happened. Nothing had ever built them.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`b57cd69`](https://github.com/open-okr/open-okr/commit/b57cd69ebba776ecd0c6ec9fdf3d444889b906e8) Thanks [@agungksidik](https://github.com/agungksidik)! - The rhythm and thresholds screen saves a card at a time, beside the card.
  
  It held 123 fields under one Save button 7,785px below the first of them, which
  is 9.6 screens. Changing the check-in grace at the top meant scrolling past
  seven other cards to commit it, with nothing on the way to say the edit had not
  been saved. Each of the eight cards is now its own form with its own Save,
  Reset and confirmation, and the card header stays in view while you are inside
  that card, so the button that commits a field is on screen whichever field you
  are in.
  
  The rest of the product was measured against the same rule before this changed.
  Thirty screens, and the rhythm screen was the only one where a submit button
  sat more than one screen from a field it governs. The two next longest settings
  screens already saved a card at a time and are untouched.
  
  Leaving a page with unsaved edits now asks first. Nothing in the product did
  that before, so a click on the sidebar threw the typing away without a word.
  The question is asked once per page however many forms it holds, and it knows
  the difference between a value that changed and a value that was typed and
  typed back.
  
  ⌘⏎ saves the form the cursor is in, on any form that opts into it. The keyboard
  reference has listed that since the interface was designed and nothing bound
  it.

- [#91](https://github.com/open-okr/open-okr/pull/91) [`d0e6dff`](https://github.com/open-okr/open-okr/commit/d0e6dff29da927f358813478a8ce7fabdfc2a98a) Thanks [@agungksidik](https://github.com/agungksidik)! - A suspended member sees why, instead of a crash page that blames the app.
  
  Signing in as a member whose access had just been suspended landed on
  "Something went wrong. We could not load your workspace. This is our fault,
  not something you did." on every page they tried next. The reassurance was
  wrong: the access-scoped reads that load the app shell correctly refuse a
  suspended member by design, and nothing caught the refusal before it fell
  through to the framework's generic error boundary.
  
  The shell now catches that refusal once, in the one place every
  authenticated page shares, and shows "Access suspended" with what to do:
  sign out, or ask an administrator if this looks wrong.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`864653a`](https://github.com/open-okr/open-okr/commit/864653aa140ab99804873a8375c7afaca782e2c7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Two form controls on detail pages now have names a screen reader can say: the
  quiet-hours start and end on a person's profile, and each member's role on a
  space's management card.
  
  Both were found by the accessibility scan, which now opens every goal, key
  result, space, session, task, person, initiative and document page on a real
  record, and the sign-in and password-reset pages signed out.

- [#96](https://github.com/open-okr/open-okr/pull/96) [`874953d`](https://github.com/open-okr/open-okr/commit/874953de7be23ca47074a9b4756f8ec590bba7ce) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Coach and the Champion see every goal that belongs to no space.
  
  A goal created through the API, the command line or an agent tool with a space
  but a different owner is stored in no space. The agents are given sight of
  spaceless goals by name, and that step checked the space the goal was sent
  with instead of the one it was stored in, so these goals were never checked
  or chased. They now are. Goals created on screen were not affected.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`bc1ddb0`](https://github.com/open-okr/open-okr/commit/bc1ddb0767182eb882c632c89184baa6f60edf7b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Aligning a goal under a key result is now checked the way aligning it under a
  goal always was. The key result has to belong to a goal you can see, and a goal
  can no longer be placed under one of its own key results, or under a key result
  of a goal below it, which made the alignment tree loop.

- [#91](https://github.com/open-okr/open-okr/pull/91) [`1590555`](https://github.com/open-okr/open-okr/commit/1590555cebb9c5a750a8ee7864156fb96b13d0e0) Thanks [@agungksidik](https://github.com/agungksidik)! - A personal invitation now only admits the address it was issued to.
  
  Registering through an invitation link checked only whether the token itself
  was still usable, never which address it named. A single-use invitation
  issued to one person could be used by anyone holding the link to register any
  address, on an instance where registration is otherwise closed to everybody
  without one. The registered account also never joined the inviting
  workspace: it silently fell through to a brand new workspace of its own,
  which is the same failure by a different name.
  
  Registering now refuses an address a personal invitation was not issued to,
  and an address outside a shared link's allowed domains, the same rule already
  enforced for somebody accepting an invitation while signed in.

- [#78](https://github.com/open-okr/open-okr/pull/78) [`535a687`](https://github.com/open-okr/open-okr/commit/535a68702b0210b71653f4f0cc3036791b54684a) Thanks [@agungksidik](https://github.com/agungksidik)! - An OIDC provider can be configured, and the AI spend cap is read.
  
  Two writes and reads ran on a connection with no tenant setting, which is the
  same class the row-level-security fixes closed in single sign-on and directory
  sync. Postgres answered correctly both times and nothing said so.
  
  `POST /api/v1/admin/sso` inserted with `current_setting('app.workspace_id')`,
  which raises rather than returning null when the setting is absent, so **no
  OIDC provider could be created on any instance, by any route**. The admin
  screen posts there and nowhere else, so everything downstream of a provider
  existing was unreachable: the sign-in buttons, the workspace a person lands
  in, and enforcement. Creation moved into `packages/core`, takes the workspace
  it is given and runs inside it, which is the shape directory-sync tokens have
  had since they were fixed.
  
  The per-workspace AI run cost cap was read unscoped against `workspaces`,
  which carries the tenant floor, so the read matched nothing and the hardcoded
  default of 2 USD took over. `agentRunCostCapUsd` has never had an effect: a
  higher cap was ignored and so was a lower one, while the screen that sets it
  reported success. Zero now means zero rather than unset.
  
  No migration. An instance that had set a cap will find it applied on the next
  agent run.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`89ce613`](https://github.com/open-okr/open-okr/commit/89ce613b2351bcde95efddc7484e5a710e84e886) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A file attached to a goal, task, check-in or document now opens for everyone
  who can read that item, not only for the person who uploaded it.
  
  The list of attachments already showed the file to colleagues, but the
  download refused them. Taking the file off again makes it private to its
  uploader once more.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`995442c`](https://github.com/open-okr/open-okr/commit/995442c4fd27080c1a798927a444181d53f75b03) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Backups on Kubernetes now run, include your files, and are proved to restore.
  
  - The Helm chart's backup job named a Kubernetes Secret the chart never
    creates, so every scheduled backup failed before it started. It now reads
    the chart's own Secrets, and uses the database admin address when one is
    set.
  - It now backs up the uploaded files as well, when they live on the chart's
    own volume. Files in object storage are the bucket's to keep.
  - Verifying a backup with `helm test` could never succeed, because of two
    faults in the verify job's script. Both are fixed.
  - On Docker Compose, `./openokr restore` stops the application while it
    restores. Before, it could not replace a database the running server was
    connected to.
  
  A restore drill now runs in continuous integration on both deployment
  targets.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`b146caa`](https://github.com/open-okr/open-okr/commit/b146caa7aec659452ba8a830d2ff34234321840e) Thanks [@agungksidik](https://github.com/agungksidik)! - A progress bar drawn beside a number above 100 now agrees with that number.
  
  A workspace may raise its progress ceiling as far as 200. Until now every bar
  was drawn on a 0-to-100 track whatever the value, so a goal at 150% filled the
  track completely and told a screen reader, through `aria-valuemax`, that 100 was
  the most there was, while the figure printed beside it said otherwise. Ten bars
  now carry their own maximum.
  
  Three of those had nothing to do with the ceiling and were wrong for longer.
  KPI achievement has been measured 0 to 200 since the KPI engine shipped, and the
  KPI grid, the KPI tree and the recovery board all drew it on a 0-to-100 track, so
  a KPI at 180 and one at exactly 100 produced the same bar.
  
  Four bars are deliberately unchanged: the cycle phase rail counts gates met out
  of the total and is genuinely a percentage, two draw a score on its own 0 to 1
  scale, and the last is the component gallery.
  
  Form controls are no longer smaller than 16px below the 768 breakpoint. Safari
  on iOS zooms the page when a smaller control takes focus and does not zoom back
  out, so tapping a field moved the layout somewhere nobody asked for.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`f027ac1`](https://github.com/open-okr/open-okr/commit/f027ac147668a978085e9eefe27ec4acd98df74f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A blocker left open past its clock now lands in the review inbox of the person
  it was escalated to, marked "Escalated to you". The Champion always told the
  coordinator and then the sponsor, but it never recorded who a blocker had been
  escalated to, so it never appeared on their list of what they owe.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`f51cec1`](https://github.com/open-okr/open-okr/commit/f51cec1b4542a3655571aa5acdc58145db793cdc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A blocker raised in a weekly session now reaches its owner's review inbox,
  and closing someone else's blocker or commitment needs access to their space.
  
  Every blocker, whether raised in a session's diagnose step or from a chat
  command, was stored without the goal it belongs to. The review inbox decides
  who may see a blocker by its goal, so it skipped every one of them, and
  "blockers you own" was always empty. New blockers record their goal, and
  `pnpm db:change` repairs the ones already stored.
  
  Resolving a blocker, handing it to someone else and closing commitments used to
  check only that the caller could edit something in the workspace. A member
  with no access to a space could act on its blockers and commitments if they had
  an id. Each is now checked against the space or goal it belongs to, and a
  commitment id that does not exist is refused rather than counted as closed.
  
  A blocker's 24-hour clock now follows the workspace's own blocker clock
  setting, as the board and the reminders already did.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`9a626e6`](https://github.com/open-okr/open-okr/commit/9a626e6643748226f52d3c72b455d618699e9941) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A calculated KPI no longer loses its value when a source is recorded mid-period.
  
  Recording a daily value on any day but the first of the month wiped the
  monthly total of any KPI calculated from it, because the recalculation looked
  for a month starting on that day, found none, and saved an empty value over
  the real one. Each calculated KPI now recalculates for its own period.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`f1a359b`](https://github.com/open-okr/open-okr/commit/f1a359b972a1c06b1cf8281c9d7650722f110615) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The server log no longer fills up with "The destination stream closed early".
  
  That error means a browser stopped reading a page before the server finished
  drawing it. Almost always it is the page's own prefetching, which reads a
  screen up to its loading state and cancels the rest, so nothing had failed.
  One test run logged more than a thousand of them, and real errors were lost
  among them. They are now left out of the log. Set `LOG_LEVEL=debug` to see
  them again, for example while checking whether a proxy is cutting responses
  off. Every other error is logged exactly as before.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`49a262e`](https://github.com/open-okr/open-okr/commit/49a262e844d382c9c73c5daf50100e86c6b35563) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Slack, Microsoft Teams, WhatsApp and Telegram webhooks no longer tell a
  caller which organisations are connected. A request for a Slack workspace,
  Teams tenant, WhatsApp number or Telegram bot nobody connected used to get
  200, and one with a bad signature 401, so anybody could list the connected
  ones without holding a secret. Every refusal is now the same empty 401, never
  sooner than a quarter of a second, and Meta's subscription check the same 403.
  A provider pointed at this instance with no connection here will now report
  failed deliveries rather than silently succeeding ones.
  
  A Teams token is checked against Microsoft's published keys before anything
  is looked up, and those keys are fetched once a day instead of on every
  message.
  
  Operators can tell the refusals apart on a new counter,
  `openokr_channel_inbound_refusals_total`, labelled by provider and reason.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`626fc14`](https://github.com/open-okr/open-okr/commit/626fc145bef3c44b58374c9fbbf557f189440a89) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The weekly session's confidence round works in a space that has turned team
  voting off, and shows the room its votes once they are revealed.
  
  With voting off, the facilitator could not confirm any key result, because the
  confirm form only appeared after a vote the product refuses in that space, so
  the session could never leave its first step. With voting on, revealing the
  votes showed nothing: the room now sees each vote and the team average, and the
  facilitator's dial starts from the average.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`ea76743`](https://github.com/open-okr/open-okr/commit/ea76743b21ceb2a968b7e98da4dd3385c234fb22) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An instance that has not set up mail no longer writes password-reset links,
  address confirmations or invitation links into its log.
  
  The console mail driver, the default until `mail.transport` is set to SMTP,
  now logs only the masked recipient and the subject in production, which is
  enough to see that mail is being attempted and going nowhere. A development
  machine still logs the whole message, because there the link is how a
  developer signs in.

- [#78](https://github.com/open-okr/open-okr/pull/78) [`d419107`](https://github.com/open-okr/open-okr/commit/d419107a13f32a6ff97fb500c306f9c5e889a80e) Thanks [@agungksidik](https://github.com/agungksidik)! - A copilot answer survives the page that asked for it.
  
  An answer used to exist only inside one HTTP response. Closing the tab, or
  reloading, stopped the run with it: there was nothing still going and nothing
  to come back to, and a long question was simply lost.
  
  The answer is now produced by a background job. Asking records the question and
  an empty answer together, the job writes the prose, and the panel subscribes to
  it. Reloading subscribes again, and a conversation reopened later holds the
  answer whether or not anybody was watching when it landed. While a run is going
  the answer is marked as still being written, so an empty bubble is never
  mistaken for a finished one.
  
  A run that ends early says why, in the conversation: no provider configured,
  a provider that would not answer, or a workspace whose AI cost cap says a run
  may not spend. The cap is now read before a token is spent rather than after.
  
  An instance that drains its own queue gets all of this. One started with
  `OPENOKR_RELAY=off`, which is how an operator moves the relay to its own
  process, answers inline exactly as before.
  
  Upgrading applies migration 0098. Nothing needs configuring.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`06a3d7b`](https://github.com/open-okr/open-okr/commit/06a3d7b22fb5d862299d57dd0dccd16b084b8c5f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A run started for a custom agent now actually runs, one task at a time, and
  the agents screen shows how far it got.
  
  Starting a run through the API, the command line or the agent endpoint wrote
  the run and nothing else, so it sat at its first task forever and said it was
  running. Starting one now queues its first step in the same save, and each
  step queues the next, so a run carries on after a restart from where it was.
  
  Every rule an agent works under holds at every step. It acts only inside the
  spaces, goals and KPI trees it is bound to. A write becomes a proposal in the
  review queue unless an administrator has let that agent write directly, and in
  sandbox mode nothing is saved at all. A read is never turned into a proposal.
  
  A run stops, with the reason written on it, when the agent is turned off, when
  the workspace has no AI provider for the agent's tier or its privacy settings
  let nothing reach the provider, when the per-run cost cap is zero, or when the
  workspace's or the agent's own AI budget is spent. The OKR Coach and the OKR
  Champion are unaffected and keep working with AI switched off.
  
  A task that names an action the product does not have is refused when the run
  is started, rather than failing later or waiting in the review queue as a
  proposal nobody could apply.

- [#94](https://github.com/open-okr/open-okr/pull/94) [`801efd0`](https://github.com/open-okr/open-okr/commit/801efd0dcc3ec6a10bf2f05a9544e3e49b115523) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:change` runs the data changes again.
  
  pnpm 11 has a `change` command of its own, so the script opened pnpm's prompt
  instead of running anything. It now names `run` explicitly. This is the command
  an upgrade tells you to run to seal identity-provider tokens stored before they
  were encrypted.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`bbdade3`](https://github.com/open-okr/open-okr/commit/bbdade311735a26f95050ec65760433b80382a93) Thanks [@agungksidik](https://github.com/agungksidik)! - Documentation an administrator can follow without reading the repository.
  
  `docs/README.md` is the index, sorted by who you are rather than by how the
  product is built: installing, administering, or running the practice.
  
  The install quickstarts cover one server with Docker Compose, Kubernetes with
  Helm, and the managed cloud, each written from what the deployment actually
  does. The Compose page says what the first `up` generates, what it waits for
  and why, which commands you will use afterwards, and the one consequence of
  changing the instance's address later.
  
  The administrator guide covers people and access, security, settings and
  operations: who can get in, what happens when somebody leaves, which settings
  change behaviour, and how backups, upgrades and key rotation work.
  
  The user guide, the OKR handbook and the API reference follow.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`eb528f5`](https://github.com/open-okr/open-okr/commit/eb528f54b78fb63fc206c755c1961712e7f3e3fe) Thanks [@agungksidik](https://github.com/agungksidik)! - The browser suite reports its own flakiness.
  
  Vitest has recorded every test that passed only after a retry since the
  flakiness gate shipped. Playwright retries once in continuous integration and
  recorded nothing, so a spec that failed and recovered was indistinguishable
  from one that passed first time: a green run, no record, and nobody learns the
  spec is rotting.
  
  That is how two specs came to be failing about one run in four without anybody
  noticing until the suite was run eleven times in a single day.
  
  The end-to-end suite now writes the same report the unit shards do, with the
  same identifiers, so one merge and one quarantine list cover the whole
  repository. It is written locally too, because a report that exists only in
  continuous integration is a report nobody can check before pushing.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`e3ae8cd`](https://github.com/open-okr/open-okr/commit/e3ae8cd803d6178c9b384c9c3b574e0d970599bc) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The document editor has its base styles in production again.
  
  The editor used to add its own small stylesheet to the page as it opened, and
  the instance's security policy, which only allows styles it served itself,
  refused it. So every document page logged a policy error in the browser, and
  the editor ran without the rule that keeps runs of spaces as typed. The same
  rules now ship in the application's own stylesheet, and nothing is refused.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`d7ae42e`](https://github.com/open-okr/open-okr/commit/d7ae42e657306b9f6edb6dd917840bd296ca6cd7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every screen can be reached on a phone.
  
  Below tablet width the sidebar hides itself and a bottom tab bar takes over.
  That bar held four destinations and nothing else, so on a phone KPIs, Spaces,
  the board, initiatives, sessions, the scorecard and admin could only be reached
  by typing an address. A More tab now opens everything else, grouped as the
  sidebar groups it. It closes when you choose, when you press Escape, or when
  you tap outside it.

- [#76](https://github.com/open-okr/open-okr/pull/76) [`6fe3c39`](https://github.com/open-okr/open-okr/commit/6fe3c391316d074f45e9009de586356894664b08) Thanks [@bedddev](https://github.com/bedddev)! - One workspace's import no longer holds up everybody else's notifications.
  
  Side effects wait in a queue that was drained oldest first. That meant an
  import writing forty thousand rows put every other workspace's check-in
  reminder, digest and chat message behind forty thousand jobs, and nothing was
  misbehaving: the queue was simply first come, first served.
  
  The queue is now drained a turn at a time. Each workspace's oldest waiting job
  goes first, then each workspace's next, and so on. A workspace that just ran
  an import still gets through all of it, it just stops being first forty
  thousand times running.
  
  **Nothing slows down on an instance with one busy workspace.** When there is
  nobody to be fair to the order is exactly what it was, so a self-hosted
  deployment pays nothing for a problem it does not have.
  
  **The database connection pool has a ceiling it never had.** Every deployment
  has been running on the ten connections the database library picks by
  default. It is now twenty, which is the number this product measured itself
  needing, and `OPENOKR_DB_POOL_MAX` changes it.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`235da5f`](https://github.com/open-okr/open-okr/commit/235da5f2bca0834be5c3526c0fc7fe23c0f3fe81) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The FlowyTeam importer now names every source table it does not read.
  
  The connector checked that fifteen FlowyTeam tables existed, then read none of
  them and said nothing, and it never looked at time logs at all. So a company's
  objective discussions, KPI sharing, key result files, task categories, time
  logs, points and several settings were left behind without a word. That is the
  silent drop the importer is never supposed to make.
  
  Every run, the dry run included, now counts each of those tables for the
  company being imported and names every one that holds rows, with the count and
  a sentence on what it holds and why it is not imported yet. The summary at the
  top of the report says how many there are. A table with no rows for the company
  is not mentioned. Nothing new is read beyond one count per table, and the
  source is still opened read-only.
  
  Whether to import each of them is an open decision. The import guide lists them
  with where each could land in OpenOKR, or says there is nowhere for it.
  
  An instance missing a table nobody reads, such as an older FlowyTeam without
  discussion tables, is no longer reported as a domain that will import nothing.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`cc5892b`](https://github.com/open-okr/open-okr/commit/cc5892b3029d87cc30055aa82787038425fe3df4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A guest who opens a screen that reads the whole workspace is taken to their
  spaces instead of an error.
  
  A guest is invited into one space. The Work Map already sent them to their
  spaces, but eight other screens, among them Check in, Cycle, Goals, KPIs,
  Scorecard and Activity, showed "We could not load" instead. Every one of them
  now does what the Work Map does. The goals on a guest's own space page, which
  failed to draw for the same reason, are drawn with the method's standard terms
  and progress ceiling.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`0fd23fe`](https://github.com/open-okr/open-okr/commit/0fd23fe82bb08cc461efcf6d47c0306096e5f65c) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKR handbook, the user guide and a generated API reference.
  
  The handbook is the practice itself, written for the person running it rather
  than for the person building the product: how to write an objective that is a
  destination instead of a delivery, how the four-step weekly session works and
  what the five blocker types are for, and what the quarterly cycle's eight
  phases, six publish gates and eleven review stages actually require.
  
  Every threshold it quotes is checked against the registry the product reads
  those numbers from, so the handbook cannot drift from what the product does.
  
  The API reference lists all 345 actions and is generated from the contract,
  which is itself generated from the action registry. The page cannot drift from
  the surface it describes.
  
  The user guide says what each screen answers, and the importer pages cover both
  importers and the rules they obey: read-only at the source, a dry run by
  default, safe to run twice, and nothing derived taken on trust.

- [#95](https://github.com/open-okr/open-okr/pull/95) [`9afd55e`](https://github.com/open-okr/open-okr/commit/9afd55e58318413d1e8249e1d12c138e240fbfac) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Helm chart upgrades a release installed before the virus-scan settings
  existed.
  
  `helm upgrade --reuse-values`, which the restore runbook uses, keeps the old
  release's values and does not add the chart's new defaults. The deployment read
  `scan.clamd.host` as a path, so on such a release the upgrade failed to render
  before anything rolled out. It now reads the block as optional, and a release
  without it simply has no scan, which is the default anyway.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`ffc4622`](https://github.com/open-okr/open-okr/commit/ffc46229b30252c21b97c69bdb72381a498b9277) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The tokens an identity provider issues when somebody signs in are now
  encrypted in the database.
  
  Signing in through an OIDC provider stores three tokens on the person's
  account: an access token, a refresh token and an ID token. They were kept
  exactly as the provider issued them, so a database dump or a backup carried
  live credentials for the organisation's own identity provider. They are now
  sealed under the instance's root key, the same way AI provider keys, channel
  credentials and SSO client secrets are, and opened only on the server when a
  sign-in or a token refresh needs them. `./openokr rotate-key` re-wraps them
  with everything else.
  
  Tokens stored before this release stay readable and are sealed by a data
  change. Run `pnpm db:change` once after upgrading, with
  `OPENOKR_ENCRYPTION_KEY` in the environment. An instance nobody has signed
  into through OIDC has nothing to seal. Until it runs, the next sign-in through
  the provider replaces a person's tokens with sealed ones anyway.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`88cb67b`](https://github.com/open-okr/open-okr/commit/88cb67b6459a9ddbb7ed8ddac45a06b04885afc0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Assigning a task to the person who imported it, or handing them an imported
  initiative or space, no longer fails with a database error.
  
  An import gives the person running it edit access to what it creates, so it
  can finish writing the rows it started. Giving that same person the task or
  the initiative later granted the access a second time, and the database
  refused the duplicate. The existing grant is now raised to the higher level
  instead.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`57e3531`](https://github.com/open-okr/open-okr/commit/57e35316e984c8c07ea3d95511705b6473bd9d90) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An initiative's work now counts as linked work for every key result it serves.
  
  The board's "Linked work" figure used to count only the tasks that named a key
  result, so a key result moved by an initiative showed no work behind it. It now
  also counts the tasks of each initiative linked to the key result. A task linked
  both ways counts once, and a dropped initiative adds nothing.
  
  The rail beside the board lists the key results a card's initiative serves as
  well as the one the card names, and only those whose goal the reader can see.
  The Coach's divergence finding reads the same count, so an initiative whose
  tasks are all done behind a number that has not moved is reported the way
  finished tasks already were.
  
  The measured progress is unchanged. Linked work is still a separate figure
  beside it and never moves it, and the trend forecast still reads measured
  values only.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`1252cd4`](https://github.com/open-okr/open-okr/commit/1252cd4b9ca26980634fd523af6e34d169d24072) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A key result drafted on the cycle screen can now name its owner and due date.
  
  The quality check that asks for a baseline, a target, a due date and an owner
  failed on every key result drafted in the browser, because the form offered
  neither. New key results now default to the objective's champion and the
  cycle's last day, and existing ones can be changed in place. The starter
  template gives its key results an owner and a date too, so a fresh workspace
  no longer starts with failing checks. An owner must be a member of the
  workspace, and a due date must be a date. Agents and unclaimed members are no
  longer offered as champions, reviewers or owners.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`e1a0ac1`](https://github.com/open-okr/open-okr/commit/e1a0ac1bce5361e81e9ca930b3881f9a0a2ddf79) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The coach's KPI recovery messages now reach people in three cases where they
  went nowhere.
  
  A KPI measured only against its standing target, with no target recorded per
  period, never earned its recovery proposal: every period read as having no
  data. A KPI owned by the whole workspace told nobody when it left its
  corridor; it now tells the workspace's administrators. And the message saying
  a recovery can close was never sent, because the check that decided to send it
  also marked it as already sent; it now arrives once.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`872db06`](https://github.com/open-okr/open-okr/commit/872db06a08a9b62ee2206db0907afb78e3903e63) Thanks [@agungksidik](https://github.com/agungksidik)! - Everything a release needs that was not already automated.
  
  The release machinery has been complete since the signing and provenance work:
  a tag verifies, builds, signs, publishes, verifies its own signature from
  outside, attaches a bill of materials and packages the chart. What was missing
  was the human half.
  
  `docs/runbooks/release.md` is the maintainer's runbook: where the version
  number comes from, what each job proves, and the three checks nobody else will
  do afterwards. A clean-machine install, an upgrade from the previous release,
  and a chart install into a cluster are the acceptance criteria for a launch and
  none of them is something a tag's own workflow can check.
  
  `docs/runbooks/announcement.md` is the text to post, marked where it changes.
  
  `docs/runbooks/good-first-issues.md` says what makes one, and lists the ones
  that are open. Tasks from the implementation plan are deliberately never
  labelled that way: they have a Definition of Ready and design gates behind
  some of them, and they are not an introduction to the project.
  
  A workflow now comments on a pull request whose commits are missing their
  sign-off, naming which commits and the two commands that fix it. The gate
  itself is unchanged; a first-time contributor used to meet a red cross on a job
  named "Licences and sign-off" and had to read the log to find out which of the
  two it was.
  
  Issue templates for bugs and features, with the security policy linked from the
  chooser so a vulnerability does not arrive as a public issue.

- [#78](https://github.com/open-okr/open-okr/pull/78) [`13c03d7`](https://github.com/open-okr/open-okr/commit/13c03d76edea4650a9f0abd513ef9a9182785fa7) Thanks [@agungksidik](https://github.com/agungksidik)! - The lifecycle helper works from Git Bash on Windows.
  
  `./openokr rotate-key` failed on a module that was never missing when it was
  run from Git Bash with Docker Desktop. That shell rewrites an argument shaped
  like an absolute path before handing it to a native program, so the path to the
  rotation script inside the container arrived with the shell's own install
  directory spliced into it. The same rewrite reached the restore path and both
  blob copies.
  
  Nothing about a Linux host changes: the two variables that switch the rewrite
  off are read by that one shell and ignored everywhere else.
  
  `deploy/docker/secrets/` and `deploy/docker/backups/` are ignored by git now.
  Running the documented backup command from inside a checkout used to leave an
  encrypted database dump, and an interrupted run used to leave the instance root
  key, sitting untracked where git offers to commit them.

- [#74](https://github.com/open-okr/open-okr/pull/74) [`93b4ec7`](https://github.com/open-okr/open-okr/commit/93b4ec7eaabe191afe9cf58f36946860624d98a3) Thanks [@agungksidik](https://github.com/agungksidik)! - Every screen tells you it is loading, including the ones that were not part
  of the application yet.
  
  Signing in, the first-run wizard, onboarding and following an invitation all
  left the page you came from on screen while the next one was fetched, with
  nothing moving to say anything was happening. Those screens draw their own
  card rather than sitting inside the sidebar and the topbar, and the rule that
  decided which screens got a loading state was tied to where an error would
  draw instead of to whether you were waiting. The two are separate questions
  and are now answered separately.
  
  The skeleton matches the screen it stands in for: a centred card where the
  screen is a centred card, a panel where the screen is a panel. A full-width
  placeholder resolving into a small centred form is a bigger jump than no
  placeholder at all.
  
  **Plan and seats and Support access have icons in the admin list.** They were
  the only two sections without one, so they read as two labels in a column of
  illustrated rows.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`b3ea0fb`](https://github.com/open-okr/open-okr/commit/b3ea0fb3043146b025696cd649963adeec9cbf79) Thanks [@agungksidik](https://github.com/agungksidik)! - A member who did not create the workspace can open their own screens again.
  
  `settings.readWorkspaceSettings` returns the whole stored settings map and is
  declared full access, which is right for an admin card. Eight screens that are
  not admin screens called it: the Overview and the welcome screen for one
  onboarding flag, and the activity feed, a goal, the KPI list, a KPI, a person
  and a space for the workspace timezone.
  
  Provisioning gives every member edit on the workspace and reserves full for the
  founder, so a colleague who was invited rather than one who signed up met an
  error page on all eight.
  
  `settings.readForMember` is the fix. It is declared view and returns a named
  list of the two keys those screens need, rather than a filter over the stored
  map: a filter would make the next setting somebody adds member-visible until
  somebody noticed. The admin map is unchanged and still requires full access.
  
  The goal screen had a second cause of the same kind. It read every AI
  provider's configuration, including a masked key hint, to answer whether the
  draft assist could offer anything. `ai.readAvailability` answers that with one
  boolean and carries no provider, key, hint or status in it.
  
  A self-hosted instance published on any port other than 80 can also sign in
  now. The lifecycle helper wrote a bare `http://localhost` into the instance's
  public address whatever port it was serving on, and authentication then refused
  every browser sign-in because the origin a browser sends carries the port. The
  smoke test drives the instance with curl, which sends no origin at all, so it
  had always passed; it now checks the written address instead.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`b257cd8`](https://github.com/open-okr/open-okr/commit/b257cd85713c0eff1278b0f94df3900d5c3de1c4) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The "outcome, not output" check on an objective now reads its rows in the
  method's own order.
  
  The check is first match wins, and it asked about an output verb anywhere in
  the sentence second to last. So "Grow revenue so that we can launch in Europe"
  passed on its why and never met the warning the method gives for output
  language. The method's order now applies, with one agreed change to the
  method itself: a sentence shaped like an end state is recognised first, since
  the method's own example of one contains an output verb. The conformance check
  now compares every condition table in order, so the two cannot drift apart
  again.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`4c2ae18`](https://github.com/open-okr/open-okr/commit/4c2ae18865a3958c337ac18f17cd41c7dd7024a3) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A sent invitation no longer leaves its token and email address behind.
  
  The queue that sends email and chat messages kept every row forever, and an
  invitation's row held the raw invitation token and the invitee's address. Both
  are now removed the moment the email is sent, and a daily job deletes sent and
  given-up rows after 30 days. `outbox.retentionDays` (or
  `OPENOKR_OUTBOX_RETENTION_DAYS`) changes the window, and 0 keeps every row.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`3cf2b24`](https://github.com/open-okr/open-okr/commit/3cf2b2406c9269b0320353d5a8c7f662e088a73d) Thanks [@agungksidik](https://github.com/agungksidik)! - The product no longer quotes document section numbers at the people using it.
  
  Forty-eight pieces of text across nine screens cited a clause: "The §4 lists",
  "Stretch honestly (§1 principle 4)", "The corridor defaults to the §11
  registry". Each now says the same thing in ordinary words. Counted in a browser
  before and after: twenty-five of these were visible across the product, and
  none is now.
  
  Four labels showed raw HTML in the middle of a sentence. A dropdown read "each
  member&apos;s own channel" where it meant "each member's own channel". All four
  are fixed, and the sweep found no others.
  
  The Malay translation of these lines still carries the English wording, as it
  did before. Writing the Malay is a separate piece of work rather than something
  to invent while renaming things.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`9818deb`](https://github.com/open-okr/open-okr/commit/9818debb168a472bac9cf79aba6c299c19a3aa0a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Progress bars show their real value.
  
  Every progress bar on a page that came from the server drew completely full,
  whatever it stood for: a key result at 0%, a quality score of 79%, a cycle with
  no phase finished. The page's security policy blocked the inline width each bar
  carries, so the bar filled its track. The policy now allows inline style
  attributes, while style sheets still need the page's own one-time key.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`532d127`](https://github.com/open-okr/open-okr/commit/532d12714f52232fc37cc024bebd73b60bca3585) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An agent's proposal is now decided on the Review screen, by the person it is
  for.
  
  The Champion drafts an overdue check-in for a goal's champion, and proposes a
  recovery objective to a KPI's owner when the metric stays out of its corridor.
  Review listed the drafted check-in as something the champion owed, but its
  button opened the administrators' agent screen. Anybody who was not an
  administrator was turned away there, so they could not publish their own
  drafted check-in. The recovery proposal was worse off: it was listed for
  nobody at all.
  
  Each proposal now sits on its own row in Review. The row shows what applying
  it would change and whether AI wrote the words, with Apply and Dismiss beside
  it. A proposal the Champion sent you in a reminder is yours to decide, and
  nobody else sees it as something they owe. Any other agent proposal goes to
  the people who can edit what it changes. Applying runs the change in your
  name, with your own access, exactly as if you had made it yourself. Only a
  person can apply or dismiss a proposal: an agent never approves its own.
  
  The administrators' queue on the agents screen is unchanged. Both decisions
  are also available to the API and the command line as `proposals.apply` and
  `proposals.dismiss`.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`7848026`](https://github.com/open-okr/open-okr/commit/7848026803de9c48f7cbd203a4e2a2a4f0f92253) Thanks [@agungksidik](https://github.com/agungksidik)! - A key result value that runs to nine digits can be read and typed.
  
  Values are stored in an unbounded `numeric` column and nothing in the product
  caps them, so a measure in rupiah, impressions or units has always been able to
  reach a hundred million. Nothing rendered one legibly. Every key result value
  was printed without grouping, which puts `100000000` one glance away from
  `10000000`, and the inputs that accept them were narrow enough to hold five of
  the nine digits somebody was typing.
  
  The goal detail, the check-in composer, the drafting board, the Work Map panel
  and the review's scoring evidence now group the integer digits of every value,
  baseline and target, and the six inputs are wide enough to show a whole one.
  
  Grouping is done by counting digits rather than by locale formatting, because
  locale formatting rounds to three fraction places by default and would have
  displayed a stored value the product never held.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`4a54678`](https://github.com/open-okr/open-okr/commit/4a5467870b88a0ab485f65457349f0b3d2c953ad) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The last phase of a cycle, "Review and learn", can now complete. It reads
  whether every key result has its score from the quarterly review and whether
  the review's retrospective holds a note, and names whichever is still missing.
  Before, it said both could not be read, on every cycle.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`59a0292`](https://github.com/open-okr/open-okr/commit/59a0292db3d81a0dad2455f4f5df12015ffee8be) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Review count in the sidebar updates while a page is open. When somebody
  publishes a check-in you review, or an agent proposes something for you, the
  number changes within a couple of seconds instead of waiting for the next
  navigation.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`2eeb168`](https://github.com/open-okr/open-okr/commit/2eeb1689f2bcf54734a61626d0b183b4c26b29ce) Thanks [@agungksidik](https://github.com/agungksidik)! - Rules, assists, schedules and channels are named on screen instead of being
  listed by their internal identifiers.
  
  The nudge volume page listed forty-five rules as `checkin.overdue` and
  `quality.sandbagging_draft`. It now says "Check-in overdue" and "Draft targets
  look too safe". The AI console names each assist by what it does for you rather
  than by the function that does it, the agents page says "Every week" instead of
  `schedule.weekly`, and a nudge in your inbox or your review queue says which
  rule sent it in words. So does the label a screen reader announces on each rung
  of an escalation ladder.
  
  Counted across twenty-seven screens: sixty-seven of these were on display, and
  three are now. Those three are not internal names. Two are what the AI models
  are called, and the third is part of a web address an operator has to copy
  exactly.
  
  Nothing about what is stored changed. Every message, every nudge record and
  every audit entry still carries its rule key, and the build still refuses a
  message that cites a rule the method does not define. One consequence worth
  knowing: an administrator reading the method document now matches a row on
  screen by its name rather than by its key.

- [#78](https://github.com/open-okr/open-okr/pull/78) [`1338c0a`](https://github.com/open-okr/open-okr/commit/1338c0aa63443e927e6171af45d302a99e6a0e90) Thanks [@agungksidik](https://github.com/agungksidik)! - A SAML provider can be configured from the admin screen.
  
  SAML sign-in shipped with no way to switch it on. The form wrote OIDC columns
  only, so a SAML connection could be created by editing the database and by no
  other means, and the sign-in path built for it was unreachable.
  
  Three things were in the way and all three are fixed.
  
  The screen now asks which protocol first and shows that protocol's fields.
  A SAML provider takes a sign-on URL, the identity provider's issuer and its
  signing certificate, with an optional audience. What may be stored is decided
  in one place for both protocols, so a refusal names the field to correct
  rather than the database constraint that caught it. A certificate is parsed
  rather than checked for a shape, because a string that is not a certificate
  satisfied the column and would have failed at somebody's sign-in instead. A
  certificate pasted without its BEGIN CERTIFICATE header is accepted, since
  that is how one copied out of a metadata document looks.
  
  Each SAML connection now prints this instance's entity ID, its reply URL and
  the address of its metadata document, which is what an identity provider asks
  for to configure its own side. The document is served after the next restart,
  the same restart every connection on this screen already waits for.
  
  The derived provider table the SAML plugin reads was never written by any
  running instance, so a configured provider could not answer a sign-in. It is
  brought in step at boot and again whenever a connection is created.
  
  Enforcement covers SAML. An enforced domain whose provider speaks SAML could
  not sign in by any route: the password was refused because enforcement claimed
  the address, and the provider was refused because the sign-in was read as a
  local factor. Both SAML paths are recognised now, and the sign-in page starts
  a SAML sign-in the way the protocol requires rather than sending it through
  the OIDC one.
  
  No migration.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`eb4754f`](https://github.com/open-okr/open-okr/commit/eb4754f8f0c030adbf6f16520263035a37263d47) Thanks [@agungksidik](https://github.com/agungksidik)! - An identity provider's SCIM requests now reach the instance.
  
  Every request the directory sent was answered with a redirect to the sign-in
  page, which an HTTP client reads as success at status 200. A provider carries a
  bearer token and no cookie, and the SCIM surface had never been added to the
  list of paths that authenticate themselves. It authenticates itself: a request
  without a live token is refused with 401 in SCIM's own error shape.
  
  Provisioning also works on an invitation-only instance, which is the kind that
  runs a directory. The exception a directory-sync token carries was being set in
  one copy of the server's own code and read in another, so the registration rule
  refused every account with "this instance is invitation-only".

- [#92](https://github.com/open-okr/open-okr/pull/92) [`3b03980`](https://github.com/open-okr/open-okr/commit/3b039802898831b1ce761553929176d2125120fa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Search and the copilot's semantic search find a workspace's content after it
  has been moved in from an archive. The import wrote every goal, key result,
  KPI, document and comment, and nothing rebuilt the search or embedding index
  for them, so a moved workspace searched as empty until each item was edited.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`3cf2b24`](https://github.com/open-okr/open-okr/commit/3cf2b2406c9269b0320353d5a8c7f662e088a73d) Thanks [@agungksidik](https://github.com/agungksidik)! - The rhythm and thresholds screen reads as settings rather than as the method
  document.
  
  Fifty-three small "METHOD §3.1" labels sat beside the parameters on that one
  page. They are gone. The sentence explaining what each number does stays, and
  several of those name their own section in passing, so the trail to the
  document is shorter rather than absent.
  
  Every place the screen said "canon" now says "default". It meant the value the
  method ships with, which is what "default" says to anybody who has not read the
  method document.
  
  A workspace can now add its own words to the six quality word lists the coach
  matches on. Type them into the box under each list, comma separated, and they
  are used alongside the built-in terms rather than instead of them. A team that
  runs in another language, or that says "rollout" where the list says "launch",
  can teach the coach its own vocabulary.
  
  The built-in terms cannot be removed, and that is the method's rule rather than
  a limitation of the screen: emptying a list would switch off the quality check
  that reads it, which is a change to the practice rather than a setting.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`d525c02`](https://github.com/open-okr/open-okr/commit/d525c02e236c160cc298484950ce29c8fed756a8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A check-in submitted through Slack's form is no longer lost on an instance
  whose database role cannot bypass row-level security.
  
  Every Slack slash command opens a form, so the form is the main way to check
  in from Slack. Finding who submitted it asked the database without saying
  which workspace it was for, and a correctly restricted database answers that
  with nothing, so the check-in was dropped without a reply. It only worked on
  installs that ran as a database superuser, which none do now.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`4c705f3`](https://github.com/open-okr/open-okr/commit/4c705f31e7b67b43f6054dee12c5b6ce258a8f3e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The single sign-on screen in administration lists only this workspace's
  connections.
  
  It used to list every connection on the instance, so an administrator could
  see the names, email domains and enforcement of other workspaces' identity
  providers. On a self-hosted instance with one workspace nothing changes. On an
  instance with several, each administrator now sees their own.

- [#77](https://github.com/open-okr/open-okr/pull/77) [`adb03dd`](https://github.com/open-okr/open-okr/commit/adb03ddb616ee33bceb34eab4af061310b404024) Thanks [@agungksidik](https://github.com/agungksidik)! - Single sign-on and directory sync can now read their own configuration.
  
  Both features shipped with a tenant-only row-level security policy on tables
  whose reads run before any workspace is known. The application role is
  `nosuperuser nobypassrls` and owns nothing, so those reads returned nothing on
  every instance with a correctly provisioned database:
  
  - No SSO provider was loaded at boot, so none was ever configured.
  - No SSO button appeared on the sign-in page.
  - Every SCIM request resolved to no workspace and answered 401, and a
    workspace could not issue a SCIM token in the first place.
  - Every directory sync log line was refused, and the refusal was swallowed.
  
  Nothing failed loudly, because a read returning no rows is what a correct
  tenant floor looks like from above.
  
  Two policies fix it, and both keep the floor rather than lifting it.
  `sso_connections` gains a select-only policy for the provider list, which is a
  list rather than a row and is the only key in the product that names no row;
  it opens that one table, cannot write, and the client secrets in those rows
  stay envelope-encrypted. `directory_sync_tokens` admits one row through the
  digest of the bearer token the caller already holds, the same arrangement API
  tokens have used since the REST surface shipped, and its write check stays
  scoped to the workspace.
  
  Upgrading applies migration 0094. An instance that had configured an identity
  provider and seen nothing happen will find it working after the next restart.

- [#98](https://github.com/open-okr/open-okr/pull/98) [`8b5f402`](https://github.com/open-okr/open-okr/commit/8b5f402415bb7f2faf456e12a710faa464390f72) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A single sign-on connection can be changed, turned off and removed from Admin,
  Single sign-on.
  
  The screen could add a connection and nothing else, so correcting a client ID,
  replacing a client secret, taking a misbehaving provider off the sign-in page
  or retiring one meant somebody running SQL on the database. Each connection
  now has Edit, Turn off or Turn on, and Remove.
  
  Edit opens the same form, filled in. The client secret is never sent back to
  the browser: leave it blank to keep the stored one, or type a new one, which is
  sealed under the root key like the first. The provider ID cannot be changed,
  because it is part of the callback address your identity provider already
  holds, and the form says so.
  
  Turning a connection off takes it off the sign-in page and refuses sign-ins
  through it, and turning it on restores it as it was. Removing one asks first.
  Turning off or removing a connection that enforces single sign-on hands its
  domains back to passwords, and the question names those domains before it
  happens.
  
  Every change works from the next sign-in, within a few seconds, with no
  restart. Each is recorded in the audit log with the administrator who made it,
  and is available to the API and the command line as `sso.listConnections`,
  `sso.updateConnection`, `sso.setConnectionEnabled` and `sso.removeConnection`.
  
  A removed connection's provider ID can be used again. The database kept it
  taken, so a connection removed and added back under the same ID was refused.

- Single sign-on can be turned off in a frozen workspace, a new client secret
  can be set over the API, and removing a connection says it cannot be undone.
  
  - A frozen or read-only workspace still lets an administrator turn a single
    sign-on connection off and on again, so a compromised identity provider can
    be shut out during an incident. Editing or removing one still waits until
    the workspace is active.
  - The API and the command line now seal a new SSO client secret, or a new AI
    key, the same way the screen does. Before, they refused one.
  - The question before removing a connection now says plainly that it cannot
    be undone.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`c419159`](https://github.com/open-okr/open-okr/commit/c419159086018fd88d5dc63794992c44d5736f82) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A single sign-on connection works from the next sign-in, with no restart.
  
  An OIDC provider added on Admin, Single sign-on used to reach nobody until the
  server restarted, and on a deployment with several server processes, until
  every one of them had. The first SAML provider on an instance waited too, and
  so did its metadata document. A provider changed or removed in the database
  went on answering sign-ins the old way until the same restart.
  
  Each server process now checks for a changed connection every few seconds and
  rebuilds its sign-in client when it finds one. The process that saved the
  change sees it at once, and the others within a few seconds. A new client id,
  new endpoints or a new certificate are used by the next sign-in, and a removed
  or disabled provider refuses it. Nobody already signed in is signed out.
  
  Renaming the instance still reaches authenticator apps and passkey prompts at
  the next restart, as the General screen says.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`83115ae`](https://github.com/open-okr/open-okr/commit/83115ae8575d1e4ca7185b2847e6bdd16df6213b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A dependency between two goals can be removed in the alignment studio.
  
  Linking two goals was one click on the canvas, and there was no way to take
  the link apart again. Selecting a goal now lists its dependencies by the other
  goal's title in the details panel, each with a Remove for anybody who can edit
  either end.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`c878230`](https://github.com/open-okr/open-okr/commit/c87823099a1e7e053373da11c2e82e5f4a2790e8) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Docker image builds on a machine with 8 GB of memory or less.
  
  `docker build` ran out of memory during Next's own type check on a default
  Docker Desktop, and would have on the 4 GB server the install guide
  recommends, which since the guide changed is also where self-hosters build
  the image. The image build now skips that step. The same type check still
  stands in front of every image: continuous integration runs it on every change
  and on every release tag before an image is built.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`2fca2c7`](https://github.com/open-okr/open-okr/commit/2fca2c7fd4b6d49e1c66eac7ffb0903f3375bb6b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The product no longer tells people that finished parts of it are missing.
  
  The first-run wizard, the first screen of every install, said chat channels
  and the AI provider were "Not in this build", long after both had shipped. It
  now says both are optional, which is true: channels are connected per
  workspace after setup, and every feature works without an AI provider. When a
  deployment-wide provider is configured, the wizard names it.
  
  The cycle screen said parts of each phase "arrive at" internal task numbers,
  and four other screens and one API description did the same. All of them now
  say plainly what could not be read, or what the screen is for.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`597cb39`](https://github.com/open-okr/open-okr/commit/597cb399078dc18621007edfbfc7429e725fd8fa) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The sign-in page no longer tells anybody which organisations use single
  sign-on on this instance.
  
  The list of single sign-on providers the sign-in page reads is public, because
  nobody on that page has signed in. It returned every enabled connection on the
  instance with its workspace id, its email domains and whether it enforces
  single sign-on, and it drew every one as a button. On a self-hosted instance
  that is one organisation's own sign-in page. On a shared instance it was a list
  of every customer and their identity provider.
  
  On a shared instance the page now shows no provider until you type your
  address, and then only the one for your domain. A self-hosted instance still
  shows its own providers straight away. Either way the page learns a provider's
  name and protocol and nothing else.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`db64154`](https://github.com/open-okr/open-okr/commit/db64154f80e9f4468593a3c0d8efcf66fed091eb) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `/api/status` answers an uptime monitor, as it was designed to.
  
  The status endpoint was built for monitoring and meant to need no sign-in, but
  it was never added to the list of addresses that do not. A monitor asking it
  was sent to the sign-in page, which answers with a 200, so every monitor
  reported a healthy instance whatever state it was in.

- [#92](https://github.com/open-okr/open-okr/pull/92) [`95d067b`](https://github.com/open-okr/open-okr/commit/95d067b41e88dd886181a4b53a6e90b9d96e3b24) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The rhythm streak counts weeks in which a space held its check-in, as the
  method defines it, and a week with none breaks it.
  
  It counted every closed session of any kind, so a monthly review added a week
  and two check-ins in one week added two, and nothing ever broke it: a space
  silent for a month still showed its old number. A monthly or quarterly close
  also added a point of 0.0 to the weekly confidence trend, drawing a collapse
  that never happened. Weeks are now read in the workspace's own timezone rather
  than UTC.

- [#93](https://github.com/open-okr/open-okr/pull/93) [`523b9d7`](https://github.com/open-okr/open-okr/commit/523b9d7cf289970bf8d45182a1f717d5fbed465f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The browser tab shows an icon, a target in the brand indigo, and
  `/favicon.ico` no longer answers 404 on every page.

- [#91](https://github.com/open-okr/open-okr/pull/91) [`9e3b35b`](https://github.com/open-okr/open-okr/commit/9e3b35b3da28f984212ba1dbc857a37a4bbd87d4) Thanks [@agungksidik](https://github.com/agungksidik)! - The Work Map now shows a workspace's own renamed terms, not just the canon.
  
  Renaming Objective to Goal on Admin, Rhythm and Thresholds, Terminology
  saved and survived a reload, and every screen kept saying Objective
  regardless: the setting had a write path and no read path anywhere in the
  application. The Work Map and the goals explorer, which share the same
  table, now read it back. A single word gets an abbreviation from its own
  first letters (Objective stays OBJ, a rename to Goal reads GOA); a
  multi-word term takes one letter per word, the same rule Key result already
  read as KR.
  
  The other thirteen renameable terms, and the many other screens that name
  "objective" or "key result" outright, still read the canon word. Reading
  every one of them back is a larger piece of work across many screens, not
  attempted here.

- [#87](https://github.com/open-okr/open-okr/pull/87) [`bc78b67`](https://github.com/open-okr/open-okr/commit/bc78b67ab454f843d722d8cb2110ebd2fe51140f) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Seven places that ignored a workspace's own thresholds now read them.
  
  A workspace can tune its method thresholds on the rhythm settings page, but
  several screens and writes used the standard values regardless:
  
  - A new KPI's healthy and watch corridor.
  - The confidence dial in a session. It also labelled 0.4 as "Low", which the
    method calls medium; its shortcuts are now Critical, Medium and High.
  - The goal page's strength score colours.
  - The weekly digest's blocker clock.
  - The impact a carried-forward item gets in the next cycle.
  - The number of annual strategies phase 0 asks for.
  - The status given to a check-in imported from FlowyTeam.

- [#83](https://github.com/open-okr/open-okr/pull/83) [`486c3b7`](https://github.com/open-okr/open-okr/commit/486c3b76b5097625cdf205d07e8e24aa288aa903) Thanks [@agungksidik](https://github.com/agungksidik)! - The branding card looks like a card, and the quality word lists can be read.
  
  The branding admin screen was still the scaffolding it shipped with: a label, a
  line break, a bare input and two browser-default buttons. Tailwind's reset
  strips an input's border, so the one setting on that screen appeared as grey
  placeholder text with no visible field to type in, and the two buttons appeared
  as two lines of plain text. The general settings card had the same problem and
  was rebuilt; this was the copy that pass missed.
  
  It now uses the same card, field and button treatment, with the two controls on
  one row rather than stacked, a swatch showing the colour in force, and a field
  that refuses a value the server would refuse anyway instead of appearing to
  save it.
  
  The rhythm and thresholds screen printed the six quality word lists as one
  paragraph of JSON: 148 terms of quotes, brackets and commas that ran past the
  right edge of the card. They are now six named lists with their term counts,
  and they wrap. They stay read-only, which was a deliberate choice rather than
  an omission.

- [#84](https://github.com/open-okr/open-okr/pull/84) [`58245ae`](https://github.com/open-okr/open-okr/commit/58245ae7a73b04b2dcc0097b5dbfcb598064c2e6) Thanks [@agungksidik](https://github.com/agungksidik)! - `pnpm uat:personas --inbox <address>` gives a fresh workspace the seven
  Northwind people as members who can sign in, for the manual acceptance test.
  
  Each persona joins through a workspace invitation the founder issues, the same
  path somebody clicking an invitation link takes, and the link is revoked when
  the run ends. Their addresses are plus-addresses on the one inbox given, so a
  password reset reaches a mailbox a tester can read. Titles, managers, spaces
  and goals are left empty, because those are what the test builds by hand.
  
  The command refuses a workspace that has anybody in it besides its founder and
  these seven, and a second run changes nothing. `deploy/staging/seed.sh` runs it
  against a Docker Compose stack started with the new `compose.staging.yaml`
  overlay, which publishes Postgres on the loopback address only.
  `deploy/staging/deploy-staging.sh` does the whole deployment in one command:
  it checks the host, builds the image from the same checkout, starts the stack
  with the overlay, and seeds once the setup wizard has run.
  
  `./openokr up` no longer refuses a second stack on the same host. Its check
  for "a database volume but no secrets" looked for the default project's
  volume whatever `COMPOSE_PROJECT_NAME` said, so a demo or staging stack beside
  a normal install was refused over a volume that belonged to the other one.

- [#78](https://github.com/open-okr/open-okr/pull/78) [`18ee23f`](https://github.com/open-okr/open-okr/commit/18ee23f145f0bc7d0952da0aedf171d68be2b7bc) Thanks [@agungksidik](https://github.com/agungksidik)! - Every sentence on screen is one message again.
  
  Moving the interface's text into the message catalogue split every sentence
  that had a number or a name in the middle of it. A catalogue held entries like
  "at", ", and" and "minutes. A shorter window means more messages", each one a
  piece of a sentence fixed in English word order by the markup around it. A
  translator handed "at" has no way to know what it attaches to, let alone where
  their own language puts it.
  
  193 messages now carry named holes, so a sentence is whole and the hole goes
  wherever the language needs it. Nothing a reader sees has changed, with two
  exceptions: on the device approval page and the workspace import card, one word
  that was styled inline is no longer styled, because styling a word inside a
  sentence means cutting the sentence at that word.
  
  A check refuses a new message rendered beside a value, so the pile cannot come
  back.
- Updated dependencies []:
  - @openokr/adapters@0.1.0
  - @openokr/agents@0.1.0
  - @openokr/config@0.1.0
  - @openokr/core@0.1.0
  - @openokr/method@0.1.0
  - @openokr/ui@0.1.0
