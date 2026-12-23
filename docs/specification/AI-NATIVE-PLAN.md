# AI-NATIVE-PLAN.md

The design of OpenOKR's AI and agent layer: the two built-in coaching agents that make the product active, assists in every module, an in-app copilot, chat channels that carry the coach to where people work, and an MCP server so any external agent can drive OpenOKR safely. Multi-provider with bring-your-own-key and local models, per-token metering with hard caps, and governance that an enterprise can sign off.

Authority: peer of TECHNICAL-PLAN.md for this domain. Both defer to PLAN.md, REQUIREMENTS.md and METHOD.md. Where the question is *what good practice is*, METHOD.md decides and this document implements it.

---

## 1. The stance

1. **The agents are the product's opinion made active.** Every message the Coach or the Champion sends maps to a rule in METHOD.md and cites it. They do not have opinions of their own. A user can argue with a nudge, and the argument is about the rule, not about the model.
2. **Native, never dependent.** Every AI feature accelerates a complete manual path. The quality rules, the alignment score, the health corridors, the diagnostics, the nudges and the escalations are all deterministic and run with the provider off. AI adds rewriting, semantic judgement, natural language and drafting. CI proves the product is whole with AI disabled.
3. **Every AI action runs under a concrete principal.** Assists, the copilot and MCP calls act as the human, through the same `can()` and row-level security as a click. The Coach and the Champion act as their own agent member with least-privilege bindings scoped to named spaces and goals. There is no service account with ambient authority.
4. **Propose by default.** Interactive AI proposes and the human confirms, with a preview and an undo. Autonomous agents produce proposals into a review queue by default. A workspace may grant a named agent scoped direct writes. Sandbox mode is always available and commits nothing.
5. **Bring your own brain.** Deployment, workspace admin or individual user chooses the provider and supplies the key. Anthropic, OpenAI, Google, OpenRouter, Ollama or any OpenAI-compatible endpoint. An air-gapped installation points at a local model or turns AI off, including the agents.
6. **Nothing leaves silently.** An admin controls what context may reach a non-local provider, personal-data redaction, an egress allow-list and no-training headers. A local provider means zero egress, and the interface says so.
7. **Cost is visible and capped.** Every call records tokens and cost. Quotas per user, per agent and per workspace. A hard cap halts a run mid-flight with a clear log line.
8. **Structured output is validated, never trusted.** Model output passes Zod with one repair attempt, then fails cleanly. The model is an untrusted source, and so is everything it retrieved.
9. **One contract, every consumer.** The copilot, the agents, the chat channels, MCP, REST and the command line all invoke the same action registry. An action is defined once and permission-checked identically everywhere.
10. **Nudges are a budget, not a firehose.** Every proactive message is a recorded row with a rule, a channel and an escalation step. Volume is measurable, suppressible and subject to quiet hours. An agent that annoys people is a failure, not a feature.

## 2. The capability catalogue

Each capability accelerates an existing manual action, is independently toggleable, and follows the §1.4 write policy.

### 2.1 Planning and drafting

| Capability | Kind | Degrades to |
|---|---|---|
| Draft an objective and key results from a plain-language ambition | write | The blank create form and the deterministic Draft Coach |
| Rewrite a failing objective or key result to satisfy the rule it broke | write | The rule's coaching prompt and its example pair |
| Suggest metrics, units, baselines and targets for a key result | write | Manual entry |
| Suggest the alignment parent by meaning | write | The manual picker and the structural finding |
| Turn a priority into candidate objectives at the right level | write | Manual promotion |
| Summarise the input pack into a diagnosis briefing | read | Read the documents |
| Propose strategic issues from KPI baselines and the prior cycle's scores | write | Manual entry |

### 2.2 Running the rhythm

| Capability | Kind | Degrades to |
|---|---|---|
| Draft the overdue check-in from real activity: value movement, completed linked work, comments since the last check-in | write | A blank check-in |
| Draft the weekly digest from the session record | write | The deterministic digest template |
| Summarise blockers and risks across a space, ranked by age and impact | read | The blocker board |
| Flag reported-health versus data divergence in plain language | read | The deterministic divergence flag |
| Narrate a KPI trend and call out anomalies | read | The chart |
| Draft a recovery objective and key results for an unhealthy KPI | write | The deterministic recovery drafter |

### 2.3 Reviewing and learning

| Capability | Kind | Degrades to |
|---|---|---|
| Draft the goal retrospective from check-in history | write | A blank retrospective |
| Cluster retro notes into themes before dot voting | read | Read the notes |
| Draft the review minutes from the session record | write | The deterministic minutes template |
| Narrate the rhythm diagnostic with specifics from this cycle | read | The deterministic verdict sentence |
| Propose next-cycle objectives from the learnings marked to carry forward | write | Manual drafting |
| Detect duplicate and conflicting goals across the organisation | read | The structural alignment findings |

### 2.4 Working across the product

| Capability | Kind | Degrades to |
|---|---|---|
| Decompose a key result into initiatives and tasks | write | Manual creation |
| Grounded question answering across everything the user may see, with citations. It reads through the member's own read actions (values, health, owners, check-ins, tasks), as that member and with read scope, and cites what it read. A request for a change is a `propose_change` tool in the same loop, offered in the first round only, so only the member's own words can start a card (plan 0.9.0 A4) | read | Full-text search |
| Turn a sentence into a validated list filter | read | Manual filters |
| Summarise a thread or a document | read | Read it |
| Map spreadsheet columns to import fields | write | Manual mapping |

