# @openokr/core

## 0.12.0

### Minor Changes

- [#269](https://github.com/open-okr/open-okr/pull/269) [`dd66314`](https://github.com/open-okr/open-okr/commit/dd663140907f9cb46f2b0e23ca5db6b9c5586a8b) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `cycle_calibrations` table is dropped (migration 0177). `workflow.read` no longer returns the `calibration` key, which has been `null` since 0.11.0. The person export no longer lists calibration notes, and phase 6 of the cycle screen no longer has a branch for a recorded calibration.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`feb6e41`](https://github.com/open-okr/open-okr/commit/feb6e4148f5865e7a112c86af2ac8cc284ff960d) Thanks [@agungksidik](https://github.com/agungksidik)! - The sample company can be removed. A workspace that loaded it from the setup wizard sees a Sample company card on Admin, General, with a preview of what goes, what people wrote on sample rows that goes with it, and what is kept. Removing it soft-deletes the sample people, spaces, goals, KPIs and sessions in one step and writes one audit row. Real goals are kept, and so is a sample space that holds a real goal, KPI, task, initiative or session; a pointer they held to a sample row is cleared or passed to the person removing it. Migration 0180 adds the sample ledger, and a data change records the sample in workspaces that loaded it before this release, from their audit trail.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462) Thanks [@agungksidik](https://github.com/agungksidik)! - The request service behind signing up and signing in from an AI agent: start, status, cancel and the approval decision, with the mail through the outbox, the instance audit rows, and twelve new instance settings under `auth.agentSignIn` with working defaults (on, a 15-minute link, 5 starts per caller an hour, 3 open per address and per session, 20 new workspaces an hour). A scheduled job removes finished requests every hour.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`40b5b46`](https://github.com/open-okr/open-okr/commit/40b5b4619429017a2f13af6e90e563ed707d8462) Thanks [@agungksidik](https://github.com/agungksidik)! - An approved agent sign-in now completes on the agent's next poll: the account is made through Better Auth (verified, with no password given), its workspace is made by the same sign-up hook the web uses, and an agent token is minted for a year that stops working after 90 days unused. A token minted before this release never expires for being unused.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`7780c95`](https://github.com/open-okr/open-okr/commit/7780c95518089643561de6cd8c9609753587a8e2) Thanks [@agungksidik](https://github.com/agungksidik)! - An AI agent that holds only a person's email address can now sign them in at `/api/mcp?signin=email`. With no token, that address answers `initialize`, `ping`, the lists and three tools, `account.startSignIn`, `account.signInStatus` and `account.cancelSignIn`; every other request is refused with the same 401 as before. Once the person approves from the mail, the same session works with no `Authorization` header, through the agent token the sign-in minted, and is refused as soon as that token is revoked or the session sits idle for `auth.agentSignIn.sessionIdleHours`. Plain `/api/mcp` still refuses every request without a token, and its 401 now names the sign-in address. An agent token's `initialize` now opens a recorded session too, with the client's name and version, and session ids are signed so one the server did not issue is refused.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`26d4165`](https://github.com/open-okr/open-okr/commit/26d41655399ebbe3e8b31da0db15a6bc937c9ccf) Thanks [@agungksidik](https://github.com/agungksidik)! - The OAuth consent screen signs a visitor in by email. At `/oauth/authorize` with nobody signed in, "Continue with your email" asks only for an address: the approval mail's link and the number the waiting page shows approve the request, and the waiting page then sends the browser to the client's redirect with an authorisation code. No password is typed and no browser session is created. "Sign in with a password instead" stays below it, and an instance that cannot send mail, or that takes no sign-ins from agents, sends the visitor to sign in as before. A sign-up that waits for its confirmation mail now returns to the page it started from once the address is confirmed.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`8b10f5f`](https://github.com/open-okr/open-okr/commit/8b10f5f10853878fc9cfbc87debc060ea8d10123) Thanks [@agungksidik](https://github.com/agungksidik)! - A fresh self-hosted instance can be set up from an AI agent. `account.startSignIn` takes the deployment's setup code on an instance nobody has claimed: no mail is sent, and the first status poll makes the first account and its workspace. A wrong code answers `SETUP_CODE_WRONG` and counts against the caller's sign-in limit. A claimed instance answers that it is already set up. Instance settings are now registry actions, so REST, the command line and an agent can call them as well as the screens: `instance.finishSetup`, `instance.setRegistrationPolicy`, `instance.setEmailVerification`, `instance.rename`, `instance.setLanguage` and `instance.setAgentSignIn`. Only the instance administrator may call them, which is a member with full access in the instance's first workspace. On a managed cloud they are not offered to agents and are refused. Finishing the setup wizard now also requires that administrator. Admin > General gains an Agent sign-in card beside Registration, for the instance administrator.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`5a5eff9`](https://github.com/open-okr/open-okr/commit/5a5eff9de4786dedfc6b05a70241fc2fd4e10cdc) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent connected to a new workspace is told what to do first. A new read tool, `workspace.setupChecklist`, lists what is left to set up (name and time zone, rhythm, cycle, first objective, first key result, first check-in, a second person, and the plan on a cloud) with the tool that does each step. It stores nothing. The agent server can also send an `instructions` string at `initialize`, built from the tools the connection is offered.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`36ad5a7`](https://github.com/open-okr/open-okr/commit/36ad5a7d61b5f8d498227fb3ed5e25afe13f2df0) Thanks [@agungksidik](https://github.com/agungksidik)! - A seventh MCP toolset, `setup`, is offered by default beside `core`. It holds the first-day tools: `workspace.rename`, `settings.updateWorkspaceGeneral`, `rhythm.update`, `invitations.createPersonalLink`, `practice.applyProfile`, `people.updateOwnProfile`, `workspace.finishOnboarding`, `workspace.setupChecklist` and `workspace.applyStartingTemplate`. A connection that names no toolset now sees 72 tools instead of 63. Naming `?toolsets=` still replaces the default.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`7a5e9a8`](https://github.com/open-okr/open-okr/commit/7a5e9a8f1134ea9d8fc1bf892571d9c01a17f25c) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent can read the plan and hand over the payment address. `billing.summary`, `billing.startCheckout`, `billing.openPortal` and `billing.buyCredits` are on the agent surface, in the `setup` toolset. They return only the address of a page the payment provider hosts, so a call spends nothing. Changing a plan stays off the surface.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`82dc6a1`](https://github.com/open-okr/open-okr/commit/82dc6a1a32f16b7fc16c8febf4bc8ca0e9c3064b) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent signed in with an agent token can ask for more scope for a while. A session bound to an agent token that calls a tool above its scopes is told which scope it lacks and to call `account.startSignIn` with the wider scopes. The person gets a mail at the account's own address and approves on the same page as a sign-in. That one session then holds the approved scopes for `auth.agentSignIn.stepUpMinutes` (60 by default); the token itself never changes. Such a session also lists the tools it would need to ask for, each description beginning "Needs your approval first.". An OAuth grant calling a tool above its scopes now gets HTTP 403 with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…"`, so a hosted client asks again. Admin, Agent connections shows "May delete until HH:MM" on an agent token whose session stepped up, and ending the connection ends it. `account.startSignIn` no longer requires `email` in its schema; signing in still needs it.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`b5348ee`](https://github.com/open-okr/open-okr/commit/b5348ee9592edfbe8d853425c80fcc26a2b4da8f) Thanks [@agungksidik](https://github.com/agungksidik)! - `okr login --url <instance> --mcp` now gets an agent token for `okr mcp` from the same browser approval as the script token, so nobody copies one by hand. The approval page names each kind of token being asked for, and the audit row names them too. A plain `okr login`, and every older `okr`, still receives a script token alone (migration 0179).

### Patch Changes

- [#276](https://github.com/open-okr/open-okr/pull/276) [`be3adf2`](https://github.com/open-okr/open-okr/commit/be3adf29f030c177a526aad01f218e75fe4376ce) Thanks [@agungksidik](https://github.com/agungksidik)! - Mails about your own account are written in your language: confirming your address, changing your sign-in email, and deleting your account. They were always written in the instance's default language. A confirmation mail follows the page you signed up on. English is used when no language is known.

- [#279](https://github.com/open-okr/open-okr/pull/279) [`c6ef29e`](https://github.com/open-okr/open-okr/commit/c6ef29e0c0b69dd532b1fe16059af10a2335480c) Thanks [@agungksidik](https://github.com/agungksidik)! - A mail about an AI agent sign-in that has nothing to approve, such as one to an address that was not invited, no longer has the subject "Approve your AI agent". It says "About a sign-in request on" your instance instead, in every language.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`cc5cf02`](https://github.com/open-okr/open-okr/commit/cc5cf029b3281666a9059864dc5da295bd79b171) Thanks [@agungksidik](https://github.com/agungksidik)! - A wrong password when deleting your account, or when changing your password, now says "That password was not right." instead of showing a server error. The check no longer depends on which copy of the error class the build bundled.

- [#279](https://github.com/open-okr/open-okr/pull/279) [`49c3e43`](https://github.com/open-okr/open-okr/commit/49c3e43f5096b445cb647e1980bd00e642e27787) Thanks [@agungksidik](https://github.com/agungksidik)! - With AI on, the OKR Champion no longer drafts a check-in for an overdue objective whose owner has no account. Nobody could receive the draft, so it was thrown away and paid for again every hour. A Champion run's log now counts only the proposals that run made, not the ones already waiting.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`d00031b`](https://github.com/open-okr/open-okr/commit/d00031b1c519aa89b1b1cafdf80ce85eb9f738da) Thanks [@agungksidik](https://github.com/agungksidik)! - Grouped notifications go by the channel each person chose. They always went by mail. "In the product only" now sends nothing, and Slack, Teams, Telegram and WhatsApp receive the list there. A chat account that cannot be reached falls back to the person's main channel and then to mail, and so does WhatsApp outside its 24-hour window.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`6a53cb1`](https://github.com/open-okr/open-okr/commit/6a53cb17ae309aabc592035a79d633b44a8be7d0) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `kpi_shares` table is dropped (migration 0176). KPI shares have lived in access bindings tagged `share` since 0.10.0, and nothing has read the table since 0.11.0.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`ad02508`](https://github.com/open-okr/open-okr/commit/ad025080ee09d7a71aac79610137f59a4dc86d60) Thanks [@agungksidik](https://github.com/agungksidik)! - A reminder in the inbox says which kind it is. Sessions have their own label and filter, and blocker, KPI and cycle reminders are filed as reminders. They no longer sit under check-ins, whose label now reads "Check-in" rather than "Reminder". A data change files the reminders already in the inbox the same way.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`da36120`](https://github.com/open-okr/open-okr/commit/da36120c586a4379c5f63c3600649ac1db0b749a) Thanks [@agungksidik](https://github.com/agungksidik)! - An objective's first check-in now waits for its cycle to be running: the cycle has started and the set is published, or the team publication window has closed. An objective written weeks before its cycle is no longer overdue when the cycle begins. Publishing a set inside the window counts again for its objectives that have no check-in. After the first check-in nothing changes.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`24f0464`](https://github.com/open-okr/open-okr/commit/24f0464ac17dd100bd2a8725e93990317b986334) Thanks [@agungksidik](https://github.com/agungksidik)! - A mention is mailed at once when the person's settings say "immediate", which is the default. The inbox item was always written, but no mail followed. Somebody mentioned once is now told about later comments on the same subject as a watcher, not as mentioned again. Mentions written before this release are not mailed afterwards.

- [#277](https://github.com/open-okr/open-okr/pull/277) [`22cff66`](https://github.com/open-okr/open-okr/commit/22cff6629c1e48da2552aa3f9c23acb008f1441d) Thanks [@agungksidik](https://github.com/agungksidik)! - Objectives drafted by AI pass the quality checks more often: an outcome without figures, two to five key results, and effects instead of activities. A long draft is no longer cut off and lost. A workspace with its own version of the prompt keeps it.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`7502d49`](https://github.com/open-okr/open-okr/commit/7502d4985a2c02272ad5db9329f8c8e96303f11d) Thanks [@agungksidik](https://github.com/agungksidik)! - The "your password was changed" mail is written in the person's language. After a reset it follows the page the password was reset on. It was always written in the instance's default language.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`6139d07`](https://github.com/open-okr/open-okr/commit/6139d0788d546633688c44ab31ff40f8f016c3bc) Thanks [@agungksidik](https://github.com/agungksidik)! - An instance stops recording sweeps that did nothing: notification digest drains, blob sweeps, channel log sweeps and agent tool call sweeps. Reopening a check-in draft records nothing either. Rows already written stay.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`1015e65`](https://github.com/open-okr/open-okr/commit/1015e65774459a12c6d9d401115f124f40802a02) Thanks [@agungksidik](https://github.com/agungksidik)! - Publishing the check-in that a period owed now settles its reminders. The reminders about that objective are recorded as acted on and their inbox items are marked read, for everyone who received one. An extra update before the period, or an edit of a published check-in, changes neither.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`330ec1d`](https://github.com/open-okr/open-okr/commit/330ec1d17fbd4b5904fdf5fd2e04ed5e01e056e9) Thanks [@agungksidik](https://github.com/agungksidik)! - An upgrade marks older duplicate reminders in the inbox as read, keeping the newest one unread for each person, subject and kind of rule. Nothing is deleted. Mentions, comments and snoozed items are left as they are.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`f69b85e`](https://github.com/open-okr/open-okr/commit/f69b85ed083627e73236a4e49b491d462fde8290) Thanks [@agungksidik](https://github.com/agungksidik)! - The Champion drafts a check-in once for each due date. Before, an objective that stayed overdue made one paid model call every hour and discarded the result. A pending draft is reused, and a draft somebody dismissed is not drafted again for that due date.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`62a7757`](https://github.com/open-okr/open-okr/commit/62a77571f86f3110a2f5916ae6ca95b880fd0e3c) Thanks [@agungksidik](https://github.com/agungksidik)! - A held reminder is recorded once. Before, a member past the weekly ceiling gained a held row and an inbox item on every hourly run. Now there is one row in each deduplication window, more only when the escalation step rises, and no second inbox item while an unread one for the same subject exists.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`f7c0186`](https://github.com/open-okr/open-okr/commit/f7c01868df0d872da1de5ad10d132acb3fe3122a) Thanks [@agungksidik](https://github.com/agungksidik)! - A scheduled Champion or Coach run that did nothing no longer records a run, activity, audit or outbox row. Contract change: `agents.runChampion` and `agents.runCoach` answer `runId: null` for such a run.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`0466e01`](https://github.com/open-okr/open-okr/commit/0466e01368198199df485c56f1f5060ad0d1e8c1) Thanks [@agungksidik](https://github.com/agungksidik)! - The activity feed no longer shows housekeeping. Notification digest drains, blob sweeps, channel log sweeps and agent runs the system started stay out of the feed and send no live refresh to open feeds. A scheduled run that reminded somebody, made a proposal or found something still updates the review count and an open OKR tree. A run somebody started by hand still appears. Rows already written disappear from the feed too, because the filter is on the read.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`2b0346d`](https://github.com/open-okr/open-okr/commit/2b0346def046ce6ac678502b25e558f6d93f7728) Thanks [@agungksidik](https://github.com/agungksidik)! - Reminders go to people only. An agent, or a member with no user account, is no longer addressed, so no reminder is recorded as sent to somebody who cannot read it. A coordinator or sponsor in that position is skipped, and the space manager covers for the coordinator.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`a24e85a`](https://github.com/open-okr/open-okr/commit/a24e85aedd4af049c1c2bae4a48a9e9abd149db6) Thanks [@agungksidik](https://github.com/agungksidik)! - A late check-in is escalated only when the next step reaches somebody new. Before, a person who also held the reviewer and coordinator roles was told again at each step that the matter had been escalated, and that reminder passed their quiet hours. It now stays at "overdue", once a day.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`ab14fc1`](https://github.com/open-okr/open-okr/commit/ab14fc161fde6685587b95ffacb3d76320b629f6) Thanks [@agungksidik](https://github.com/agungksidik)! - Mail and chat are held for a member who has stopped. After 14 days without activity, or two of their check-in periods where that is longer, reminders reach the inbox only and the daily summary is not sent. The weekly digest still goes. Anything the member does ends it. Set it under the rhythm settings; 0 days turns it off.

- [#273](https://github.com/open-okr/open-okr/pull/273) [`aabc830`](https://github.com/open-okr/open-okr/commit/aabc8304ebedea7b93a6a629898163ee9daf316a) Thanks [@dependabot](https://github.com/apps/dependabot)! - Runtime libraries move to their latest minor and patch releases: the Anthropic, Google, OpenAI and AWS clients, Stripe, Better Auth, TipTap, nodemailer, OpenTelemetry, the agent protocol SDK, pg-boss, mysql2, TanStack Query and the spreadsheet readers. `hono`, which the agent protocol SDK brings, moves past GHSA-fchq-xxfc-3c5m.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`c399375`](https://github.com/open-okr/open-okr/commit/c3993753e65a23fce56e7f363d3935026e208f38) Thanks [@agungksidik](https://github.com/agungksidik)! - On a self-hosted instance, only a member with full access in the instance's first workspace may change instance-wide settings on Admin > General: the instance name, the default language, the registration policy, email confirmation and the update check. Until now the owner of any workspace could, which on an instance open to sign-ups meant anybody who signed up. Other workspace owners no longer see the instance group on that page, and the actions answer them not-found. A managed cloud is unchanged: its operator decides these settings.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`05f97a7`](https://github.com/open-okr/open-okr/commit/05f97a70144a5a5d192882d29b959d311d317971) Thanks [@agungksidik](https://github.com/agungksidik)! - Migration 0178 adds the record an AI agent's sign-in request lives in, `agent_sign_in_requests`, with its row-level security policy. An MCP session may now be bound to an agent token instead of an OAuth grant, and a token may expire after a number of days unused. Every existing session and token keeps its meaning.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`d4fa4cb`](https://github.com/open-okr/open-okr/commit/d4fa4cb3b2796ce07a87bdf42f43f9bb7fb3d483) Thanks [@agungksidik](https://github.com/agungksidik)! - A public approval page at `/agent-approval` (S-52): a person opens it from the mail their AI agent caused, sees which agent asked, when, for which address and what it will be able to do, and approves by typing the two-digit number the agent shows. "This was not me" refuses. A second factor or single sign-on is explained with no Approve button. The page signs nobody in, sends no referrer and is not cached or indexed.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`ae3ec27`](https://github.com/open-okr/open-okr/commit/ae3ec279091a78a5a93e75f9861ecb198c62becb) Thanks [@agungksidik](https://github.com/agungksidik)! - An invited person can join from their own AI agent with only their email address. When an agent starts a sign-in for an address with an open personal invitation, the mail asks to join the inviting workspace, and on approval the invitation is accepted as it is on the web. A full workspace refuses the join and tells both the invited person and the inviter by mail. An agent may also pass the invitation's own token to `account.startSignIn`, which joins without a mail when the address has no account yet; an address that has one approves from its mail. An approval holds for the invitation it named and ends when that invitation is revoked. The invitation mail now says how to join from an agent. Migration 0181 adds the address lookup and a new refusal value.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`613740a`](https://github.com/open-okr/open-okr/commit/613740aa76fb93f9a2a9b3037c7b8c6b314d551a) Thanks [@agungksidik](https://github.com/agungksidik)! - A person with an open personal invitation who signs in by email on the OAuth consent screen now joins the inviting workspace instead of getting a workspace of their own, and the client's grant names that workspace. A full workspace refuses the join and mails the invited person and the inviter, as the agent sign-in does.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`5c10afb`](https://github.com/open-okr/open-okr/commit/5c10afbf14beab76f4dd9e47fc675671d80b02fd) Thanks [@agungksidik](https://github.com/agungksidik)! - Loading the sample company again after removing it no longer fails with "The sponsor must be an active person". The loader now finds the person running it by their account instead of taking the first row of the directory, which could be an agent.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`9d0b281`](https://github.com/open-okr/open-okr/commit/9d0b28164a7ee5c95af3a658a010accf3c1d9ada) Thanks [@agungksidik](https://github.com/agungksidik)! - A starting template makes the person applying it the champion and owner of what it creates. It took the first row of the member directory, which has no order, so an agent or a colleague could be named instead.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`249e2fe`](https://github.com/open-okr/open-okr/commit/249e2fe914ed53687b86382738525c8f8e332400) Thanks [@agungksidik](https://github.com/agungksidik)! - Applying a starting template is now a registry action, `workspace.applyStartingTemplate`, so REST, the command line and an agent can do what the welcome wizard does. The wizard calls it. Behaviour in the browser is unchanged.

- [#269](https://github.com/open-okr/open-okr/pull/269) [`3021561`](https://github.com/open-okr/open-okr/commit/3021561f484900166b19139e73693699e142122f) Thanks [@agungksidik](https://github.com/agungksidik)! - An OAuth grant without the `destructive` scope that calls a write tool whose nested action is destructive, such as `proposals.apply` on a proposal that deletes a goal, now gets HTTP 403 `insufficient_scope` with the `WWW-Authenticate` challenge, the same answer as a direct destructive call, so the client asks the person again. Nothing of the call is committed. Agent tokens keep their tool error.

- [#276](https://github.com/open-okr/open-okr/pull/276) [`5b3dd89`](https://github.com/open-okr/open-okr/commit/5b3dd8996206ec8eab3c8ce969a2fea401b49cbc) Thanks [@agungksidik](https://github.com/agungksidik)! - Device logins that were used, refused or expired more than an hour ago are now removed by an hourly job. Tokens already issued and the audit trail stay. A terminal polling an old code is told to start another login.
- Updated dependencies [[`6a53cb1`](https://github.com/open-okr/open-okr/commit/6a53cb17ae309aabc592035a79d633b44a8be7d0), [`dd66314`](https://github.com/open-okr/open-okr/commit/dd663140907f9cb46f2b0e23ca5db6b9c5586a8b), [`feb6e41`](https://github.com/open-okr/open-okr/commit/feb6e4148f5865e7a112c86af2ac8cc284ff960d), [`ad02508`](https://github.com/open-okr/open-okr/commit/ad025080ee09d7a71aac79610137f59a4dc86d60), [`da36120`](https://github.com/open-okr/open-okr/commit/da36120c586a4379c5f63c3600649ac1db0b749a), [`330ec1d`](https://github.com/open-okr/open-okr/commit/330ec1d17fbd4b5904fdf5fd2e04ed5e01e056e9), [`ab14fc1`](https://github.com/open-okr/open-okr/commit/ab14fc161fde6685587b95ffacb3d76320b629f6), [`05f97a7`](https://github.com/open-okr/open-okr/commit/05f97a70144a5a5d192882d29b959d311d317971), [`ae3ec27`](https://github.com/open-okr/open-okr/commit/ae3ec279091a78a5a93e75f9861ecb198c62becb), [`b5348ee`](https://github.com/open-okr/open-okr/commit/b5348ee9592edfbe8d853425c80fcc26a2b4da8f), [`5b3dd89`](https://github.com/open-okr/open-okr/commit/5b3dd8996206ec8eab3c8ce969a2fea401b49cbc)]:
  - @openokr/db@0.12.0
  - @openokr/method@0.12.0
  - @openokr/config@0.12.0
  - @openokr/formats@0.12.0

## 0.11.0

### Patch Changes

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace archive imported into a workspace that already exists now keeps who could see what. Goals, spaces, tasks and KPIs the source shared with everyone stay shared with everyone, and a person matched by email keeps the goals they champion or review and the tasks assigned to them. Before, the import skipped the bindings that named the workspace's standard group or that person's own group, so those objects arrived visible to nobody.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace archive taken before 0.10.0 now imports with every KPI visible to its owner and the workspace's members. The import gives each KPI that arrives without an access context its own, with the standard and owner bindings, adds the two missing bindings to a spaceless KPI that arrives with an agent-only context, and moves the KPI's feed rows onto that context. The import report counts them under `kpiAccess`.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`fd324e3`](https://github.com/open-okr/open-okr/commit/fd324e300e3f2245db0d821e261277fb172bc0e4) Thanks [@agungksidik](https://github.com/agungksidik)! - The cycle screen's phase 6 no longer shows a mid-cycle calibration recorded before 0.2.0. `workflow.read` answers `calibration: null`, and the key goes in 0.12.0. A workspace archive leaves the retired `cycle_calibrations` table out. A person's own data export still includes the calibration notes they wrote.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`8930af7`](https://github.com/open-okr/open-okr/commit/8930af7d554da7c2e3a296155b9db448be1ef7fb) Thanks [@agungksidik](https://github.com/agungksidik)! - The `guided` field is gone from the documented input of `goals.create` and `goals.addKeyResult` (REST, command line and agent tools). It had been accepted and ignored since 0.2.0. A client that still sends it is not refused.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - KPI access is decided one way only: by the KPI's own access context. The 0.10.x fallback that let any member read a KPI with no context of its own is gone. Upgrading runs data change 0038 first, which gives every KPI its context, and an archive import does the same for what it brings. A 0.9.x Helm deployment must be scaled to zero before the upgrade (see the upgrade runbook, "0.10 to 0.11").

- [#244](https://github.com/open-okr/open-okr/pull/244) [`2d16b26`](https://github.com/open-okr/open-okr/commit/2d16b268ad05e542be2973612998a41100cf4d8d) Thanks [@agungksidik](https://github.com/agungksidik)! - A person a KPI is shared with now gets an inbox notification, "A KPI was shared with you at view" (or edit), in their own language. It also reaches mail or chat when their notification settings route role notifications there. A repeat share at the same level, a lowered level and an imported share tell nobody. The workspace feed keeps its own wording.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90) Thanks [@agungksidik](https://github.com/agungksidik)! - The retired `kpi_shares` table is no longer read. A workspace archive leaves it out, and the personal data export no longer names it. An archive from 0.10.x that still lists the table imports as before. The table stays in the database until 0.12.0 drops it.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`ea354ed`](https://github.com/open-okr/open-okr/commit/ea354ed227e4c13d5b1a47215253b83e730e58a6) Thanks [@agungksidik](https://github.com/agungksidik)! - The review inbox, the notification list and every signed-in page read the reader's language with fewer database statements. The member's and the workspace's language come back in one statement instead of five, and a page resolves it once per render instead of once per caller. Which language is chosen does not change.

- [#244](https://github.com/open-okr/open-okr/pull/244) [`1af1e30`](https://github.com/open-okr/open-okr/commit/1af1e30e9c7a5a06f3e8396b5837ae3df4a7000f) Thanks [@agungksidik](https://github.com/agungksidik)! - The horizon note, run and revisit lines on the cycle guidance rail, the AI budget refusals, and the OKR Coach's and the OKR Champion's lines in the agent run log now read in the member's language. Coach and Champion runs written before this release keep their English log. Labels returned through the API stay English.
- Updated dependencies [[`f7b9006`](https://github.com/open-okr/open-okr/commit/f7b90069b936a90dbfcb4bbd0dc14f1b37776256), [`a2eb111`](https://github.com/open-okr/open-okr/commit/a2eb111ffa56815fc134ffe2f014fe79f92cfe90), [`0fbe602`](https://github.com/open-okr/open-okr/commit/0fbe6025720763178e3cd94a62ec18dafc4ca801), [`1af1e30`](https://github.com/open-okr/open-okr/commit/1af1e30e9c7a5a06f3e8396b5837ae3df4a7000f)]:
  - @openokr/db@0.11.0
  - @openokr/formats@0.11.0
  - @openokr/config@0.11.0
  - @openokr/method@0.11.0

## 0.10.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.10.1
  - @openokr/db@0.10.1
  - @openokr/formats@0.10.1
  - @openokr/method@0.10.1

## 0.10.0

### Minor Changes

- [#223](https://github.com/open-okr/open-okr/pull/223) [`a9a048e`](https://github.com/open-okr/open-okr/commit/a9a048ea2ab6f7548a44d9376f18baaa4338fba3) Thanks [@agungksidik](https://github.com/agungksidik)! - Every new KPI gets its own access context, and changing a KPI's owner needs manage access on it.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`6352556`](https://github.com/open-okr/open-okr/commit/63525564572542f699c86b1f3afdcdbf2b3e5a80) Thanks [@agungksidik](https://github.com/agungksidik)! - A guest sees only the KPIs shared with them, on every screen, search, export, copilot and MCP path.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`fdf0695`](https://github.com/open-okr/open-okr/commit/fdf069573c55c0f070aa00649125fecc347fe184) Thanks [@agungksidik](https://github.com/agungksidik)! - Recording on a KPI follows access on that KPI; deleting readings and recovery actions still need the workspace role.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`00423dc`](https://github.com/open-okr/open-okr/commit/00423dc550b3c7d033813228d477df5dd929c789) Thanks [@agungksidik](https://github.com/agungksidik)! - KPI owners share a KPI with a person at view or edit, and anyone who can view it sees who it is shared with.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`5557516`](https://github.com/open-okr/open-okr/commit/5557516aee0ac8cb18e96600cdbb80ac8cc359d5) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io importer carries per-person KPI shares and refuses to write until broader visibility is accepted.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e7b8026`](https://github.com/open-okr/open-okr/commit/e7b80262f46e6f5010b2ba53fcd9c6a528ed7a0d) Thanks [@agungksidik](https://github.com/agungksidik)! - The KPI page shows who a KPI is shared with and lets its owner share it.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace admin can connect OKRI.io over OAuth with PKCE, approved by an OKRI.io company admin, and disconnect it again. The access token is envelope-encrypted, re-wrapped by `pnpm keys:rotate`, never logged and never returned, and a disconnect revokes it at OKRI.io. Migration 0174 adds `import_connections` with row-level security. Three new instance settings: `OPENOKR_FLOWYTEAM_URL` (empty means https://okri.io, and `off` hides the connect step), `OPENOKR_FLOWYTEAM_CLIENT_ID` and `OPENOKR_FLOWYTEAM_CLIENT_SECRET`.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`397c1f2`](https://github.com/open-okr/open-okr/commit/397c1f26c66efc7907c9ec6b2290eaf2fbc3276f) Thanks [@agungksidik](https://github.com/agungksidik)! - A connected workspace can preview and run the OKRI.io import from the server: `imports.flowyteamPreview` and `imports.flowyteamRun` record the run and queue a background job, which reads OKRI.io's read-only export over HTTPS (`POST /api/export/v1/query`, `GET /api/export/v1/files/{id}`), runs the same engine as `pnpm import:flowyteam`, and publishes progress per domain. A real run past ten minutes continues in a follow-up job from its next domain. The run is refused before any write when the latest preview named KPIs that will become more visible and the admin did not accept that, when OKRI.io runs another version of the query catalogue, when OKRI.io no longer accepts the token (the connection then reads as revoked), and when `OPENOKR_SCHEDULER=off` means nothing would run the job. `imports.listRuns` gains `via` (`export` for these runs). Every catalogue statement that is read in pages now has a deterministic order, so the catalogue version changes and OKRI.io must deploy the export build that carries it.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`17d9a5c`](https://github.com/open-okr/open-okr/commit/17d9a5c2ae9410720d054b7c8aa57817fdbb5563) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin > Import gains a card for importing from OKRI.io: connect, see what is brought across, preview, import, then invite the people who came across. The preview shows what will be added, what is already here and what is skipped, names KPIs that will become more visible and holds the import until the admin ticks that they accept it, and lists what changed on the way in and what is not brought across. Progress shows live while the background job runs, and the page can be left. After an import, the invite step lists the imported people who have no account; nothing is sent until the admin chooses people and presses Send, and "Not now" sends nothing. A linked workspace offers "Import new data", which adds what is new and changes nothing already imported. Every refusal (OKRI.io unreachable, an older OKRI.io, revoked access, background work off) is said in the reader's language. New read `imports.flowyteamPeople` for the invite step. Connecting is offered on every instance, self-hosted ones too, and nothing is contacted until an administrator presses Connect. Set `OPENOKR_FLOWYTEAM_URL` to `off` on an air-gapped instance to hide the step; the card then shows the command-line import instead.
  
  In Recent runs, a preview now says how many rows it would write rather than "written", for spreadsheet previews too.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`7eff25b`](https://github.com/open-okr/open-okr/commit/7eff25ba464fc4b13db7fae3e2ef2ca6dedcf1f6) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io card on Admin > Import lets an administrator untick kinds of data on the Choose step, as `pnpm import:flowyteam --only` does. Unticking a kind also unticks what needs it, and ticking one ticks what it needs. At least one stays ticked. A preview that covers fewer kinds says "Bringing across" with their names, and Import runs exactly what was previewed. "Import new data" repeats the choice of the last import. `imports.flowyteamPreview` and `imports.flowyteamRun` take an optional `only` list of domain keys, and an unknown key is refused. With no list, every kind of data comes across as before.

### Patch Changes

- The OKRI.io importer folds several values of one KPI period into one by the KPI's aggregate, imports KPIs whose owner no longer exists at workspace level, leaves a calculated KPI's typed values to its formula on every run, records each value's source id, and its dry run now counts the same rows as the real run. `kpis.record` takes an optional legacy key.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`bfa0371`](https://github.com/open-okr/open-okr/commit/bfa0371482005c4fc460a044c5c70fb88d531b17) Thanks [@agungksidik](https://github.com/agungksidik)! - Review inbox titles, due labels, weekday names and action buttons now appear in the member's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`e6b38cb`](https://github.com/open-okr/open-okr/commit/e6b38cbc07f99f238d25c8470180c4b3067af100) Thanks [@agungksidik](https://github.com/agungksidik)! - Mail, notifications and chat render in each recipient's language.

- [#223](https://github.com/open-okr/open-okr/pull/223) [`afcc3ac`](https://github.com/open-okr/open-okr/commit/afcc3acf134bbe3a782c9fbd3369c74e41090c02) Thanks [@agungksidik](https://github.com/agungksidik)! - Dates, times and numbers follow the reader's language everywhere.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`024894a`](https://github.com/open-okr/open-okr/commit/024894a871c495f4f020621a356a65597e4352d0) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io import maps a source cycle onto the workspace's existing cycle for the same period instead of skipping it. Before, the current quarter, which every new workspace creates for itself, was skipped, and its objectives were left with a custom timeframe and no cycle, so they did not appear on Goals for that quarter. The existing cycle keeps its name and dates. The report lists each merged cycle, and the preview and the import treat it the same way.

- [#235](https://github.com/open-okr/open-okr/pull/235) [`985462e`](https://github.com/open-okr/open-okr/commit/985462e619c69fd5563eb2580b755a744b3f3d5e) Thanks [@agungksidik](https://github.com/agungksidik)! - The OKRI.io import now reads key result check-ins that have no objective check-in, and places tasks that have no project. Before, those check-ins were not read and not reported, and every task without a project was skipped. Key result check-ins are grouped into one check-in per objective and period, with the lowest confidence and the latest author. A group with no remark at all has nothing to write a check-in from, so its values are added to the key result history with their own dates instead, and the current value does not move. A task with no project goes to the space of the team that owns its key result's objective, then to its assignee's team, then to a new space "Tasks from OKRI.io" that holds every imported member. The report counts each case. OKRI.io needs the matching export build before this import can connect to it, because the query catalogue changed.

- [#235](https://github.com/open-okr/open-okr/pull/235) [`647dd08`](https://github.com/open-okr/open-okr/commit/647dd0809160d2a741ce33869f14ee748c476853) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin > Import and the import report name the source OKRI.io, and connecting defaults to https://okri.io. An instance setting, `imports.flowyteam.displayName` (environment `OPENOKR_FLOWYTEAM_NAME`, default OKRI.io), changes the name shown on screen and in reports. Action names, routes, environment variables and stored values are unchanged. The spreadsheet import card now comes first on Admin > Import.

- [#236](https://github.com/open-okr/open-okr/pull/236) [`548966e`](https://github.com/open-okr/open-okr/commit/548966ef9c796fe220f06aaf30c9acb6fe680481) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Security: the web framework the agent protocol library brings in moves to hono 4.13.23 and @hono/node-server 2.1.11, past seven published advisories. An address made mostly of slashes no longer slows the OKRI.io connect step, the agent setup line or the import drivers, because trailing slashes are now trimmed in linear time everywhere.
- Updated dependencies [`53cea96`, [`97a935d`](https://github.com/open-okr/open-okr/commit/97a935dec5b970c66b94afd6804c4d9993b83c17), [`43e2bfe`](https://github.com/open-okr/open-okr/commit/43e2bfe2d579f4f8ef64983a672cf9ca3d0462e4), [`afcc3ac`](https://github.com/open-okr/open-okr/commit/afcc3acf134bbe3a782c9fbd3369c74e41090c02), [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7), `548966e`]:
  - @openokr/method@0.10.0
  - @openokr/db@0.10.0
  - @openokr/formats@0.10.0
  - @openokr/config@0.10.0

## 0.9.1

### Patch Changes

- [#222](https://github.com/open-okr/open-okr/pull/222) [`4c2a632`](https://github.com/open-okr/open-okr/commit/4c2a6321355cf50d8f39557ca2174290e4d179ac) Thanks [@agungksidik](https://github.com/agungksidik)! - Add per-card move capabilities to task boards and compute them with one batched edit check.

- [#222](https://github.com/open-okr/open-okr/pull/222) [`d6800b8`](https://github.com/open-okr/open-okr/commit/d6800b848d08930eea529b1da72c38495b1b9985) Thanks [@agungksidik](https://github.com/agungksidik)! - Time copilot answer stages and add narrow fast path for single-record questions on anchored records.
- Updated dependencies []:
  - @openokr/config@0.9.1
  - @openokr/db@0.9.1
  - @openokr/formats@0.9.1
  - @openokr/method@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [[`3a8e7a0`](https://github.com/open-okr/open-okr/commit/3a8e7a002a9142115f634437328af24cc3769f8b)]:
  - @openokr/method@0.9.0
  - @openokr/config@0.9.0
  - @openokr/db@0.9.0
  - @openokr/formats@0.9.0

## 0.8.1

### Patch Changes

- [#210](https://github.com/open-okr/open-okr/pull/210) [`7ddce9e`](https://github.com/open-okr/open-okr/commit/7ddce9e0b383bd781f36acf52f7543abf4b80edd) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Ask in Slack, Microsoft Teams, WhatsApp and Telegram now answers. Every Ask replied "I have no language model configured, so I cannot answer that yet", whatever the workspace had set up, because the command recorded the question and never asked the copilot. It now goes through the copilot as the browser panel does: the answer, then the passages it stood on, numbered as the answer cites them, and the question and answer are kept in the member's copilot conversations. With AI off, the reply says why and lists the passages that match, as the panel does.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`bc0333f`](https://github.com/open-okr/open-okr/commit/bc0333f3f1405fcb97e1775b331ced5191c3a484) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every finished copilot answer has a Copy button, and the last one has Retry when it stopped, was cut short or failed, which asks the same question again. When a proposed change cannot be applied, the reason shows on that card rather than at the end of the conversation, and an applied card links to the objective, key result, initiative or task it made; `copilot.proposals` now returns that link as `href`. Deciding on a card no longer blocks asking a question, and an answer arriving no longer blocks the cards.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`63503f4`](https://github.com/open-okr/open-okr/commit/63503f410785091bd6a340d676a46aa74df8e545) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's answer now appears as it is written. On every deployment that runs background work, which is the usual setup, the answer was produced in the background and arrived in one piece at the end, so the panel stayed empty for several seconds. The words now come through as the model writes them. A streamed answer also records its token count and cost when the provider reports them, as a whole answer always did. If the provider stops partway, the words that arrived are kept and the panel says the answer stopped early.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`3f45fd5`](https://github.com/open-okr/open-okr/commit/3f45fd5bfd167b4e975bb7bb6228b0f31668d8b6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot keeps your conversations apart. New chat in the panel's header starts an empty conversation, so a new topic is no longer asked inside an old one (which also sent the old turns to the model). History lists your conversations grouped by when you last used each, Today, Yesterday, This week and Earlier, with the open one marked, and you can delete one after confirming it in its row. The open conversation is in the page's address, so a reload or Back brings it back. The new `copilot.deleteThread` action, in the REST API, the command line and the agent tools, deletes one of your own conversations; it needs the destructive scope, and it is recorded in the audit log.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`98c1521`](https://github.com/open-okr/open-okr/commit/98c1521b97b43d52dab0b1b02ff5b250ccdc1c8b) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot panel is more useful when it is empty, when AI is off and when it is capped. An empty panel offers four questions to ask with one press. With AI off, the passages that match a question and the reason no answer was written stay on screen after the turn ends, rather than vanishing, because with AI off they are the answer. Whoever can turn AI on is linked to the page that does it: the AI settings, the plan, or their own AI keys where the workspace takes them. A capped copilot says when it can answer again. And a failure to check whether the copilot can answer now makes the copilot say it cannot answer right now, instead of taking every page of the workspace down with it.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`a27b0ef`](https://github.com/open-okr/open-okr/commit/a27b0efe89dd76d213c7f97d1cb8742938e60002) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - While the copilot works on an answer, the panel now says which step it is on: searching your workspace, how many passages it found, preparing a change for you to review (only when it will really try), and writing the answer. Each step is the run's own and is worded from the panel's catalogue in English or Malay, never by the model. With AI off, it says what it searched and found, and nothing that suggests a model is working.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`d73d263`](https://github.com/open-okr/open-okr/commit/d73d26331471fcfa42cca2617a91c70ddd28e7b0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - When the copilot drops a proposal it could not use, the server log now says why. One line per drop names the reason (`not_offered`, `no_reason`, `fields_refused`, `build_refused` or `provider_error`), the action the model named, the provider and the model, and never the person's request, the fields or the model's reply. A request the model reads as a question writes nothing. `pnpm ai:evaluate` prints the same reason beside a fixture that expected a proposal and got none.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`419cd46`](https://github.com/open-okr/open-okr/commit/419cd4685a9f0f0eed92fc9eec9bc30c05ab559d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's answer now knows whether it made a change card. It used to write the answer while the card was still being prepared, so it could say "I cannot create objectives" right above a working card. The card is now prepared first and shown as soon as it exists, and the answer is told what it proposes, so it refers to the card instead of denying it. When no card was made for a request to change something, such as a check-in, the answer says plainly that the copilot cannot make that change yet and where you make it yourself. The first words of an answer arrive one to three seconds later than before, the time it takes to prepare the card. A run delivered twice no longer makes a second card.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`d92761b`](https://github.com/open-okr/open-okr/commit/d92761b08e69372496d2efdedb197d29b40ce94c) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stop now stops the copilot's answer. On every deployment that runs background work, which is the usual setup, pressing Stop only stopped the panel listening: the answer carried on and arrived anyway. The panel now tells the run to stop, the run ends at the next piece it writes, and the words that had arrived are kept as a stopped answer. Nothing more is generated, so nothing more is paid for. A stop pressed while the copilot is still searching ends the run before it spends anything.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`b61a93a`](https://github.com/open-okr/open-okr/commit/b61a93aa81a899b6fbf506c5ca379e89602b7578) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot's conversation reads like a current chat. Your question is a bubble on the right, and the copilot's answer is prose across the panel under its face, the same while it arrives and once it is saved, so the answer no longer jumps or blinks when it finishes. A change the copilot proposes sits in the turn that asked for it, not in a block after the whole conversation. The panel follows the answer as it is written unless you scroll up to read something, and Jump to latest takes you back. An opened conversation starts at its newest turn. Coming back to an answer still being written shows it once, with any card it made, rather than as two answers.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`4e5d2e4`](https://github.com/open-okr/open-okr/commit/4e5d2e4002cc66f6a890fa5cdb0b96f3721c7578) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The copilot now proposes an initiative or a task behind a key result in any space you may edit, also when somebody else owns the objective. It used to offer only the key results of objectives you could edit, so a member who works in a space without owning its objective never got one. Its choices now come from every cycle being planned or running, the running quarter first, which is the rule the Board, the initiative screens and the objective page already use. Those pickers also put this quarter ahead of next quarter when neither has been started yet; before, next quarter came first.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`bf4ae58`](https://github.com/open-okr/open-okr/commit/bf4ae5818f1d97dff8f1e42a10192e3d56d75593) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Check-ins, key results and blockers now reach search and the copilot. Each of these writes recorded its activity against the objective or the space, and only that was indexed, so no check-in, and no key result or blocker after it was created, could be found by search or used by the copilot to answer a question. Objectives and key results created by carrying kept objectives into the next cycle, or by launching a KPI's recovery, are indexed too. After upgrading, run the data changes (`./openokr data-change`, or `pnpm db:change`) to queue what was written before: data change 0035 queues every check-in, key result, blocker and objective that neither index holds, and the relay indexes them in the background. An instance whose AI provider can embed text pays for those embeddings once.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`6150a62`](https://github.com/open-okr/open-okr/commit/6150a626c35b4674e0413affba1441f4004b9bc7) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Accepting a personal invitation now confirms your email address on every surface, not only on the join page. Accepting it through the REST API, the `okr` command line or an AI agent joined the workspace but left the address unconfirmed, although the invitation reaching that mailbox proves it just as well. The address is confirmed a moment after the acceptance, by the background relay, and the instance's audit trail records it as confirmed by invitation. A shared workspace link still confirms nothing.

- [#210](https://github.com/open-okr/open-okr/pull/210) [`b30346d`](https://github.com/open-okr/open-okr/commit/b30346db74bdc5cd87d6d920224f915ce466023e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On OpenRouter, the fast and balanced AI tiers now default to GPT-6 Luna, and the deep tier stays on Claude Sonnet 4.5. Luna costs about a thirtieth of Sonnet 4.5 and, run live, passed every capability's evaluation set and filled every copilot proposal. This changes only a workspace or deployment that never chose a model: a model picked on the AI page, or in `ai.deployment.tierModels`, is kept. The recovery-title assist also gets more room to reply, because a reasoning model spends part of that budget thinking and ran out of it.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`964c39c`](https://github.com/open-okr/open-okr/commit/964c39cf144eb10b44cf0df6bedd52a9d4a958d9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The operator console now says when workspaces are missing from its list because they were made before the instance became a cloud, and offers Adopt now. Turning the cloud flag on after workspaces existed showed "0 tenants" until the hourly adoption ran. Adopt now runs the same adoption as `pnpm cloud:adopt`, only for an operator, and writes an instance audit entry naming who pressed it. An instance with no workspaces at all keeps its empty state.

- [#212](https://github.com/open-okr/open-okr/pull/212) [`ec29e46`](https://github.com/open-okr/open-okr/commit/ec29e468c70a516e2f119b48a5be2382f9f46596) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - SAML sign-in reads its responses with `fast-xml-parser` 5.12.0. The version before it could spend CPU time that grows with the square of the input on a response holding an unclosed tag, so a crafted response could slow the server down. Nothing changes in how sign-in behaves.
- Updated dependencies [[`2402aca`](https://github.com/open-okr/open-okr/commit/2402acae10d5434d7af6f4addf9e02ffc254b57d), [`bf4ae58`](https://github.com/open-okr/open-okr/commit/bf4ae5818f1d97dff8f1e42a10192e3d56d75593)]:
  - @openokr/db@0.8.1
  - @openokr/config@0.8.1
  - @openokr/formats@0.8.1
  - @openokr/method@0.8.1

## 0.8.0

### Minor Changes

- [#206](https://github.com/open-okr/open-okr/pull/206) [`06a4ef3`](https://github.com/open-okr/open-okr/commit/06a4ef30127da7876cb40465d56de7beebf8be65) Thanks [@agungksidik](https://github.com/agungksidik)! - A person can delete their own account from the foot of Your account. Confirmed with their password, or a fresh sign-in for an account with none, it signs them out everywhere and runs 14 days later; signing in again before then keeps the account. When it runs, every workspace they belong to erases them as an administrator's erasure does, what they wrote stays under a placeholder name, each workspace's administrators and their manager are told what now needs an owner, and the account is anonymised. Refused for demonstration accounts, members a directory manages, and the last owner of any workspace. Migration 0167 adds `account_deletions`; the scheduler runs due deletions every hour, and `pnpm account:delete-due` runs them now.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`686cd08`](https://github.com/open-okr/open-okr/commit/686cd086ce8e82ed8ed7098a7b5b41cb22b7a71d) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An initiative and the key results it moves can now be linked and read from both sides. A key result's menu on Goals has View initiatives, which lists the initiatives that move it, and Add an initiative there arrives with that key result chosen. Add an initiative has an optional Key result it moves. The objective page lists each key result's initiatives, and a writer can unlink one, link one that exists, or start a new one for that key result; the drawer names them too. Every key result picker, the Board's included, now offers key results from every cycle being planned or running, quarterly and annual, with the running quarter first, rather than the current quarter only. An initiative's page names a linked key result from any cycle with its title and objective. A new read, `initiatives.keyResults`, lists the key results an initiative moves.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1) Thanks [@agungksidik](https://github.com/agungksidik)! - A single sign-on domain can be proved with a DNS TXT record. Enforcement can be turned on only for verified domains, a free-mail domain can never be verified, one workspace on an instance owns a verified domain, and a new password sign-up on a verified, enforced domain is refused. Verified domains are checked again every day and lose verification after three failed checks. Connections that already enforce keep enforcing for their members. An instance administrator can mark a domain verified by hand on an instance with no public DNS.

### Patch Changes

- [#205](https://github.com/open-okr/open-okr/pull/205) [`416eb66`](https://github.com/open-okr/open-okr/commit/416eb66c7ac7b544babd7517c04dd4237fc73484) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A person who signs up through a personal invitation, with the address it was sent to, no longer has to confirm that address: opening the invitation proved the inbox. They land in the workspace at once, where before they were asked to confirm by mail first. An account that is already signed in and accepts a personal invitation to its own address is confirmed too. A shared workspace link names no address and confirms nothing. Recorded on the instance chain as a confirmed address.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`b803f7e`](https://github.com/open-okr/open-okr/commit/b803f7e778fb99652a7a411df1de9a2627198933) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - In Bahasa Melayu the sidebar, its block headings, the bottom bar on a phone, the search palette, the account rows of the avatar menu and the admin sections are in Malay, and so is a built-in role's name (Pemilik, Pentadbir, Ahli, Pemerhati). They were all in English. A workspace's own words for its terms still win, and a role the workspace made keeps the name it was given. `people.readMember` returns the role's built-in key as `roleKey`, or null for a role the workspace made.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`508a4b6`](https://github.com/open-okr/open-okr/commit/508a4b62de015086f27f92572526cd836540151e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The "your password changed" and "a change of sign-in email was asked for" mails give the time in the person's own timezone and name it, such as "at 15:05 (Asia/Kuala_Lumpur)", instead of in UTC. The timezone is the one the person set in their first workspace, then that workspace's own, then UTC.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`1021b7c`](https://github.com/open-okr/open-okr/commit/1021b7cfea9d42fb7f683b135e521612612f726c) Thanks [@agungksidik](https://github.com/agungksidik)! - An administrator can re-check a single sign-on domain whose daily check is failing, with a Check now button on the connection screen. A found record clears the failure. A missing one changes nothing.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`0dd555d`](https://github.com/open-okr/open-okr/commit/0dd555d6663ffbb0048ae06ef55a159b22f0314a) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - An existing task can move into an initiative, or out of one, from the Initiative picker on the task's page, which offers the initiatives of the task's own space. Creating or changing a task now checks what it names: an initiative must be in the task's space and one the person can edit, and a key result must be one whose objective they can see. A task could previously name an initiative or key result of another workspace, or put itself on the board of an initiative its author could not open; those are now refused, and an import row that does so is reported rather than written.

- [#204](https://github.com/open-okr/open-okr/pull/204) [`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9) Thanks [@agungksidik](https://github.com/agungksidik)! - Sign-in limits count each caller by the right address behind a proxy that appends to `X-Forwarded-For`. The new `OPENOKR_TRUSTED_PROXY_HOPS` (Helm `instance.trustedProxyHops`, default 1) says how many proxies stand in front of the server. Put 2 when a cloud load balancer sits in front of the ingress controller.

- [#205](https://github.com/open-okr/open-okr/pull/205) [`fcd1c4e`](https://github.com/open-okr/open-okr/commit/fcd1c4ed08bebb64f3bd069d9196e3cd0fef34c0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - A member with the Viewer role can no longer create an objective. A company-level or personal objective was checked against the access every member holds on the workspace for their own settings, so a Viewer was offered "Start drafting", "Add objective" and "New objective", and the objective was created. Creating one now asks the role's level on goals, as KPIs and comments already did, and every screen that offers it asks the same question. Owners, Admins and Members create as before.

- [#207](https://github.com/open-okr/open-okr/pull/207) [`cc5ba20`](https://github.com/open-okr/open-okr/commit/cc5ba206271a1aaea3dba26c621cb8678a2d2fb6) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The Work area's tabs are Initiatives and Tasks. The Tasks screen, still at `/board`, is headed Tasks and shows them as a board; an initiative's or a key result's tasks are headed "Initiative tasks" and "Key result tasks", the command palette and the phone menu name it Tasks too, and an initiative's link to its tasks reads View tasks.
- Updated dependencies [[`06a4ef3`](https://github.com/open-okr/open-okr/commit/06a4ef30127da7876cb40465d56de7beebf8be65), [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1), [`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9)]:
  - @openokr/db@0.8.0
  - @openokr/config@0.8.0
  - @openokr/formats@0.8.0
  - @openokr/method@0.8.0

## 0.7.0

### Patch Changes

- [#192](https://github.com/open-okr/open-okr/pull/192) [`169a41b`](https://github.com/open-okr/open-okr/commit/169a41bb20b83f1c38d31161717903ebe2f34c37) Thanks [@agungksidik](https://github.com/agungksidik)! - Single sign-on now links and enforces only for members of the connection's workspace.
- Updated dependencies []:
  - @openokr/config@0.7.0
  - @openokr/db@0.7.0
  - @openokr/formats@0.7.0
  - @openokr/method@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.6.0
  - @openokr/db@0.6.0
  - @openokr/formats@0.6.0
  - @openokr/method@0.6.0

## 0.5.0

### Minor Changes

- [#178](https://github.com/open-okr/open-okr/pull/178) [`6f01dbb`](https://github.com/open-okr/open-okr/commit/6f01dbb3e9c7029505643777d3d6aadfef6d8cd4) Thanks [@agungksidik](https://github.com/agungksidik)! - A new read, `notifications.reasonCounts`, returns how many unsnoozed notifications a member has in all, unread and per reason. Activity shows the number on each filter pill, counted on the server rather than over the page it lists. It is in the REST, command line and agent surfaces with the other notification reads.

- [#168](https://github.com/open-okr/open-okr/pull/168) [`3dbba8c`](https://github.com/open-okr/open-okr/commit/3dbba8cabe4736ebe041dec8eb365a4f5ee0bfc9) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Every setting, profile and comparison row on Admin, Practice has a small "i" that says what it decides, in a sentence or two, with a link to its exact section of the method for the full write-up. It opens on hover, on tap and from the keyboard. The practice read in the API now returns each setting's summary as well.

- [#178](https://github.com/open-okr/open-okr/pull/178) [`c426fe2`](https://github.com/open-okr/open-okr/commit/c426fe2115bfdd5ce7eab2edd526fa1b89d0585f) Thanks [@agungksidik](https://github.com/agungksidik)! - An administrator can now choose who may create an account from Admin > General > Registration. The choices are Invitation only, Company email addresses and Anyone. Under Company email addresses, a company address can sign up and start a workspace. A Gmail, Yahoo, Outlook or other free mail address is refused with the reason, unless an invitation admits it. Every change is written to the instance audit chain. `OPENOKR_REGISTRATION` is now read when nothing has been saved in the application. A free mail provider can no longer be added as a trusted email domain.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`8c0fd5b`](https://github.com/open-okr/open-okr/commit/8c0fd5b19d111ce1facb70aa2674aa80b1366be8) Thanks [@agungksidik](https://github.com/agungksidik)! - Administrators see the running version at the foot of every screen, on the right, and a link to the newest GitHub release when the instance is behind it. The check asks GitHub at most once a day, never delays a page and sends nothing about the instance. It is off on a managed cloud, and an administrator turns it off in Admin, General, or the operator with `OPENOKR_UPDATE_CHECK=off`.

- [#165](https://github.com/open-okr/open-okr/pull/165) [`df256ec`](https://github.com/open-okr/open-okr/commit/df256ec8665a698323d33d5af363e4131ce26905) Thanks [@agungksidik](https://github.com/agungksidik)! - Admin, Branding takes a logo and a favicon. A chosen image is previewed in a light and a dark sidebar, or a browser tab, before it is saved. The logo replaces the initials in the sidebar for every member and the favicon is the tab icon on signed-in screens. New action `settings.setWorkspaceBrandingImage`; the colour save now keeps the images.

### Patch Changes

- [#178](https://github.com/open-okr/open-okr/pull/178) [`02e97c4`](https://github.com/open-okr/open-okr/commit/02e97c486934e38c5abd09108d9385aeed732f3e) Thanks [@agungksidik](https://github.com/agungksidik)! - Activity counts unread on the server, so its number no longer stops at the 50 rows a page holds, and the Updates badge says what it adds up ("3 to do, 19 unread"). A check-in group in Activity is named after its objective. A Board card can be deleted, after a confirmation. The first-visit tour outlines its stop with a dashed line that does not read as keyboard focus, scrolls the stop into view, and shows no Back on the first stop.

- [#166](https://github.com/open-okr/open-okr/pull/166) [`28b8ee0`](https://github.com/open-okr/open-okr/commit/28b8ee02b6c0f6c63ae5a1927115dbc33f932a21) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - No screen, message, API description, command help or import report cites a specification section ("§2.9") any more, and no API description names a screen code ("Drives screen S-27"). Each sentence now says what it means in words. The Grafana dashboard "the §13.1 budgets" is now "Performance budgets". The practice settings screen no longer prints a section and source under each setting, and its "As §4" and "As §8.4" options read "As the method". The KPI trees page no longer lists unbuilt work under "Not here yet". The `section` field that `practice.read` and `rhythm.read` return is now the section number alone, "4.5" rather than "§4.5".

- [#178](https://github.com/open-okr/open-okr/pull/178) [`0c03fdf`](https://github.com/open-okr/open-okr/commit/0c03fdfd59290e68f1f67349297858ce2ef08357) Thanks [@agungksidik](https://github.com/agungksidik)! - The person accountable for a goal is called the Owner by default, where it was the Champion. "Champion" is now the suggested alternative on the terminology card, and a workspace that renamed the term keeps its own word. The OKR Champion agent keeps its name. METHOD.md §0 and §2.5 say Owner, and the quality checks, gates, rule pages and goal exports follow. Goal list exports head the column "Owner".
- Updated dependencies [[`8c20438`](https://github.com/open-okr/open-okr/commit/8c204380b6c21e1984a2a3de321bca7e238b74fd), [`28b8ee0`](https://github.com/open-okr/open-okr/commit/28b8ee02b6c0f6c63ae5a1927115dbc33f932a21), [`e73b7aa`](https://github.com/open-okr/open-okr/commit/e73b7aa0a1d54c84a2619f7337d18121bea3f685), [`0c03fdf`](https://github.com/open-okr/open-okr/commit/0c03fdfd59290e68f1f67349297858ce2ef08357), [`3dbba8c`](https://github.com/open-okr/open-okr/commit/3dbba8cabe4736ebe041dec8eb365a4f5ee0bfc9), [`570a0a2`](https://github.com/open-okr/open-okr/commit/570a0a2f6023efa1b5a613e63b68dbb42b1834b1), [`c426fe2`](https://github.com/open-okr/open-okr/commit/c426fe2115bfdd5ce7eab2edd526fa1b89d0585f), [`f016dd5`](https://github.com/open-okr/open-okr/commit/f016dd5caf2ec0a842d2365fad2a72dc73918660), [`91af1bf`](https://github.com/open-okr/open-okr/commit/91af1bfb6bcc8c82045a752e8e35dcd9cb5f8ab2), [`80354db`](https://github.com/open-okr/open-okr/commit/80354dbe05088a837c1bcef61fff31ac9d067f80)]:
  - @openokr/method@0.5.0
  - @openokr/formats@0.5.0
  - @openokr/config@0.5.0
  - @openokr/db@0.5.0

## 0.4.0

### Minor Changes

- [#161](https://github.com/open-okr/open-okr/pull/161) [`af6432b`](https://github.com/open-okr/open-okr/commit/af6432b60ff60d740859c9b23485d7ceb74dac0b) Thanks [@agungksidik](https://github.com/agungksidik)! - The review inbox can be cleared.
  
  Each acknowledgement row shows the check-in's status and the first line of what
  it says, and "Acknowledge all" acknowledges every listed one in one press. A
  check-in nobody acknowledged within 14 days lapses: it leaves Review and the
  acknowledgement ladder stops asking, and it is not recorded as acknowledged.
  The window is the new §11 threshold `cadence.acknowledgementWindowDays`, which
  a workspace can change in Admin, Rhythm.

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

- [#161](https://github.com/open-okr/open-okr/pull/161) [`6c5c2cc`](https://github.com/open-okr/open-okr/commit/6c5c2ccb9e57a82026f76b60b585a9d04c6dfc56) Thanks [@agungksidik](https://github.com/agungksidik)! - A champion with two or more goals due on the anchor day gets one message,
  "Your check-ins this week", instead of one reminder per goal. It opens the
  check-in walker, which holds every goal due and opens the first one with its
  values filled in; in chat its button starts the check-in and offers the goals
  that are due. One goal due keeps its own reminder. The new rule key is
  `checkin.week`.

- [#160](https://github.com/open-okr/open-okr/pull/160) [`91034ec`](https://github.com/open-okr/open-okr/commit/91034ec53fea813ab7e7fe30e71e1aad0a4df40b) Thanks [@agungksidik](https://github.com/agungksidik)! - A new read action, `goals.checkDraft`, runs the METHOD.md §4 quality checks
  on an objective and its key results that have not been saved, and returns
  each check's status, the condition it matched, its coaching prompt and the
  strength score. It saves nothing and needs no AI provider. It is in the
  default `core` agent toolset, so an agent drafting with its own model can
  check a draft before `goals.create` publishes it, and the
  review-against-the-canon prompt checks each rewrite with it.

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

- [#150](https://github.com/open-okr/open-okr/pull/150) [`0c45023`](https://github.com/open-okr/open-okr/commit/0c45023e010fdeaac1564d8ffbe7418825aac5ef) Thanks [@agungksidik](https://github.com/agungksidik)! - A member holding the Viewer role can no longer post comments, react, or
  create and change KPIs and initiatives. Those writes named no subject, so they
  were measured on the workspace, where every member holds edit for their own
  profile and notifications, and the role was never read. They are now measured
  by what the member's role grants on the comment, KPI or initiative domain.
  Members holding the Member role keep everything they had, and a Viewer still
  manages their own profile, notifications and tokens.
- Updated dependencies [[`af6432b`](https://github.com/open-okr/open-okr/commit/af6432b60ff60d740859c9b23485d7ceb74dac0b), [`e717b8f`](https://github.com/open-okr/open-okr/commit/e717b8fb88600e9fb2930590e18be2ecb736eddc), [`76abcf5`](https://github.com/open-okr/open-okr/commit/76abcf55b67cf00df66bad50a28522c7b8f1e23b), [`6c5c2cc`](https://github.com/open-okr/open-okr/commit/6c5c2ccb9e57a82026f76b60b585a9d04c6dfc56), [`8625cc1`](https://github.com/open-okr/open-okr/commit/8625cc17565e17db2efb1e57d3b1e18e16760918), [`214cbb3`](https://github.com/open-okr/open-okr/commit/214cbb381530b9d192970688b6555ba7d2a03b91), [`73845cc`](https://github.com/open-okr/open-okr/commit/73845ccf4f0d53312158d1aa30b3643205e935c2), [`37ba2a5`](https://github.com/open-okr/open-okr/commit/37ba2a56fc26177edccad4e8e1aba259534b9492), [`6111207`](https://github.com/open-okr/open-okr/commit/611120788bb00e3fa1916b61acc93e236d7eb76f), [`81676aa`](https://github.com/open-okr/open-okr/commit/81676aaf950d5b45db102005539015c04af9ec4a)]:
  - @openokr/method@0.4.0
  - @openokr/db@0.4.0
  - @openokr/config@0.4.0
  - @openokr/formats@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.3.1
  - @openokr/db@0.3.1
  - @openokr/formats@0.3.1
  - @openokr/method@0.3.1

## 0.3.0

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

- [#121](https://github.com/open-okr/open-okr/pull/121) [`ddbdb29`](https://github.com/open-okr/open-okr/commit/ddbdb294dc95416d9e1f9c15ef7dd1569e84cc45) Thanks [@agungksidik](https://github.com/agungksidik)! - The AI screen tests a provider key when it is stored, and on request.
  
  Every key stayed "unverified" for good, working or not, so an administrator
  could not tell a working key from a wrong one. Storing a key now sends one
  request of a few tokens, carrying no workspace content, to the provider's
  cheapest model: an answer marks the key verified, a 401 or 403 marks it
  invalid, and a provider that cannot be reached leaves it unverified and says
  so. "Test the connection" runs the same test again.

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

- [#122](https://github.com/open-okr/open-okr/pull/122) [`3e6780e`](https://github.com/open-okr/open-okr/commit/3e6780e6538e32ea9c37e439f75a369623eb249f) Thanks [@agungksidik](https://github.com/agungksidik)! - The session schedule form marks the company space, whose quarterly review
  grades every objective in the cycle, the workspace's own included. Nothing
  said so, so a review was booked in another space and the company's
  objectives looked as if they could not be scored. `spaces.list` returns
  `isCompany` for each space.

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
- Updated dependencies [[`ad1f083`](https://github.com/open-okr/open-okr/commit/ad1f083d07829f761422dafbae254ddce81c55e2), [`c4505e0`](https://github.com/open-okr/open-okr/commit/c4505e06aa128f848173cf6c431388426683934f), [`37a1fdc`](https://github.com/open-okr/open-okr/commit/37a1fdc1cbb3369deefc3985cc31e82ec40f5276), [`f1ef43b`](https://github.com/open-okr/open-okr/commit/f1ef43b8d9d92fec98a794dcd482eb57e90805e3), [`760b0a7`](https://github.com/open-okr/open-okr/commit/760b0a7d5cd65266688d9770afaf87394894bd0b), [`149f16e`](https://github.com/open-okr/open-okr/commit/149f16ea69d791c1e6d4b6abcd84c14f13cc9dc7), [`ba0488e`](https://github.com/open-okr/open-okr/commit/ba0488e4787f05b21570d30f9e30d39bdfa962da), [`04bddd1`](https://github.com/open-okr/open-okr/commit/04bddd137037b8427c32c6af5248c6114f7eda9c), [`0020453`](https://github.com/open-okr/open-okr/commit/0020453719e5ac8bf330e4d185f9f7e46322be81), [`376b799`](https://github.com/open-okr/open-okr/commit/376b799a9ff7223868645d8050cc9fc233b60d7c), [`832595b`](https://github.com/open-okr/open-okr/commit/832595bf39d5f4996567a3bb7d1813a4fec34a32), [`dd08538`](https://github.com/open-okr/open-okr/commit/dd08538ffd39a6313b88bb2a646f9128a520aca1), [`da23cfd`](https://github.com/open-okr/open-okr/commit/da23cfd3f6f65ba2dbc2f0c0690684b12d7e9701), [`32249ab`](https://github.com/open-okr/open-okr/commit/32249ab9c1dedc24cce58dabc8071a5e9100e9d0)]:
  - @openokr/formats@0.3.0
  - @openokr/db@0.3.0
  - @openokr/method@0.3.0
  - @openokr/config@0.3.0

## 0.2.0

### Minor Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`fecd1c1`](https://github.com/open-okr/open-okr/commit/fecd1c18556e938627c4f5094b22a751297aedca) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Stage 9 of the quarterly review is "Keep, modify, abandon or defer"
  (METHOD.md §8.8). An objective now closes as one of five decisions:
  achieved, keep, modify, defer or abandon, each with its meaning on the
  screen. An unfinished aspirational objective shows "Proposed: Keep" where
  the workspace carries forward, and the room still chooses.
  
  A deferred objective is fed forward to the next cycle's issue list when the
  cycle is archived, at the carry-forward impact, once.
  
  Migration 0136 widens the close decision on goals and on review decisions.
  Every stored decision stays valid.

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

- [#110](https://github.com/open-okr/open-okr/pull/110) [`a3bf087`](https://github.com/open-okr/open-okr/commit/a3bf0873f72572a82a51b3caf73977f21b3729d0) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The demo is now Northwind Labs' year. `pnpm db:seed` builds the scenario in
  `docs/scenarios/northwind-year` as of today: every step dated before today
  has happened and nothing after it exists, so a public demo moves through the
  year with the calendar. `pnpm db:seed --quarter` builds the smaller
  one-quarter demo the walkthrough follows. `pnpm demo:prepare` and the
  demo sign-in page now offer twelve people, the year adding Hugo, Nadia,
  Kofi, Leo and Yuki to the original seven.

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

- [#110](https://github.com/open-okr/open-okr/pull/110) [`2df3862`](https://github.com/open-okr/open-okr/commit/2df386225b3c25704dffe531e743eca74cdc0d72) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `pnpm db:seed --year` now plans Q4 and runs it to December. Expansion comes
  back first on the issue list as C8, CS1 rises to company level as C7 for
  renewal season, and C2 becomes Customer Success's CS3; both steps publish.
  Mei returns and takes E1 back, the failover outage of 3 December turns
  uptime unhealthy and is answered with a task rather than a recovery, and
  November's margin reads healthy with the recovery still open.
  
  A company objective can now be moved into a space, where it becomes that
  space's objective, as a modified objective carried to the team that will
  run it next. A person's objective still cannot.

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

### Patch Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`214ffc7`](https://github.com/open-okr/open-okr/commit/214ffc717c27e4b123c2090a7ff0015f838caa36) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - The demo shows what 0.2.0 ships. Its current quarter holds a milestone key
  result beside the metrics, Amara's agreed definition of a 90-day renewal,
  alongside its committed and aspirational objectives. Its finished quarter
  has an objective started in week three, which the scorecard counts among
  what moved and whose check-ins begin that week. The user guide describes
  writing and changing OKRs, the kinds, the three responses to an unhealthy
  KPI and the quarterly review as 0.2.0 has them.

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
- Updated dependencies [[`fecd1c1`](https://github.com/open-okr/open-okr/commit/fecd1c18556e938627c4f5094b22a751297aedca), [`bf256ef`](https://github.com/open-okr/open-okr/commit/bf256eff36f8e8b601559bc381c624b2fa2ad9eb), [`fa5b9d2`](https://github.com/open-okr/open-okr/commit/fa5b9d2d03e12d93b22014facd8adb3d5de4d1d7)]:
  - @openokr/db@0.2.0
  - @openokr/method@0.2.0
  - @openokr/config@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.2
  - @openokr/db@0.1.2
  - @openokr/method@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.1
  - @openokr/db@0.1.1
  - @openokr/method@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.0
  - @openokr/db@0.1.0
  - @openokr/method@0.1.0