**A member can rate an answer (plan 0.9.0 FB1, [copilot-feedback](../design/copilot-feedback.md)).** A thumbs up or down under a recorded answer, with an optional note of at most 500 characters after a thumbs-down and a "Share this conversation" choice, unticked by default. The rating is kept in `ai_answer_ratings`, one per member per answer. AI administrators read the rating, the note, the model, the time and what was read; **they read the question and the answer only when the member shared them**. Nothing leaves the instance. Ratings are kept for `agentToolCallRetentionDays` and go with a deleted conversation or an erased member. `pnpm copilot:feedback` lists the shared poor answers with names and numbers replaced, for a person to turn into evaluation fixtures by hand. Neither agents nor the agent surface rate or read ratings. Hidden with AI off.

**Why the copilot did not answer is a code, not a sentence (plan 0.9.0 CP10).** The server sends a reason code with its values: `ai_off` (with the step that stopped it: no provider, no plan credits, credits used, egress blocked, model unpriced), `unavailable`, `provider_error`, `nothing_to_add`, `stopped_partway`, `cost_cap_before`, `cost_cap_after` and `could_not_answer`. The panel words each from the message catalogue (`copilot.reason.*`, English and Malay). A halted run stores the code as JSON in `ai_messages.run_halted_reason`. `copilot.thread` returns `haltedReason` as the same English sentence as before, so REST and MCP clients read what they always read, with `haltedCode` and `haltedParams` beside it. A reason with no code, such as a budget message or a row from before the codes, is shown as stored text.

**Where each assist sits, since completeness review M-09.** Six assists were built with no browser caller, and two in this table were not built at all. Each is now offered beside the value it helps, only where a provider may run it (a drafter exists, so the egress level allows an assist, and the assist's own switch is on), and each draft lands in fields a person edits before anything is saved.

| Assist | Where | What saving it does |
|---|---|---|
| Narrate a KPI trend | KPI detail, under the chart | Nothing: it is a reading |
| Suggest a KPI from a sentence | KPI grid, under the add form | `kpis.create`, then `kpis.setFormula` if the person kept the formula |
| Summarise blockers | Space home, above the blocker board | Nothing: it is a reading |
| Draft the retrospective | Goal detail, the close form | Fills the retrospective field; closing is the person's |
| Draft the review minutes | Minutes screen | A draft document on the session, private to its author |
| Propose next-cycle objectives | **Retired from the screen at P9-T22d.** Stage ten is Learnings and the review no longer drafts the next cycle, so the form it filled is gone. `sessions.proposeFromLearnings` was removed in 0.4 (announced for 0.3; 0.3.0 kept it one release longer). The drafter's `proposeObjectives` capability and the `assists.proposeObjectives` key it ran under remain, unused, until retiring a key a workspace's stored AI settings may name is decided | Nothing |
| Summarise a thread (`comments.summarise`) | Goal detail, above the discussion | Nothing: it is a reading, refused if it quotes words nobody wrote |
| Decompose a key result (`goals.decomposeKeyResult`, `deep` tier) | Goal detail, on each key result | `initiatives.create` and `tasks.create` for the rows left ticked, as the person, in the space they chose |

"Summarise a document" is not built: a document is already one reader's page, and the thread summary is the half REQUIREMENTS names. The copilot may propose nine actions: the four creates (`goals.create`, `goals.addKeyResult`, `initiatives.create`, `tasks.create`) and five edits (`goals.update` for the title and description, `tasks.move` and `initiatives.update` for the status, `goals.publishDraftedCheckIn` for a check-in and `kpis.record` for a KPI value). Each is offered only over what the person may edit: the spaces, objectives and key results for a create, the person's own tasks and the initiatives they may edit for an edit, the objectives they may edit with their metric key results for a check-in, and the non-calculated KPIs for a KPI value, only when their role lets them edit KPIs. Applying an edit stores the values from before, so undo can put them back, and undo is refused when the record changed after it was applied. A check-in's undo is refused once a newer check-in is the latest, and a KPI value's undo is refused when the period no longer holds the value the copilot recorded. The model writes a key result's value only from a number the person gave. A create that the workspace's mid-cycle reason setting would refuse carries the person's own reason, written by the model only from the person's words or typed on the card. No delete is proposable.

## 3. Architecture

### 3.1 The AIProvider port

One interface in `packages/adapters`. Vendor SDKs live only there.

| Method | Purpose |
|---|---|
| `chat` / `stream` | Completion and token streaming |
| `chatWithTools` | Native tool calling. Drives the copilot and the agent loops |
| `embed` | Vectors for retrieval |
| `extract` | Structured output, validated by the caller with Zod |
| `capabilities(model)` | Tools, vision, JSON mode, context window, embedding dimensions, streaming, so features adapt or degrade |

Selected per request by stored configuration: user key, then workspace, then deployment, then off.

### 3.2 Provider drivers

| Provider | Notes |
|---|---|
| `anthropic` | Claude family. Prompt caching. No-training posture |
| `openai` | GPT family. JSON mode |
| `google` | Gemini family. Native tool calling and structured output, long context windows |
| `openrouter` | Many models behind one key, with attribution headers. The route to any model without its own driver |
| `ollama` | Local. The air-gap default. Local embeddings |
| `openai-compatible` | Generic base URL and key for self-hosted inference servers, gateways and any vendor exposing an OpenAI-shaped endpoint |
| `off` | No-op. Every capability reports unavailable and features degrade |

Adding a provider is a new driver behind the same port, never a change to feature code. Until one exists, a vendor is reachable through `openrouter` or `openai-compatible`, so no organisation is blocked on a driver landing.

### 3.3 Bring your own key

Precedence per call: user key, then workspace configuration, then deployment environment, then off. Keys are envelope-encrypted with per-secret data keys wrapped by a master key ring, so rotation re-wraps data keys only and costs nothing. Keys are never sent to the client and never logged. The interface shows a masked hint and a live connection test.

A user key answers that user's own requests only: the assists they run and the copilot's answers to them, including one the relay writes after the request has ended. It never answers an agent run, the scheduler, or another member, and it is used only for a provider the administrator lets take personal keys and only when the workspace's tier routing chooses that provider. It changes whose account pays and nothing else: the same egress controls wrap it. Embeddings, for the search index and for a search, stay on the workspace's key. Built at completeness review M-36; the member's screen is UIUX-PLAN S-37's note.

### 3.4 Model catalogue and tier routing

Features request a **tier**, never a model.

| Tier | Used for |
|---|---|
| `fast` | Classification, cleanups, mapping suggestions, short rewrites |
| `balanced` | Most assists, summaries, drafts, digests |
| `deep` | OKR critique, semantic alignment review, decomposition, agent reasoning, the diagnostic narrative |
| `embed` | Retrieval |

The tier is an indirection, not a restriction. A per-workspace policy maps each tier to a provider, a model and its sampling settings, so one change swaps the model for every feature that uses that tier. A feature may additionally be pinned to a different tier, which covers the case where one capability deserves a stronger or cheaper model than its default; the feature still names a tier, so no feature code changes.

**Every driver ships a seeded default tier map**, so supplying a key is the only step: the tiers resolve to sensible models for that provider immediately, and remapping is a later refinement rather than a prerequisite. A driver added without a default tier map is incomplete.

The model catalogue records context window, capabilities, cost in and out, and tier tags per model. It ships seeded and is refreshable from the provider, and an admin may add or edit an entry, including a custom or self-hosted model with its own context window and cost figures, so metering stays accurate for models the catalogue has never seen. Free-text model identifiers are allowed and validated against the live list when reachable. A context-window guard blocks oversized requests. An air-gapped installation maps every tier to a local model.

## 4. Governance surface

Permission `manage_ai`. One admin console:

| Card | Contents |
|---|---|
| Provider and connection | Provider, base URL, key, connection test, allow per-user keys |
| Models and routing | The tier map, sampling, context guard, and the model catalogue with add and edit for custom models |
| Features | A switch per §2 capability, on by default where a provider is configured, each with an optional tier override and quota |
| Agents | Create and edit agents: persona, instructions per phase, provider and tier, schedule, access scope, autonomy policy, sandbox toggle, run history and logs |
| Budgets and limits | Token, cost and call quotas per user, per agent and per workspace. A hard cap that halts runs. A throttle window |
| Prompts | Versioned system prompt per feature and per agent phase, restore to default, gated by the evaluation set |
| Privacy and governance | Context egress level, personal-data redaction, no-training assertion, egress allow-list. Greyed out with a zero-egress note on a local provider. Built at completeness review M-10: the level is `all`, `assists` (retrieval, meaning the copilot's passages and the search index, stays here) or `none`; redaction replaces email addresses and phone numbers; no-training is sent to OpenRouter, the one provider that takes it per request; the allow-list names hosts. All four are enforced around every provider `createAIProvider` builds, none applies to a provider at localhost or a private address, and each request a control refuses or changes is an audit row of counts, never text |
| Connections | MCP clients and grants with last-used and audit links, revoke |
| Usage and logs | Token and cost dashboards by user, feature, agent and model. A request log with truncated payloads. Flagged calls. Latest evaluation results |

This console holds only what depends on a provider, plus the external-agent connections. The coaching, nudge and channel surfaces are deterministic and live in workspace admin (UIUX-PLAN.md screen S-36) behind `manage_coaching` and workspace administration, per the TECHNICAL-PLAN.md §4.14 settings map, so they remain fully available with AI off. The six publish gates stay hard everywhere; a failed publish can be overridden only per attempt, with elevated access and a recorded reason.

## 5. Channels

Reference mockup: [09-channels](../mockups/png/09-channels.png), showing the same nudge in all four channels with its trigger key and escalation position. Reference, not authority: UIUX-PLAN.md §10.

The coach is only active if it reaches people. Channels are the delivery layer for everything in §6 and a light command surface for the actions people take most.

### 5.1 The port

One `Channel` port, one driver per provider, all behind the same interface (TECHNICAL-PLAN.md §5). A workspace connects a provider once, members link their identity once, and every nudge, digest and escalation routes by member preference.

### 5.2 What each provider supports in v1

| Provider | Outbound | Inbound | Notes |
|---|---|---|---|
| Email | Everything, HTML and plain text, one-click action links | Not in v1 | Always available. The fallback for every other channel |
| Slack | Rich blocks with buttons, threads, per-space channel posts, direct messages | Slash commands and button actions | Self-serve installation. The first provider after email |
| Microsoft Teams | Adaptive cards, channel posts, direct messages | Commands and card actions | Requires tenant-admin consent |
| WhatsApp | Approved templates outside the conversation window, free-form inside it | Free-form conversational replies | Business API. Templates are pre-registered per nudge kind |
| Telegram | Messages with inline keyboards | Commands and callback actions | Simplest to operate. Useful where WhatsApp is unavailable |

### 5.3 The command surface

Declared once in `packages/core/src/channels/commands.ts`, each command naming one registry action and tested against the registry, so a chat command is the same action as a button:

| Command | Does |
|---|---|
| Check in | Walks the member through their due check-ins: status, confidence, one line of narrative, key result values. Conversational on WhatsApp and Telegram, a modal on Slack and Teams that asks the first three; key result values stay with the conversation and the browser |
| Blocker | Logs a blocker on a key result in the session that is running: type and next action, due by the next check-in |
| Resolve | Closes a blocker that is done |
| Take | Takes a blocker on as the sender |
| Status | Returns one goal's health, progress and next check-in |
| Ack | Acknowledges a check-in awaiting the member's review |
| Commit | Adds one commitment to the session that is running |
| Ask | Sends the message to the copilot, grounded and permission-filtered |
| Snooze | Quiets nudges about one thing for a stated number of hours, a day by default, never the review inbox |

Every inbound message is signature-verified, resolved to a linked member, rate-limited, run through `can()`, and recorded with the channel named in the audit entry. An unlinked sender receives nothing at all, because a helpful error would confirm the workspace exists.

### 5.4 Routing and volume

- Each member has a primary channel and quiet hours in their own timezone.
- Only a human or guest member who is active and has a user account receives a nudge. A space role held by anybody else is skipped.
- A nudge outside quiet hours goes to the primary channel. Inside them it queues to the next open window, unless it is urgent: an escalation that has widened past the owner, step 3 or later.
- One nudge per subject per member per day, except when the escalation step increases.
- A held nudge is recorded once in that window for each rule and reason, and adds no inbox item while an unread one for the same subject exists.
- A workspace quiet mode silences everything except escalations.
- Snoozing a nudge never silences the review inbox. The obligation stays visible in the product.

## 6. The coaching agents

Two agents ship with every workspace. They are workspace members with `kind = 'agent'`, they appear in feeds and mentions, and they are accountable like anyone else. Both are on by default where a provider is configured, and both keep a reduced deterministic form when it is not: with AI off they still nudge, escalate, compute and cite rules. They lose only the language.

### 6.1 The OKR Coach

**Owns quality and practice.** Its whole vocabulary is METHOD.md.

| Runs | On |
|---|---|
| Continuously | Every write to a goal, key result, alignment link or cycle field |
| At each phase transition | The cycle's phase completion and its blocking items |
| Nightly | The semantic sweep: duplicates, conflicts, divergence, drift |
| On demand | A requested review of a goal, a space or the whole tree |

What it does:

1. **Evaluates every draft** against the METHOD.md §4 catalogue and writes the result to the goal's quality score and flags. This part is deterministic. With a provider configured it adds a suggested rewrite for each failing rule.
2. **Runs the semantic alignment review** (METHOD.md §5.3) and writes relink, dependency, conflict and gap findings alongside the structural ones, each with a severity, a specific reason and a one-click apply where the fix is mechanical.
3. **Watches for divergence**: a goal reported on track whose key results have not moved, a set whose average confidence contradicts its status, a forecast that misses while the champion says caution.
4. **Guards the gates**: when a facilitator tries to publish, it explains exactly which of the six gates is not met and what to do about it.
5. **Speaks at the moments that matter**: at Phase 3 exit if the not-doing list is empty, at Phase 4 if every key result is lagging, at Phase 5 if nothing was cut, at the close if the scores cluster near 1.0.
6. **Delivers the rhythm diagnostic** at the quarterly review, with specifics from the cycle rather than the generic sentence.

Every message carries the rule key, so the recipient can open the rule and disagree with it. A dismissed finding stays dismissed.

### 6.2 The OKR Champion

**Owns rhythm and momentum.**

| Runs | On |
|---|---|
| Hourly | The nudge queue: what is due now, per member, per channel |
| Daily | The morning summary in each member's local timezone, the staleness sweep, blocker aging, KPI corridor checks |
| Weekly | Opening and closing the session, assembling the digest, updating the streak |
| Per cycle | The planning countdown and the quarterly review preparation pack |

What it does:

1. **Chases check-ins.** Reminds before the due date, on the day, and daily after, escalating up the ladder.
2. **Chases acknowledgements.** A published check-in with no acknowledgement after a day is a reviewer nudge, and after three days an escalation.
3. **Runs the blocker clock.** A blocker's next action is due by the next check-in of the goal it blocks (METHOD.md §7.3). The day before, it reminds the owner. When the check-in passes with the action open, it tells the coordinator, and the sponsor only where the workspace puts the sponsor in its ladders. It never re-opens a discussion, it moves the clock.
4. **Opens and closes the weekly session.** Posts the agenda, collects confidence from members who cannot attend, marks the session held or skipped, updates the streak, publishes the digest.
5. **Watches the KPI corridors.** When a KPI drops out of the healthy corridor it tells the owner. When it stays unhealthy for two consecutive periods it drafts the recovery OKR and proposes it.
6. **Prepares the sessions.** Before a quarterly review it assembles the pack: scores ready to confirm, missed key results awaiting a cause, retro prompts, the process-health survey, and the draft minutes skeleton.
7. **Runs the planning countdown.** As the publication deadline approaches it tells the sponsor and the facilitator what is missing, phase by phase, week by week.

### 6.3 The escalation ladder

Configurable per workspace. The defaults are canon in METHOD.md §11:

| Step | After | Goes to |
|---|---|---|
| 1 | Due date reached | The champion or the owner |
| 2 | 1 day overdue | The champion again, on their primary channel |
| 3 | Grace exceeded (3 days by default) | The reviewer where the goal has one, and the goal renders outdated |
| 4 | 7 days overdue | The space coordinator |
| 5 | 14 days overdue | The cycle sponsor, only where the workspace puts the sponsor in its ladders. Otherwise the ladder stops at the coordinator, and the sponsor sees stale goals in the weekly digest |

Blockers run their ladder against the next check-in, the clock METHOD.md §7.3 gives them: the owner the day before it, the coordinator once it passes with the action open, and the sponsor only where the workspace adds them, once the check-in after that passes too. A key result whose confidence falls into the low band is raised with the coordinator the same day, and at 0.3 and below with the sponsor only where the workspace turns critical escalation on.

Escalation is always visible to the person being escalated past. Nobody is reported behind their back.

A dormant member (METHOD.md §11, "Dormant member hold") gets no mail or chat message, an urgent escalation included. Their inbox still fills, and the weekly digest is not held.

### 6.4 The full trigger catalogue

Every proactive message the product sends. Each row is a rule key, and each writes a nudge record. Where METHOD.md §10 gives a situation a line, the message carries it under its headline, in the document's words from `packages/method` (P9-T21). The catalogue's keys, default recipients and default timings ship as data in `packages/method`; a message citing a key the package does not define fails the build.

**Rhythm triggers, owned by the Champion**

| Rule | Fires | Recipient |
|---|---|---|
| `checkin.due_soon` | 1 day before the anchor day | Champion |
| `checkin.due` | On the anchor day | Champion |
| `checkin.week` | On the anchor day, where two or more of the champion's goals are due; it takes the place of their `checkin.due` that day (OKRGoal UX review, backlog 8) | Champion. One message, opening the check-in walker |
| `checkin.overdue` | Daily past the due date, escalating | Champion, then the ladder |
| `checkin.stale` | Grace exceeded | Champion and reviewer. The goal renders outdated |
| `checkin.peer` | Grace exceeded, where the workspace turns on the peer step (METHOD.md §12.1) | One peer from the goal's space, in place of the reviewer, asked to offer a hand (METHOD.md §2.5) |
| `ack.owed` | 1 day after publication | Reviewer |
| `ack.overdue` | 3 days after publication | Reviewer, then the ladder |
| `blocker.warning` | 1 day before the check-in the next action is due by | Blocker owner |
| `blocker.overdue` | That check-in passes with the action open | Coordinator |
| `blocker.escalated` | The check-in after it passes too, where the sponsor is in the ladders | Sponsor |
| `confidence.critical` | A key result's confidence falls into the low band, and not a key result drafted low that stays there; at or below 0.3, the sponsor too, only where critical escalation is on (P9-T19a-c-a) | Coordinator, same day: the company space's coordinator for a company objective. The sponsor where critical escalation is on |
| `commitment.due` | End of the commitment week | Owner |
| `session.due_soon` | 1 day before the weekly session | Coordinator and space |
| `session.open` | At the scheduled start | Space |
| `session.missed` | 1 day after a missed session | Coordinator, then sponsor |
| `session.left_open` | A weekly session still running past its §11 length (`sessions.weeklyMinutes`, upper bound), for one day; carries the Champion's proposal to close it (plan 0.7.0 A13) | Facilitator, or the space's coordinator where the session names none |
| `streak.at_risk` | The week would break the streak | Coordinator |
| `digest.weekly` | After the session closes | Space and leadership |
| `digest.daily` | The member's local morning | Everyone opted in who is not dormant |
| `kpi.watch` | A KPI enters the watch corridor | KPI owner |
| `kpi.unhealthy` | A KPI enters the unhealthy corridor | KPI owner, and the active cycle's sponsor where one exists |
| `kpi.recovery_proposed` | Unhealthy for two periods | KPI owner, with a drafted recovery OKR |
| `kpi.recovered` | Achievement re-enters the healthy corridor | KPI owner, proposing to close the recovery OKR |
| `cycle.planning_opens` | Six weeks (annual) or four weeks (quarterly) before the start | Sponsor and facilitator |
| `cycle.phase_blocked` | A phase's completion conditions are unmet as its window closes | Facilitator |
| `cycle.deadline` | 14, 7 and 1 days before the publication deadline | Sponsor and facilitator |
| `cycle.starts` | Day one | Everyone |
| `cycle.review_due` | Two weeks before the cycle ends | Facilitator |
| `cycle.closing` | The cycle ends unscored | Facilitator and sponsor |
| `channel.reconnect_needed` | A send to the member’s primary channel fails | The member, by email and in-app. Operational rather than a practice rule, and it is in this catalogue because every proactive message is a nudge row and every nudge row cites a key from here (P5-T01b-b) |

**Quality triggers, owned by the Coach**

| Rule | Fires | Recipient |
|---|---|---|
| `quality.draft_failing` | Live as a draft is written | The author, inline |
| `quality.gate_blocked` | On a publish attempt | Facilitator |
| `quality.no_not_doing` | The end of an annual Phase 3 without a not-doing list | Sponsor and facilitator |
| `quality.too_many_objectives` | A level exceeds its cap | Facilitator |
| `quality.all_lagging` | An objective's key results are all lagging | Champion |
| `quality.no_baseline` | A key result lacks a baseline at Phase 4 exit | Champion |
| `quality.committed_floor` | A committed key result drafted or checked in below 0.7 confidence (METHOD.md §3.2) | Champion |
| `quality.sandbagging_draft` | Average draft confidence on an objective's aspirational key results above 0.9 | Champion and facilitator |
| `quality.sandbagging_close` | Three quarters or more of a closed cycle's aspirational key results scored 1.0 | Sponsor |
| `quality.orphan_goal` | A goal below company level has no parent and no stated reason (METHOD.md §5.2) | Champion |
| `quality.level_skip` | Alignment skips a level, under a stricter profile only: AL-3 is off by default | Champion |
| `quality.silo` | A department subtree has no horizontal dependency, under a stricter profile only: AL-6 is off by default | Department lead |
| `quality.conflict` | Two goals may double-count or oppose, from the semantic sweep. Advice, and it says so | Both champions |
| `quality.dependency_unowned` | A dependency is unconfirmed, not escalated, and has no risk owner | Champion |
| `quality.no_cuts` | Capacity checked with nothing cut | Facilitator |
| `quality.divergence` | Reported health disagrees with the data within the divergence window | Champion and reviewer |
| `quality.trending_off` | The forecast misses the target | Champion |
| `quality.process_health_low` | A process-health statement scores low at review | Sponsor, as next cycle's improvement action |
| `quality.review_requested` | A member mentions the Coach in a comment on a goal (§6.5, "Conversation"; plan 0.7.0 A8) | The member who asked. The review itself is the Coach's reply in that thread |

### 6.5 Agent definition and runs

- **Identity.** An agent row owns a member record with `kind = 'agent'`. It has a name, an avatar and a profile, and appears in feeds, mentions and audit like anyone. The Coach and the Champion ship as seeded agents; a workspace may create more.
- **Definition.** A persona, staged instructions (planning and execution) that are versioned like prompts, a provider and tier choice, a schedule, an autonomy policy, a sandbox flag and an access scope.
- **Least privilege.** The agent's member group gets explicit bindings on named spaces, goals and KPI trees only. Read-only by default with per-resource write grants. Never a workspace-wide grant.
- **Runs.** A durable state machine: planning, running, then completed, failed or cancelled, with a task list. The planning phase decomposes the work. The execution phase pops one task per job, runs a bounded tool loop, appends a human-readable log, and reschedules itself until done. Runs resume across restarts, and every tool call carries the run identifier. Built at completeness review M-11 for a run started with its task list already decomposed: `agents.startRun` queues the first step through the outbox in the transaction that writes the run, the relay hands each step to the executor in `packages/agents`, and each step queues the next. A step names its task index, so a redelivered row is skipped rather than taken twice. A custom agent has no deterministic form: at every step the host resolves the agent's tier (default `deep`) through its one provider choke point, and a run with no provider, or whose egress level lets nothing reach it, ends cancelled with the reason in its log. A read task runs as the agent in every mode rather than becoming a proposal. **The planning phase, built at 0.7.0 (plan A7, [agent-instructions](../design/agent-instructions.md)):** the stage's instructions (planning in phases 0 to 5, execution in 6 and 7, versioned in `ai_prompts`) and the titles, states and numbers in the agent's bindings go to the model, which may choose reads and writes from the `core` toolset and never a destructive action; every task is checked against its action's schema, and a person starts the run from the preview.
- **Write policy.** `sandbox` returns simulated results and commits nothing. `propose` (the default) turns every write into a proposal envelope queued to the review inbox, where a human applies or dismisses in bulk. `scoped_direct` commits immediately within the agent's bindings, still fully audited.
- **Cost.** Every step meters under the agent. Per-agent and per-workspace caps halt a run mid-flight with a clear log line.
- **Conversation.** An agent is addressable. Mention the Coach on a goal and it reviews that goal and replies in the thread. Built at plan 0.7.0 A8: the comment enqueues the request in its own transaction, the relay has the Coach review the goal through its own bindings against METHOD.md §4.1 and §4.2 with no provider, the reply is a comment answering the one that asked, every point citing its check, and the person who asked gets one `quality.review_requested` nudge under the ordinary suppression rules. A goal the Coach cannot see gets no reply. The words are the method's; no model phrases them yet ([agents.md](../design/agents.md) §14).

## 7. Schema

Conventions from TECHNICAL-PLAN.md §3 and §4 apply. Credentials and token hashes are never selected to the client.

| Table | Key columns |
|---|---|
| `ai_providers` | provider, base URL, enabled, allow user keys |
| `ai_credentials` | owner (workspace or user), provider, key ciphertext, key hint, status |
| `ai_models` (global) | provider, model identifier, context window, capabilities, cost in and out, tiers, active |
| `ai_model_policies` | tier to provider, model, sampling and JSON mode |
| `ai_feature_settings` | feature key, enabled, tier override, quota |
| `ai_prompts` | feature key or agent identifier and phase, version, system prompt, default flag |
| `ai_threads` / `ai_messages` | Copilot and agent conversations anchored to a subject, roles, tokens, cost |
| `ai_answer_ratings` | member, the answer rated (`message_id`), `rating` (`up` / `down`), optional note (at most 500 characters), `shared`, the answer's model copied at rating time. One live row per member per answer. Soft deleted with its conversation; removed by the retention sweep after `agentToolCallRetentionDays` (plan 0.9.0 FB1) |
| `ai_tool_calls` | member, the grant or agent token it came through (none for the copilot's own reads, `source = 'copilot'`, 0.9.0), tool, the scope it needed, outcome (where the call stopped), refusal code, up to five ids the input named, duration. **Never an input value, an output or a refusal sentence** (changed in 0.7.0 with Akmal's approval: docs/design/agent-tool-calls.md). Kept 90 days by default. An administrator sees each copilot read with the member it was made for |
| `ai_usage_events` | member or agent, feature, source (copilot, mcp, assist, agent, rest, channel), provider, model, tokens, cost, latency, status, flagged |
| `embeddings` | subject, chunk, content, vector, model, content hash |
| `agents` | member reference, definition, planning instructions, execution instructions, provider and tier, schedule, autonomy (`sandbox` / `propose` / `scoped_direct`), scope, enabled, built-in kind (`coach` / `champion` / `custom`) |
| `agent_runs` | agent, trigger, status, tasks, append-only log, started and finished, error, cost |
| `proposed_changes` | run, action, payload envelope, subject, status (`pending` / `applied` / `dismissed`), decided by and when |
| MCP authorisation | `oauth_clients`, `oauth_grants`, `oauth_codes`, `oauth_access_tokens`, `oauth_refresh_tokens` with rotation lineage, `mcp_sessions` |

The `nudges`, `nudge_rules` and `channel_*` tables live in TECHNICAL-PLAN.md §4.11, because they serve notifications as well as agents.

## 8. The MCP server

Any external agent drives OpenOKR as the authenticated user.

### 8.1 Shape

| Aspect | Decision |
|---|---|
| Role | OpenOKR is the server. The user's agent is the client |
| Transports | Streamable HTTP for hosted clients, and standard input and output for local or air-gapped desktop agents |
| Authentication | OAuth 2.1 authorisation code with PKCE for the HTTP transport. Scoped tokens remain for local and scripted use. For standard input and output, `okr login --url <instance> --mcp` gets the agent token `okr mcp` uses from the browser device login, beside the script token, so nobody copies one by hand (0.12.0 W2, [agent-stdio](../design/agent-stdio.md) §6) |
| Identity | One grant is one user and one workspace, chosen at a consent and workspace-picker screen. Tool schemas never take a workspace identifier. **From 0.12.0 a person may also sign up, or sign in, through their own agent** (decision N1 of plan 0.12.0): the agent asks for their email address, the person approves from a mailed link by typing the number the agent shows, and the agent's session is signed in with an ordinary agent token. The registration policy is the only rule about who may have an account, on this path as on the web. An instance may turn the path off. Design: [agent-sign-up](../design/agent-sign-up.md) |
| Enforcement | Every call resolves the acting member, applies the tenant setting, and runs the registry's `can()`. A tool needs the scope of its safety class: `read`, `write` or `destructive`. There is no admin scope: an administrative tool needs the scope of its class and the member's level from the role matrix through `can()`. Membership and suspension are revalidated per request, and losing membership revokes the grant |
| Limits and audit | Per-token rate limits and cost caps. Every call writes a tool-call row; a write and a scope refusal also write an audit event (0.7.0, docs/design/agent-tool-calls.md) |
| Egress | The MCP server makes no outbound AI calls of its own, so it is air-gap safe by construction |

### 8.2 The authorisation server

- Endpoints for authorise (sign in, pick a workspace, consent), token (code and refresh grants) and dynamic client registration.
- Discovery documents for protected-resource metadata, authorisation-server metadata and OpenID configuration, each with the transport-suffixed variants and cross-origin preflight. Unauthorised responses carry a challenge pointing at the resource metadata.
- Clients: a static allow-list, client metadata documents, and dynamic registration. Every client metadata fetch goes through the outbound-request rules. Native-application redirect rules are enforced, with custom schemes allowed only to the callback path and dangerous schemes denied. Redirects must use transport security in production. Public clients only.
- Tokens: single-use authorisation codes consumed in a transaction, short-lived access tokens, refresh tokens that rotate on every use with reuse detection that revokes the whole grant lineage, and resource binding validated at issue and on every request so an API token is not an MCP token. Every secret is stored as a hash with a type prefix.
- Sessions: the session identifier is bound to the grant, protocol version is negotiated, header discipline is enforced, origin is validated against rebinding, and errors are sanitised.

### 8.3 What the server exposes

- **Tools**, generated from the action registry, spanning the whole product: cycles and phases, goals and key results, check-ins and acknowledgement, blockers, commitments, sessions, KPIs and records, alignment, initiatives, tasks, documents, comments and search. Each carries a read-only or destructive hint, a safety class, scopes, schemas and examples. Lifecycle and destructive actions are included and pinned by a catalogue invariant test. Plus a global permission-filtered `search` and a `fetch` that turns a canonical OpenOKR URL into structured content with a citation, so research connectors work. A connection sees the toolsets its address names (`core` by default, then `work`, `facilitation`, `room`, `admin`, `integrations` or `all`), filtered to the tools its scopes can call; every tool stays reachable by naming its toolset. Actions that exist only for the importer, the scheduler or the copilot's own bookkeeping, and AI assists that need a provider the MCP server never calls, are not agent tools (docs/design/mcp-toolsets.md).
- **Resources**: read-only handles for a goal, a cycle, a scorecard, a KPI tree or a slice of the Work Map.
- **Prompts**: server-side templates such as "run my weekly check-in", "review this quarter's OKRs against the canon", "prepare my quarterly review", "what do I owe this week".

## 9. Retrieval

pgvector with no new service. An outbox-driven worker chunks and embeds goals, key results, check-ins, blockers, sessions, documents, comments and cycle artifacts on write, keyed by content hash. Retrieval is always access-filtered through the same layer as reads, with hybrid ranking against full text. Local embeddings keep retrieval air-gap safe. Chunks are passed as cited, untrusted data. Where pgvector is unavailable, semantic features degrade to full text and everything still works.

**Retrieval is one of the copilot's tools (plan 0.9.0 L2b).** The copilot no longer learns about the workspace from retrieval alone. It calls a curated set of the product's own read actions in a loop, as the asking member, and `passages` (this section's retrieval, access-filtered as before) is one tool among them. Retrieval still runs first, so a provider that cannot call tools, or a first round that fails, answers from passages exactly as before. See [copilot-live-data](../design/copilot-live-data.md) section 3.

**As built at 0.7.0 (plan A10).** A document is embedded once it is published, never as a draft. A session is embedded as its shared record: its title, the wins it named and the shifts it agreed, never the facilitator's per-stage notes, which are private by design. KPIs are embedded too, by title and description, and like their search rows every member reads them. "Cycle artifacts" are the learnings and next-cycle drafts; a cycle itself is a period with a name and no prose, so it is not embedded. Rows written before 0.7.0 are embedded on their next write, as nothing reindexes the past.

## 10. Evaluation, quality and degradation

- **Evaluation harness.** Golden fixtures per capability against a deterministic mock provider, asserting schema validity, tool selection, latency and the absence of personal data in prompts. An optional live smoke test on a cheap model, never blocking CI.
- **Method conformance.** The Coach's rule citations are checked against `packages/method`. A message that cites a rule the package does not define fails the build.
- **Degradation leg.** CI boots with the provider off and asserts every P0 flow passes, every AI affordance is hidden or disabled, and both agents still nudge, escalate and compute.
- **Live transport tests.** Drive the real authorisation and transport stack end to end and assert that an under-privileged call is denied and no cross-tenant data appears in any result. The claim that every call is permission-checked is machine-verified, not asserted.
- **Prompt gating.** A prompt version that regresses the evaluation set fails the check.
- **Ratings feed the fixtures by a person's hand (plan 0.9.0 FB1).** A member's thumbs-down on a copilot answer, shared with AI administrators, is a real failure the hand-written sets did not guess. `pnpm copilot:feedback --workspace <slug>` prints those with names and numbers replaced. Nothing is turned into a fixture automatically, because fixtures are committed to a public repository.
- **Agent safety tests.** Sandbox commits nothing. Proposal mode commits nothing until applied. A cost cap halts a run mid-flight. An instruction injected into retrieved content cannot exceed the agent's bindings.
- **As built at 0.7.0 (plan A9).** One set per drafter capability, 23 in all, each passing whole against the mock: decision A4's bar, stated per capability in [ai-evaluation](../design/ai-evaluation.md) §5. The unit suite runs them, so a built-in prompt that regresses one fails CI; `ai.updatePrompt` runs the key's set and refuses a version that fails it; a stored version is sent only while it passes, which also covers one saved before the gate; the usage card computes the latest results as it renders; and `pnpm ai:evaluate --provider --model` is the live smoke test. Before A9 nothing sent a saved version, and the two built-in texts the card showed were not the ones the drafter sent; both are fixed.
- **Nudge tests.** Deduplication holds under bursts. Quiet hours defer. Escalation advances exactly one step. A snooze never hides a review-inbox obligation. Volume per member per week stays under the configured ceiling in a simulated month.

## 11. Decisions

| # | Decision | Position |
|---|---|---|
| A1 | Default posture | On per feature where a provider is configured |
| A2 | Drivers in v1 | Anthropic, OpenAI, Google, OpenRouter, Ollama, OpenAI-compatible and off. Further vendors are new drivers behind the same port |
| A3 | Per-user keys | Allowed, admin-toggleable |
| A4 | Evaluation pass bar per capability | Set per capability in its design document |
| A5 | Agent default autonomy | Propose and approve. Scoped direct writes require admin opt-in per agent |
| A6 | Embedding model and dimension | Open. The column is kept swappable |
| A7 | Nudge volume ceiling per member per week | Five. A workspace setting in the METHOD.md §11 registry; anything past it waits for the member's next daily digest, which is not itself held or counted. |
| A8 | Outbound MCP, meaning the copilot calling external tools | Later. The registry is designed so it bolts on |

**Copilot live data.** Decided by Akmal on 11 November 2026, "design approved for all", with the model changed by him in D8. The reasons are in [copilot-live-data](../design/copilot-live-data.md) section 10.

| # | Decision | Position |
|---|---|---|
| D1 | How the copilot learns about data | It reads through the product's own actions, as the member |
| D2 | Which reads it may call | A curated dozen and `passages`, not the agent surface's whole core toolset |
| D3 | Which edits become proposable | Five more edits, in design section 4.1 |
| D4 | Whether any write may skip the apply step | No. Every change stays a proposal the member applies |
| D5 | Undo for edits | The before values are stored when a proposal is applied (migration 2) |
| D6 | Recording the copilot's reads | In `ai_tool_calls` beside the agent surface's (migration 1, L3) |
| D7 | Limits | Fixed: 4 rounds, 6 reads a round, 6,000 characters a result. Not settings |
| D8 | Model | GPT-6 Luna is the default for `fast` and `balanced` on OpenRouter. Sonnet 5.5 was the recommendation |
