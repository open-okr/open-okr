# Signing up and signing in from an AI agent

Status: **Design approved by Agung on 21 December 2026**, with every open question answered as recommended. (§19: Q1 a, Q2 a, Q3 a, Q4 a, Q5 a, Q6 a, Q7 20, Q8 a). Plan 0.12.0 row S1, written on 21 December 2026 against `agung` at `918d8e1a`. It covers rows S2 to S9 and T5 of [the plan](../plans/release-0.12.0.md). Akmal answered N1 to N8 on 18 December 2026, each as recommended (plan §6.1). Those answers are the direction; this document is the mechanism. Agreeing to N1 to N8 is not approval of this document.

Design first, because it is a change to authentication, access and tenant isolation, and S2 is a migration (CLAUDE.md). Nothing here changes METHOD.md.

Authority: AI-NATIVE-PLAN §8, TECHNICAL-PLAN §4 and §4.14, [agent-surface](agent-surface.md), [registration-policy](registration-policy.md), [email-verification](email-verification.md), [setup-code](setup-code.md), [token-scope-ceiling](token-scope-ceiling.md), [irreversible-scope](irreversible-scope.md), [mcp-toolsets](mcp-toolsets.md).

## 0. What exists, read from the code

| Piece | Where | What it does today |
|---|---|---|
| The device login | `packages/core/src/api/device.ts`, table `device_authorisations` (migration 0059) | A terminal asks, a signed-in person approves at `/account/device`, the next poll mints a `rest` token. Codes are hashed. Ten minutes. Poll every 5 seconds |
| The agent endpoint | `apps/web/app/api/mcp/route.ts` | Origin, then the bearer token, then version, toolsets, body, rate limit, session, protocol. With no token every request answers 401 with the RFC 9728 challenge |
| MCP sessions | `mcp_sessions` (migration 0063) | A row only for an OAuth grant. `workspace_id` and `grant_id` are both `not null`. An agent token gets no session |
| Agent tokens | `api_tokens`, audience `mcp` | `expires_at` may be null. `last_used_at` is stamped. **No rule refuses a token for being unused** |
| Account creation | `user.create.before` and `after` in `packages/core/src/auth/auth.ts` | Admits the unclaimed-instance claim (with the setup code), a personal invitation through a cookie, and two provisioning authorities, `directory_sync` and `demo` (`provisioning-authority.ts`). The after hook makes the workspace with `defaultWorkspaceName` |
| Registration policy | `packages/core/src/workspaces/registration.ts` | `invite_only`, `company_domains`, `open`. One function, `registrationRefusal`, reads it |
| Whether mail is delivered | `resolveRequireEmailVerification` in `packages/core/src/auth/signup-policy.ts` | True only when `mail.transport` is `smtp` |
| Scope words | `SCOPE_DESCRIPTIONS` in `packages/core/src/api/oauth/consent.ts` | One sentence per scope. Only `read`, `write`, `destructive` exist (`TOKEN_SCOPES`) |
| A scope refusal at `/api/mcp` | `packages/core/src/api/mcp/dispatch.ts` | A tool result saying which scope is missing. Never a 403 |
| SSO enforcement | `packages/core/src/auth/sso-enforcement.ts` | A domain a workspace enforces SSO for may only sign in through the provider |
| Second factor | `requireSecondFactor` (workspace setting), Better Auth `twoFactor` | A workspace may require one. An account may have one |
| A switch to turn agent connections off for a workspace | none | **Does not exist.** An administrator can end connections one by one on Agent connections (`/admin/connections`) |
| A sweep for spent device requests | none | **Does not exist.** Plan row S2 assumed one. Spent and expired `device_authorisations` rows stay forever today |
| Who may change an instance setting | The server actions on Admin > General | Was `requireAccessLevel(full)` in the caller's current workspace. **As built (S1-Q4):** a live `full` member of the instance's first workspace only, through `resolveInstanceAdministrator` in `packages/core/src/workspaces/instance-administrator.ts`; refused on a cloud, where `requireOperator` decides. Finishing setup needs a session on an unconfigured instance with an account. See §12 and §19 Q4 |

## 1. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **The agent path is one request record with three ways to finish it**: a person approves from a mail (the ordinary case), the setup code on an unclaimed instance (S8), or an invitation's own token (S6, N6) | One record, one set of limits, one audit vocabulary. The three proofs differ, the rest does not |
| D2 | **A table of its own, `agent_sign_in_requests`. Not new columns on `device_authorisations`** (S2's question). Reasons in §3.1 | The two flows share a shape and differ in nearly every column that matters |
| D3 | **The proof is the link and the number** (N2, N3). The mail holds a one-use link. The agent shows a two-digit number. The person types the number on the page | The secret stays in the mailbox. A typed number cannot be approved by a careless tap |
| D4 | **The start answer is the same for every address**: a request id, the number, when it expires, how often to ask | The start tool must never say whether an address has an account, is invited, or is refused |
| D5 | **Approval creates nothing.** The agent's first status poll after approval creates or finds the account, joins or makes the workspace, mints the token and signs the session in, in that order, once | A request approved and never collected leaves no account behind. Same pattern as the device login, where the poll mints |
| D6 | **Only the MCP session that started a request may finish it.** The session id is issued by the server, signed, and stored only as a hash on the request | A request id seen anywhere else is useless |
| D7 | **The account is made through Better Auth**, under a new provisioning authority `agent_sign_in`, with a random password that is never sent, and arrives with `emailVerified: true` | One hook decides who may have an account. The approved link proved the mailbox, exactly as a personal invitation link does (email-verification §12) |
| D8 | **The registration policy is the only rule about who may have an account**, on this path as on the web. It is read at start and again at completion | N5. Two readers of one rule, never two rules |
| D9 | **One instance switch, `auth.agentSignIn`, on by default** (N5). Off, the three tools answer that the instance does not take sign-ins from agents, the same sentence for every address | The registration policy already closes a claimed self-hosted instance to strangers |
| D10 | **What approval grants** (N4): the session is signed in, and an agent token with `read` and `write` is shown once so the agent can connect again later. `destructive` only when asked for and shown on the page in its own sentence | Every new conversation would otherwise be a new mail |
| D11 | **The token is an ordinary `mcp` agent token**, named `Agent sign-in: <client name>`, listed on Your account > Connections and Admin > Connections, and revoked there | Nothing new to find or end |
| D12 | **The token lives a year, or 90 days unused, whichever comes first.** `api_tokens` gains `unused_expiry_days`, null for every existing token | The plan's recommendation. No existing token changes meaning |
| D13 | **A signed-in session lasts 24 hours idle.** `mcp_sessions` gains `api_token_id`, and `grant_id` becomes nullable, with a check that exactly one is set | A session must be bound to something. Today only a grant can hold one |
| D14 | **Every agent token connection gets a session row too**, not only the ones made by sign-in | T5 needs a session to step up. It also records the client's name for tokens (Q11 widened), as plan row S5 asks |
| D15 | **Step-up (T5) widens a session, not a token.** An approved request for `destructive` lets that one session call destructive tools for 60 minutes. The token keeps the scopes it was minted with | Asking each time is the point. A token that quietly gained `destructive` would raise the ceiling `token-scope-ceiling.md` sets for every later connection |
| D16 | **An OAuth grant steps up the OAuth way**: a 403 with `error="insufficient_scope"` and the scope it needs, so the client asks again through the consent screen | A hosted client cannot keep a session of ours, only a grant |
| D17 | **No browser session is ever created by this path.** Neither the approval page nor the consent screen's email sign-in signs anybody into the browser | A person who only wants their agent never holds a browser session they did not ask for |
| D18 | **An account with a second factor, or a member of a workspace that requires one, or an address under an enforced SSO domain, cannot be approved this way.** The page says why and how to connect instead (consent screen or device page) | A mailbox is one factor. The path must not become the way around a second factor or an identity provider |
| D19 | **The sign-in surface is opt-in by address while the effect on hosted clients is unknown**: `/api/mcp?signin=email` answers without a token, plain `/api/mcp` stays exactly as today | See §7.1 and Q1. A hosted client that today starts OAuth on the 401 at `initialize` must not stop doing so |

## 2. The sequence

| Step | Who | What happens |
|---|---|---|
| 1 | Agent | `initialize` at `/api/mcp?signin=email` with no token. The answer carries the sign-in `instructions` and an `Mcp-Session-Id` |
| 2 | Agent | Asks the person for their email address. For a new person, optionally their name and a workspace name. Never a password, never a code |
| 3 | Agent | `account.startSignIn { email, name?, workspaceName?, language?, scopes? }` |
| 4 | Server | Checks the switch and the limits. Decides the case privately (§4). Stores hashes and the encrypted details. Queues one mail through the outbox in every case. Answers `{ requestId, number, expiresAt, pollSeconds }` |
| 5 | Agent | Tells the person: "Open the mail from {instance} and enter 47." |
| 6 | Person | Opens the link (S-52), reads what is asked, types the number, presses Approve |
| 7 | Agent | `account.signInStatus { requestId }` every `pollSeconds` from the same session. The first answer after approval completes (D5) and returns the token once |
| 8 | Agent | Calls the setup checklist (T1), then works as the person |

Example answers, as the agent sees them:

```
account.startSignIn  -> { "requestId": "0193f2…", "number": 47,
                          "expiresAt": "2027-01-04T09:15:00Z", "pollSeconds": 5 }
account.signInStatus -> { "state": "pending" }
account.signInStatus -> { "state": "signed_in", "token": "ook_mcp_…",
                          "tokenExpiresAt": "2028-01-04T09:00:00Z",
                          "scopes": ["read","write"], "workspace": "Acme",
                          "member": "Priya Shah", "newWorkspace": true }
account.signInStatus -> { "state": "refused" }   // the person pressed "This was not me"
account.signInStatus -> { "state": "expired" }   // nobody approved in time, or it was never approvable
```

## 3. The record

### 3.1 Why a table of its own (S2's question)

| Concern | `device_authorisations` | What this path needs |
|---|---|---|
| Who holds the secret that polls | The terminal holds `device_code` | The MCP session holds its id. No second secret is handed out |
| What the person enters | Nothing; they open a URL carrying `user_code` while signed in | A two-digit number on a page where they are not signed in |
| The account | Exists; the approver is signed in | May not exist until completion |
| `approved_member_id` | Set at approval | Null for a new account until completion |
| Personal data | None | The address, and for a new person a name and a workspace name |
| Extra purposes | None | Step-up (T5), consent screen origin (S7), invitation token (S6), setup code (S8) |
| What it mints | A `rest` token (an `mcp` one after W2) | An `mcp` token and a session binding, or nothing (step-up, consent) |

Merging would make three of the device table's `not null` columns nullable, add about ten columns the device flow must ignore, and widen a shipped policy. Two tables of the same family, each narrow, are easier to reason about than one wide one. The device login is unchanged by this design.

### 3.2 `agent_sign_in_requests` *(a second policy key, hard delete)*

| Column | Type | Meaning |
|---|---|---|
| `id` | uuid | The request id the agent holds. Useless without the session |
| `workspace_id` | uuid null | Null until approval for an existing account, or completion for a new one |
| `purpose` | text | `sign_in` or `step_up` |
| `origin` | text | `mcp` or `consent_screen` (S7) |
| `link_hash` | text, unique | SHA-256 of the 32-byte link secret in the mail |
| `holder_hash` | text | SHA-256 of what may finish the request: the MCP session id, or for S7 the waiting browser's cookie |
| `email_hmac` | text | HMAC-SHA256 of the lower-cased, trimmed address, keyed with `BETTER_AUTH_SECRET`. For limits and for finding an open invitation, never shown |
| `details_ciphertext`, `details_data_key`, `details_key_id` | text | Envelope-encrypted `{ email, name?, workspaceName?, language? }`. Needed to send the mail and to create the account. Gone with the row |
| `number` | smallint | 10 to 99. **Stored in the clear on purpose**: it is not a secret, the agent already shows it, and any hash of a two-digit number is reversed by trying all ninety |
| `wrong_numbers` | smallint, default 0 | The third wrong number refuses the request |
| `client_name` | text | What the client calls itself (`clientInfo` or the registered OAuth client name). Untrusted, shown escaped and labelled "calls itself" |
| `requested_scopes` | text[] | Exactly what will be granted. The page's POST takes no scopes, so there is nothing to widen |
| `invite_link_id` | uuid null | Set only when the agent presented an invitation token (S6 without mail) |
| `oauth_params` | jsonb null | For `consent_screen`: client id, redirect URI, PKCE challenge, scope, resource, state. None is a secret |
| `target_session_id` | uuid null | For `step_up`: the `mcp_sessions` row to widen |
| `approved_user_id` | uuid null | For an existing account, the account approved |
| `approved_at`, `refused_at`, `cancelled_at`, `consumed_at` | timestamptz null | State is the timestamps, as in migration 0059 |
| `refusal` | text null | `person`, `wrong_number`, `policy`, `second_factor`, `sso`, `suspended`. For the audit row; never told to the agent |
| `expires_at` | timestamptz | `created_at` plus `auth.agentSignIn.linkMinutes` |
| `last_polled_at` | timestamptz null | `slow_down` below `pollSeconds`, as RFC 8628 |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | The repository's columns |

**Policy** (the same shape as `device_authorisations`, in the same migration):

```
using (
  workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
  or link_hash   = nullif(current_setting('app.agent_request_hash', true), '')
  or holder_hash = nullif(current_setting('app.agent_request_hash', true), '')
)
with check (
  (workspace_id is null and (link_hash = <setting> or holder_hash = <setting>))
  or workspace_id = <app.workspace_id>
)
```

A caller reaches only the row whose secret it already holds. Limits are not counted from this table (they would need a wider read): they are counters in the cache port, the one the sign-in rate limit already shares across replicas.

**Removed, not soft deleted.** A scheduled purge deletes rows spent, refused, cancelled or expired more than an hour ago. Hard delete because the row holds an encrypted address and nothing reads it afterwards; the audit chain keeps the history.

**As built (S2, decided by the owner on 21 December 2026).** The policy above shows a purge nothing, because a purge holds no secret. Migration 0178 adds a second policy, `agent_request_purge`, `for delete` only, under its own key `app.agent_request_purge`, and only for a row whose `consumed_at`, `refused_at`, `cancelled_at` or `expires_at` is more than an hour past. `purgeFinishedAgentSignInRequests` (`packages/core/src/auth/agent-sign-in-purge.ts`) sets the key and runs a bare `delete` with no WHERE and no RETURNING, so no SELECT policy applies and the key reads nothing. The scheduler runs it as the instance job `auth.purgeAgentSignInRequests`, hourly at a quarter past. `app.instance_admin` was not reused because it also opens instance settings and the tenant rows.

**Spent `device_authorisations` rows are not purged by this change.** Nothing removes them today; plan row W6 records it as a follow-up. `pnpm keys:rotate` skips the table: a row lives under two hours, and one it cannot decrypt is treated as expired.

### 3.3 Changes to two existing tables

| Table | Change | Why |
|---|---|---|
| `mcp_sessions` | `grant_id` nullable. New `api_token_id uuid null` referencing `api_tokens`, `on delete cascade`. Check: exactly one of the two is set. New `step_up_scopes text[] null`, `step_up_until timestamptz null` | D13, D14, D15. The policy is unchanged: it already finds a row by `session_hash` |
| `api_tokens` | New `unused_expiry_days smallint null`. Resolve refuses a token when it is set and `coalesce(last_used_at, created_at)` is older than that many days | D12. Null for every existing token, so none changes |

Portability: `agent_sign_in_requests` is `exclude` ("A sign-in in progress. Short-lived, instance-bound, holds an encrypted address"). TECHNICAL-PLAN §7.2: no legacy source.

## 4. The cases, decided on the server

Decided at start, decided again at approval and at completion, because the world can change in fifteen minutes. The agent is never told which case it is before completion.

| The address | Policy | The mail says | On completion |
|---|---|---|---|
| No account, no invitation | Admits it | "Create an account and a workspace" | A new account and workspace, by the web's after hook, named from `workspaceName` or `defaultWorkspaceName` |
| No account, an open personal invitation for it | Any | "Join {workspace}" | The account, then the invitation accepted by the after hook exactly as a cookie invitation is, with its role and space. Seat limit as on the web |
| Has an account, one active membership | Any | "Connect your agent to {workspace}" | Signs in to it |
| Has an account, several | Any | The same, with a workspace picker on the page | Signs in to the one picked |
| No account, no invitation | Refuses it | "Somebody asked to create an account for this address. {instance} only takes {invited people / company addresses}." No link | Never approvable. The agent sees `pending`, then `expired` |
| Account suspended in every workspace, or only a placeholder member and no account | Any | "This address cannot be connected. Ask an administrator of your workspace." No link | The same |
| Account with a second factor, or every active membership is in a workspace requiring one. With several workspaces, one that requires a second factor is left out of the picker and cannot be approved | Any | A link to S-52, which explains and offers the consent screen or the device page | Never approvable this way (D18) |
| Domain under an enforced SSO connection | Any | The same, pointing at single sign-on | The same |
| Any, with the setup code, on an unclaimed instance | Not yet set | No mail | The first account, verified, as the wizard's claim (S8) |
| No account, with an invitation token that is personal for this address | Any | No mail | Joins as in row 2. Works with no mail transport (N6) |
| Has an account, with such a token | Any | "Join {workspace}", for the invitation the token names | Joins it once the mailbox approved. The token alone never acts for an account that exists (§11) |

**An address with no active membership but an account** (left every workspace) is treated as row 1 under the policy. See Q6.

## 5. Threats and what answers each

| Threat | Answer |
|---|---|
| **Enumeration**: learning whether an address has an account | Start answers the same shape for every case and always inserts one outbox row and one request row, so timing and side effects match. Status says `pending` then `expired` for a refused address, as for one nobody approves. The mail, which only the mailbox owner reads, may name the case |
| **Phishing the approval**: an attacker starts a request for a victim and talks the victim into typing the attacker's number | The page says, above the field: "Only approve if your own AI agent is showing you this number right now. Nobody from {instance} will ever ask you for it." It names the client, the time asked, and what the agent will be able to do. The attacker must also hold the session that started it, so the approval only helps the attacker if the victim types the attacker's number while the attacker's request is live. Residual risk, stated in Q2 |
| **Guessing the number** | Three wrong numbers refuse the request and spend the link. Only the mailbox owner has the link, so the guesser is the person themselves |
| **Mail scanners** opening the link | A GET changes nothing. Only the POST decides |
| **Replay** of the link, the request id, or a status poll | The link is one use: the POST spends it whatever the answer. The request id is bound to the session hash. Completion is one transaction that sets `consumed_at` conditioned on it being null, so two polls mint once |
| **A stolen session id** | It is a bearer secret like a token, sent only over TLS. It dies after 24 hours idle, and with its token |
| **Expiry** | The link lives 15 minutes. An approved request waits 15 minutes to be collected, then expires with nothing created |
| **Mail bombing** an address the caller chose | Limits per caller address, per mail address, per session, and an instance ceiling on new workspaces (§9). No captcha, by an earlier decision: an air-gapped instance cannot load one |
| **Flooding the instance audit chain** | Bounded by the same limits |
| **What the agent ever sees** | The request id, the number, the times, the state, and on completion the token once, the workspace name, the member's name and the scopes. Never the case before completion, never the link, never a password |
| **What a log ever sees** | No address in the clear, no link secret, no token, no session id. The audit rows carry `email_hmac`, the request id and member ids |
| **A link in an access log** | The link is in the query string, as the device page's `code` is. A reverse proxy may log it. Alone it approves nothing without the number, and it dies on use and in 15 minutes. The page sends `Referrer-Policy: no-referrer` |
| **The model and its transcript** | Only the number passes through it, which is useless to anybody else. The setup code (S8) and an invitation token (S6 without mail) do pass through it; see §11 and §12 |
| **A token for a token** | "A token-authenticated caller cannot administer tokens" stays true. The mint is the person's approval on the page, or the setup code, or the invitation, never a token |

## 6. The mail

Through the outbox, built with the kit in [email-templates](email-templates.md), in every shipped language. The language is `language` from the start call when it is a shipped one, otherwise the account's, otherwise the instance default.

| Part | Text (English) |
|---|---|
| Subject | "Approve your AI agent on {instance}". A mail with nothing to approve (registration closed, the address cannot be connected, no seat, the workspace limit) has "About a sign-in request on {instance}", and its preview line is its heading |
| First line | "{client} asked to {create an account and a workspace / join {workspace} / connect to your account} for {address}, at {time}." `{client}` is shown as "an agent that calls itself {client}" |
| What it can do | The scope sentences from `SCOPE_DESCRIPTIONS`. `destructive` in its own line |
| Button | "Review and approve", to `/agent-approval?k=<secret>` |
| The guard | "Your agent will show you a number. Enter it on the page. If no agent of yours is showing you a number right now, ignore this mail. Nobody from {instance} will ever ask you for it." |
| For a new account | "There is no password. To use {instance} in a browser later, choose Forgot password on the sign-in page." |
| Expiry | "The link works once, for 15 minutes." |

A step-up mail (T5) says "{client} asks to delete and close things for good for the next hour".

## 7. The agent endpoint without a token (S5)

### 7.1 Where it answers (D19)

| Address | Without a token |
|---|---|
| `/api/mcp` | Exactly as today: 401 with the challenge, for every request. A hosted client starts OAuth as it does now |
| `/api/mcp?signin=email` (with or without `toolsets=`) | §7.2. Plain `/api/mcp` adds one sentence to its 401 body: "An agent that can keep a session may sign a person in by email at /api/mcp?signin=email." |

`/agent-setup/prompt.md` (S9) leads with the `?signin=email` address. Q1 asks whether to serve it on the plain address instead once a hosted client has been watched.

### 7.2 The order of checks

| Step | Today | With `?signin=email` and no token |
|---|---|---|
| 1 | Origin | Unchanged |
| 2 | Token | No token: read the body first, then let through only the list below. Anything else: 401 with the same header as today |
| 3 | Version | Unchanged |
| 4 | Rate limit by grant or token | By caller address, `auth.agentSignIn.anonymousCallsPerMinute` |
| 5 | Session | A session id is issued at `initialize`. It is `<32 random bytes>.<HMAC>` keyed with `BETTER_AUTH_SECRET`, so one the server did not issue is refused with `invalid_session`. No row until sign-in |

What passes with no token:

| Request | Answer |
|---|---|
| `initialize` | The protocol answer, a session id, and the sign-in `instructions`: "Not signed in. Ask the person for their email address and call account.startSignIn. Never ask for a password or a code." |
| `notifications/initialized` and other notifications | 202, as the protocol requires |
| `ping` | `{}` |
| `tools/list` | The three sign-in tools, then the tools of the toolsets the address names (default `core` and `setup`) filtered to `read` and `write`, so a client that lists once still has them after sign-in |
| `resources/list`, `prompts/list` | Empty lists, so a client that asks right after `initialize` is not sent to OAuth before the agent can sign in (Q1) |
| `tools/call` of `account.startSignIn`, `account.signInStatus`, `account.cancelSignIn` | The tool's answer |
| Anything else, including a data tool | 401 with the challenge |

### 7.3 Once signed in

The session row now names the token. A later request that carries the session id and no `Authorization` header is resolved through the session to its token, from scratch, as a header token is: revoked, expired, unused too long, or the member suspended, and the request is refused. Idle for `auth.agentSignIn.sessionIdleHours`, the session closes. A request with both a header and a session id must name the same token.

The header comment of `route.ts` changes: the order protects the data, not the tool names, which `contract/mcp.json` already publishes.

**As built (S5, `apps/web/app/api/mcp/route.ts`, `packages/core/src/api/mcp/sign-in.ts`).**

| Point | As built |
|---|---|
| The client's name before sign-in | No row exists until sign-in, so `initialize` keeps `{ clientName, clientVersion, protocolVersion }` in the cache port under a SHA-256 of the session id, for `sessionIdleHours`. `account.startSignIn` names the request after it, and completion records it on the session row |
| The session id | `<32 random bytes, base64url>.<HMAC-SHA256, base64url>`, keyed from `BETTER_AUTH_SECRET`, for every new session: a grant's, an agent token's (D14) and a signed-out one. A grant session issued before this change keeps its UUID, which is found by its row as before |
| `resources/templates/list` | Also answered, empty, beside `resources/list` and `prompts/list` |
| `DELETE` with a signed-out session | 204, and the cached client details are dropped. Nothing else was recorded |
| What the caller's allowance counts | Every request with no token, before anything is answered: a refused tool and a `DELETE` count too |
| Expired cache rows | `cache.sweep`, hourly. Each `initialize` writes a row, and a read only skips an expired one |
| A session-only request | Resolved only at `?signin=email`. Plain `/api/mcp` with no header stays 401 for everything (D19) |
| A session bound to a grant, presented with no header | Refused with 401: a grant's access token must be presented itself |
| `setupCode`, `invitationToken` on `account.startSignIn` | `invitationToken` added by S6 (§11). `setupCode` waits for S8 |
| Step-up (T5) | Not here. A signed-in session is not offered the three tools; T5 adds `account.startSignIn` for step-up |

### 7.4 The three tools

Outside the registry, like `search` and `fetch`. Listed in `contract/mcp.json`; `pnpm gen:contract` and the drift gate.

| Tool | Input | Notes |
|---|---|---|
| `account.startSignIn` | `email`, `name?`, `workspaceName?`, `language?`, `scopes?` (default `read`, `write`), `setupCode?`, `invitationToken?` | Signed out: a sign-in. Signed in: `email` is ignored and the request is a step-up for this session (T5) |
| `account.signInStatus` | `requestId` | `pending`, `signed_in` (once, with the token), `stepped_up`, `refused`, `expired`, `cancelled`. `slow_down` below `pollSeconds` |
| `account.cancelSignIn` | `requestId` | Cancels a pending request this session started. The link then shows "cancelled" |

## 8. The approval page, S-52

`/agent-approval?k=<secret>`. Public, added to `PUBLIC_PREFIXES` in `apps/web/proxy.ts`. Headers: `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `frame-ancestors 'none'`.

| Part | Content |
|---|---|
| Heading | "Approve your AI agent" |
| Who asked | "An agent that calls itself {client} asked at {time}, for {address}." |
| What happens | "A new account and a workspace called {name} will be made" / "You will join {workspace} as {role}" / "Your agent will connect to {workspace}", with a workspace picker (`SelectInput`) when there are several |
| For a new account | Your name (`TextInput`, prefilled from the agent) and the workspace name, both editable |
| What it can do | The scope sentences, `destructive` in its own line with a warning chip |
| Terms | The terms line the sign-up form shows when the instance has one. Records nothing (N8) |
| The guard | The sentence from §6, above the field |
| The field | "The number your agent shows" (`NumberInput`, two digits) |
| Buttons | "Approve" and "This was not me" |

| State | Sentence and next step |
|---|---|
| Waiting | The form above |
| Approved | "Done. Go back to your agent; it will carry on by itself." |
| Refused | "Refused. Nothing was made and your agent cannot use this request." |
| Wrong number | "That is not the number. {n} tries left." After the third: refused |
| Expired | "This link has expired. Ask your agent to start again." |
| Already used or cancelled | "This link has already been used." |
| Second factor or SSO (D18) | "Your account uses {a second factor / single sign-on}, so this link cannot approve it. Connect through your agent's sign-in with a browser, or at {instance}/account/device." |

The GET reads and changes nothing. The POST decides, spends the link (except a wrong number before the third), and signs nobody in. A cancelled or expired request answers with its state, never an error code.

**As built (S4).** The page is `apps/web/app/(auth)/agent-approval`, in the signed-out group so it shares its loading state; the POST is the server action `decideApproval`.

| Point | As built |
|---|---|
| The GET | `viewAgentSignInRequest` in `packages/core/src/auth/agent-sign-in.ts`. Reads the row by its link digest and decides the case again, read-only, so a second factor added since the mail shows the D18 sentence. A `policy` or `suspended` refusal reads as expired, as the agent sees it |
| The limit on the POST | `auth.agentSignIn.anonymousCallsPerMinute` per caller address, the allowance an anonymous caller gets at the agent endpoint. The link is 32 random bytes and dies after three wrong numbers, so this guards the database rather than the secret |
| A malformed number | Anything but two digits from 10 to 99 is answered before the service and is not counted as a try |
| The headers | `proxy.ts` sets `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex` for the path. `frame-ancestors 'none'` is already on every page |
| A refusal at approval other than D18 | "This request cannot be approved, and nothing was made. Ask an administrator of your workspace." |

## 9. Settings (TECHNICAL-PLAN §4.14, Instance)

Security limits, not practice, so none is a METHOD.md threshold. Every one has a working default; nothing must be set first.

| Key | Default | Environment | Screen |
|---|---|---|---|
| `auth.agentSignIn` | `on` | `OPENOKR_AGENT_SIGN_IN` (`on` or `off`) | A card on Admin > General beside Registration; on a cloud the operator's Instance screen (S-47). Audit `instance.agent_sign_in_set` |
| `auth.agentSignIn.linkMinutes` | 15 | none | none (Q5) |
| `auth.agentSignIn.collectMinutes` | 15 | none | none |
| `auth.agentSignIn.perCallerPerHour` | 5 starts | none | none |
| `auth.agentSignIn.openPerAddress` | 3 | none | none |
| `auth.agentSignIn.openPerSession` | 3 | none | none |
| `auth.agentSignIn.newWorkspacesPerHour` | 20 for the instance | none | none |
| `auth.agentSignIn.anonymousCallsPerMinute` | 30 per caller address | none | none |
| `auth.agentSignIn.sessionIdleHours` | 24 | none | none |
| `auth.agentSignIn.tokenDays` | 365 | none | none |
| `auth.agentSignIn.tokenUnusedDays` | 90 | none | none |
| `auth.agentSignIn.stepUpMinutes` | 60 | none | none |

Fixed in code, with the reason beside them: the number is two digits from 10 to 99, three wrong tries, poll every 5 seconds. On a cloud, `cloud.limits.freeWorkspacesPerPerson` applies as on the web.

A limit refusal answers the agent "Too many sign-in requests. Try again in {minutes} minutes.", the same for every address.

**As built (S3a, `packages/core/src/auth/agent-sign-in.ts`).** S3 was split by the owner on 21 December 2026: S3a is start, status, cancel and decide with the settings, the limits, the mail and the instance audit rows; S3b is completion. Where S3a reads the design one way rather than another:

| Point | As built |
|---|---|
| "Open" requests per address and per session | Counted as requests started within one link's lifetime (`linkMinutes`), through the cache port's fixed window. A cache counter cannot see a row close, and counting a cancelled request until its link would have died is the stricter reading |
| "Cannot send mail" (§15) | `resolveCanSendMail`, the transport rule, not `resolveRequireEmailVerification`. The second also answers false when an administrator turned confirmation off on an instance that delivers mail, which would close this path for no reason |
| An unclaimed instance without a setup code | Answers as a closed one (a `closed` mail, `pending` then `expired`). An address alone never claims an instance; the setup code on this path is S8 |
| A request id from another session | Answers `expired`, as an unknown one does |
| An approved request | `status` answers `approved`; S3b completes it into `signed_in` on that poll. Approval moves `expires_at` to `collectMinutes` from the approval |

**As built (S3b, the same file).** `pollAgentSignIn` is the status the agent tool calls: it answers as `agentSignInStatus` does and, on the first poll after approval, runs `completeAgentSignIn`.

| Point | As built |
|---|---|
| Order at completion | Decided again (§4), then the new-workspace ceiling, then the claim (`consumed_at` set where null), then the account, the workspace, and the token, session row and workspace audit row in one transaction. Better Auth creates the account in its own transaction, so the claim cannot share one with it; claiming first is what makes two racing polls mint once |
| The account | `internalAdapter.createUser` under the provisioning authority `agent_sign_in`, verified, with a credential account holding a random password nobody is given. The after hook makes the workspace with `provisionWorkspaceForUser`, named from `workspaceName`. It is not held for a trusted domain, because an agent has no `/join` page to offer one on |
| `newWorkspacesPerHour` | An instance-wide counter in the cache port, counted only for a completion that makes a workspace. Refused: `refusal` `workspace_limit` (a seventh value, added to migration 0178), the agent sees `refused`, and the person gets a `workspace_limit` mail with no link |
| An account that appeared after a "create" approval | Refused with `policy`; approving that account is its own request |
| The workspace audit row | `agent_sign_in.completed` written straight into `audit_events` in the minting transaction, actor the new member, `channel: mcp` in the payload (the table has no channel column) |
| A failure after the claim | The request is spent; whatever Better Auth made stays and is found again by the next request for the address |

## 10. The audit record

| Event | Chain | Payload |
|---|---|---|
| `agent_sign_in.started` | Instance | request id, `email_hmac`, client name, origin, purpose |
| `agent_sign_in.approved` | Instance | request id, user id when the account exists |
| `agent_sign_in.refused` | Instance | request id, `refusal` |
| `agent_sign_in.cancelled` | Instance | request id |
| `agent_sign_in.completed` | Workspace, channel `mcp` | request id, member id, token id, `new_account`, `new_workspace`, `joined_invitation` |
| `agent_sign_in.stepped_up` | Workspace, channel `mcp` | request id, member id, session id, scopes, until |

Expiry writes nothing; the purge removes the row. No mail address in the clear anywhere, in a row or a log line.

## 11. Invitations (S6)

| Today | After |
|---|---|
| `invitations.createPersonalLink` is a tool. The invited person can use the link only in a browser, where a cookie carries the token into sign-up | Start finds an open personal invitation by address and the request becomes a join (§4 row 2). Or the agent passes `invitationToken`, read out by the inviter's agent, and with a personal invitation for that address no mail is needed (N6) |

- The join runs through the after hook's existing invitation acceptance, given the invitation by the provisioning authority instead of a cookie. The plan said "in the same transaction as the account"; Better Auth commits the account in its own transaction, and the web path has the same shape, so this path copies the web path.
- A full workspace refuses the join: the invited person's agent sees `refused`, and both the invited person and the inviter get a mail, as on the web.
- The invitation mail gains one paragraph: "You can also join from your AI agent. Give it this address: {instance}/api/mcp?signin=email".
- A shared workspace link (`mode = 'workspace'`) is not accepted as `invitationToken`: it names no address and can be forwarded.

**As built (S6, decisions by the owner on 21 December 2026).**

| Point | As built |
|---|---|
| Finding the invitation by address | Migration 0181 adds one pre-tenant key, `app.invite_email`, set only by `withInviteEmail`. Its `for select` policy on `invite_links` admits live personal rows for exactly that lower-cased address that are not revoked, not used and not expired, and only while no workspace is scoped. A partial index on `lower(email)` serves it |
| Why not an HMAC | `invite_links.email` already stores the address in the clear, so a keyed digest beside it protects nothing. It would need `BETTER_AUTH_SECRET` in all three writers of the table (none of which has it) and would go stale whenever that secret rotated |
| Which cases join | No account, or an account with no active membership, and an open personal invitation: `join`, under any policy, newest invitation first. An address with a workspace still connects, unless it presented an invitation token for another workspace. D18 holds: an enforced SSO domain or an inviting workspace that requires a second factor refuses |
| An approval is for one invitation | The request row carries the invitation the mail named, and approval writes the one the page showed. Completion refuses (`policy`) when that invitation was revoked, used or replaced since, whatever else is open for the address. `classifyAgentSignIn`'s fallback to the newest invitation serves the page only: after approval it would let somebody start with their own invitation, revoke it, and finish in another workspace that had invited the same address |
| What the token proves | That somebody was invited. `invitations.createPersonalLink` shows it to whoever issues it, so it never proves who reads the mailbox. It approves a request only for an address with no account, at the start and again at completion. An account that exists approves from its mail |
| Confirming the address | Not on this path. An unconfirmed account accepting here stays unconfirmed, because nobody signed in to it: confirming would switch on a password chosen by whoever made the account |
| The acceptance | `invitations.acceptLink`'s body is the shared `acceptInviteLinkInTx`. `acceptInvitationByLinkId` runs it by link id through `runOperation` under the same action name, so the activity, audit and outbox rows are the same. It is not a registry action and nothing a caller sends reaches it. No contract change |
| The after hook | The `agent_sign_in` provisioning authority carries `join: { workspaceId, linkId }`. The hook accepts through `acceptInvitationByLinkId` and makes no workspace of the person's own, even on failure. Completion accepts again itself when no membership exists afterwards, which covers an account that existed before |
| The seat limit | Checked at completion before the account is made, with the funnel's own count (`seatsHeldInTx`, the person's own invitation left out). A guest invitation is never refused for seats. Full: `refusal = workspace_full` (0181 widens the 0178 check), the agent sees `refused`, and two mails go out: `workspace_full` to the invited person, `workspace_full_inviter` to the member who issued the invitation |
| `invitationToken` | On `account.startSignIn`. A personal token for this address, on an open invitation and with no account for the address, writes the request already approved, with `invite_link_id` set, no outbox row and no page, and is collected on the first poll. Works without a mail transport (N6). A shared link, a token for another address or an unusable one is ignored, and the request goes on as if no token was sent |
| The page | S-52 shows "You will join {workspace}, which invited you." and only the name field |
| The invitation mail | One paragraph with `{instance}/api/mcp?signin=email`, only while `auth.agentSignIn` is on |

## 12. A fresh instance (S8)

**Part 1, the claim.** `account.startSignIn` with `setupCode` on an unclaimed instance: the code is checked by `checkSetupCode`, the request is created already approved, no mail, and the first status poll creates the first account through the same unclaimed branch of the hook, with the code carried by the provisioning authority instead of the header. On a claimed instance the code is ignored and the answer says "This instance is already set up." (an unclaimed instance's state is already public at `/setup`). A wrong code is refused with `SETUP_CODE_WRONG` and counts against the caller's limit. The code passes through the model; the deployer chose to give it, and it dies at the claim.

**Part 2, instance settings become registry actions** with a required level, so the screens, REST, the command line and the agent call one thing:

| Action | Today's server action | Who may call it, as enforced today |
|---|---|---|
| `instance.finishSetup` | `apps/web/app/setup/account/actions.ts` | A signed-in account on an instance not yet configured, with an account |
| `instance.setRegistrationPolicy` | `admin/general/registration-card.tsx` | `full` in the caller's workspace, not on a cloud |
| `instance.setEmailVerification` | `admin/general/email-confirmation-actions.ts` | `full`, not on a cloud |
| `instance.rename` | `admin/general/instance-name-card.tsx` | `full`, not on a cloud |
| `instance.setLanguage` | `apps/web/lib/instance-language-action.ts` | `full`, not on a cloud. The operator's variant stays a server action |
| `instance.setAgentSignIn` | new (§9) | The same as the registration policy |

On a cloud every one of these stays the operator's and off the agent surface. The four server actions agree with each other, so there is no disagreement to report. They share one gap, Q4: on a self-hosted instance whose policy admits new workspaces, every person who signs up owns a workspace at `full`, and so can change instance-wide settings. The agent path makes a new workspace cheaper, so the gap matters more.

**As built (S1-Q4, the owner's answer "a" to Q4).** One rule in `packages/core/src/workspaces/instance-administrator.ts`, `resolveInstanceAdministrator(pool, userId)`. Every instance setting action asks it, and S8's registry actions will too.

| Point | As built |
|---|---|
| Who passes | A live, active, human member of the instance's first workspace whose level there, resolved the way every write resolves it, is `full`. The caller's current workspace does not matter; the audit rows name the first workspace |
| The first workspace | The oldest `workspaces` row by `created_at`, then `id`, deleted or not. The instance keeps no explicit record of the workspace that claimed it (setup stores only `setup.completedAt`), and the oldest row is the one the claiming account's sign-up made. Read through `withSystemScan`, which can list workspaces and read nothing else |
| A deleted first workspace | Admits nobody. Skipping to the next oldest would hand instance administration to whoever made it, which on an open instance is a stranger. The settings stay reachable through their environment variables where they have one |
| On a cloud | Nobody passes. The operator's own actions and `requireOperator` are unchanged |
| The refusal | `null` for every reason alike; the web guard `requireInstanceAdministrator` (`apps/web/lib/instance-administrator.ts`) answers not-found, as `requireAccessLevel` and `requireOperator` do |
| Actions guarded | The instance name, the default language, the registration policy, email confirmation, and the update check, which the table above did not list but is just as instance-wide |
| Admin > General | The instance group and its cards are drawn only for somebody the rule passes. Another workspace's owner sees the workspace half only |

**As built (S8, decisions by the owner on 21 December 2026: the instance-write exception, cloud filtering, and the administrator for finishing setup).**

| Point | As built |
|---|---|
| The claim, start | `setupCode` on `account.startSignIn`. On an unclaimed instance the caller's limits are counted first, then `checkSetupCode` with `OPENOKR_SETUP_CODE` or the stored hash. Wrong or absent answers `SETUP_CODE_WRONG: That setup code is not right. Check it and try again.`, writes nothing, and has spent one of the caller's `perCallerPerHour` starts. Right writes the request already approved, with no mail, no outbox row and no page, works without a mail transport (N6), and audits `agent_sign_in.started` with `setupCode: true` and `agent_sign_in.approved` with `by: "setup_code"` |
| The code at rest | Sealed with the request's other details (envelope-encrypted), never in the clear, and gone with the row |
| A claimed instance | `This instance is already set up. Start again without the setup code.`, refused with nothing written. "Ignored" in the paragraph above read as refused: an answer that started a mail request instead would not say it is already set up on an instance without mail |
| The claim, first poll | Not classified by address. Refused when an account appeared since the start. The account is made by `createAgentAccount` with the code in the `agent_sign_in` provisioning authority; the hook's unclaimed branch checks it there instead of the header. The after hook makes the workspace, named as asked, so the first account is the instance administrator |
| A claim that lost | The hook refuses an authority carrying a setup code on a claimed instance (`ALREADY_SET_UP`), so the authority exception cannot admit a second account past the policy. The poll answers `refused` |
| The actions | `actions/instance.ts`: `instance.finishSetup`, `instance.setRegistrationPolicy`, `instance.setEmailVerification`, `instance.rename`, `instance.setLanguage`, `instance.setAgentSignIn`. Declared `full`. Enforced: `resolveInstanceAdministrator` for the human caller, and the call's workspace must be the first workspace, else not-found (`No such setting.`) |
| The pipeline exception | The actions call the existing setters (`writeSettings` and the instance audit chain), not `runOperation`, because an instance setting is not workspace data. They carry `instanceWrite: true` and `runsThroughPipeline: false`; `registry.test.ts` admits exactly the six names in `INSTANCE_WRITE_ACTIONS` and no other write outside the pipeline |
| `instance.finishSetup` | The wizard's last step: refused with `conflict` once configured; stores the name only when it differs from the resolved one. The wizard's server action now needs the instance administrator too, which the claiming sign-up already is, because its hook makes the first workspace before the wizard calls it. The deployment scripts never call it and claim exactly as before |
| `instance.setAgentSignIn` | Called by the Agent sign-in card on Admin > General beside Registration (`agent-sign-in-card.tsx`), shown only to the instance administrator, written to the instance chain as `instance.agent_sign_in_set`. A value saved there beats `OPENOKR_AGENT_SIGN_IN`, as the registration policy's beats its variable, so the card stays editable and names the source in force (`readAgentSignInSwitch`). The operator's Instance screen (S-47) has no switch for it yet; on a cloud it follows the variable |
| The screens | Registration, email confirmation, the name, the language and the wizard's finish call the registry actions through `instanceActionContext` (`apps/web/lib/instance-administrator.ts`). The update check keeps its own server action behind the same guard |
| On a cloud | The six tools are in the `setup` toolset, dropped from `tools/list` by `offeredOnThisInstance`, and a call answers `There is no tool called ...` as an unknown tool does. REST and the command line meet the handler's not-found |

## 13. Consent screen email sign-in (S7), and W1's gap

| Today | After |
|---|---|
| `/oauth/authorize` with nobody signed in sends the person to sign in (and since W1, back again) | It offers "Continue with your email" first, and "Sign in with a password instead" below it |

- "Continue with your email" asks only for the address and starts a request with origin `consent_screen`. `holder_hash` is the hash of an HttpOnly, SameSite=Lax cookie set on this browser for this request. `oauth_params` holds the authorize parameters.
- A waiting page shows the number and polls a status route with the cookie.
- The approval page for this origin also shows the client, the scopes and the workspace picker, so approving is the consent. The waiting page then issues the authorisation code through the same function the consent screen uses and redirects to the client's `redirect_uri`. No browser session is created (D17), no agent token is minted.
- The parameters on completion must equal `oauth_params`. A changed redirect or challenge refuses.
- On an instance that cannot send mail, the email option is not drawn.
- An enforced SSO domain is sent to its provider, as the sign-in page does.

**W1's gap.** W1 made sign-in, the link to sign-up and an immediate sign-up return to `next`. A sign-up that waits for a confirmation mail does not carry `next` through the mail (`account-self-service.md`, "Where sign-in returns"). Closed here: the sign-up form passes `callbackURL: /email-confirmed?next=<path>` when `safeNextPath` accepts `next`, and the confirmed page's button goes to `next` instead of home. The OAuth parameters live in the authorize URL, so the tab opened from the mail resumes the consent where the first tab left it.

**As built (S7, 21 December 2026).**

| Piece | Where | Note |
|---|---|---|
| Start and completion | `packages/core/src/auth/agent-consent-sign-in.ts` | `startConsentSignIn` checks the authorize request first (`checkAuthoriseRequestForVisitor`, no tenant: clients belong to the instance), then calls `startAgentSignIn` with `origin: consent_screen` and `oauthParams`. `pollConsentSignIn` completes once, as the agent path does, and issues the code with `approveAuthorisation` in the transaction that writes the audit row |
| The agent path | `completeAgentSignIn` | Refuses a `consent_screen` row, so a request started on the consent screen never mints an agent token |
| Holder cookie | `openokr-consent-holder`, HttpOnly, SameSite=Lax, path `/oauth/authorize`, one hour | Cleared when the code is issued |
| Pages | `/oauth/authorize` (signed-out branch), `/oauth/authorize/email` (waiting), `/oauth/authorize/email/status` (POST poll) | Exact paths opened in the proxy; `/oauth/authorize/decide` stays behind the gate. The `/oauth` layout draws no shell for a visitor |
| When the email option is drawn | Mail can be delivered **and** `auth.agentSignIn` is on | Otherwise the visitor is sent to sign in, as before. The switch is read too, because start refuses when it is off |
| A broken request from a visitor | Sent to sign in, never to the client's `redirect_uri` with an error. Anybody may register a client, so the redirect would let a broken link forward a stranger to any site (RFC 9700 §4.11). After sign-in the member's screen redirects with the error as before |
| Changed parameters | The poll answers `refused` and writes nothing | The tab holding the real parameters can still finish the request |
| Enforced SSO | Domain rule only (`verifiedEnforcedProviderForSignUp`), at start | The form starts that provider's sign-in with a return to the consent screen. Account-level SSO and a second factor still reach S-52's D18 sentence through the mail |
| Audit | `agent_sign_in.completed`, workspace chain, channel `oauth`, target the OAuth grant | §10 lists channel `mcp` for the agent path; this path issues a grant, not a token |
| An open invitation for the address (S6) | `pollConsentSignIn`, through the agent path's own `joinWithoutSeat`, `joinInvitingWorkspace` and `refuseAtCompletion` | Decided as on the agent path: no account, or an account with no active membership, joins the inviting workspace and gets none of its own. The page shows "You will join {workspace}" with no picker, and the code's grant names the inviting workspace. A full workspace answers `refused`, issues no code, and sends `workspace_full` and `workspace_full_inviter`. The audit row carries `joinedInvitation: true`. An account with a workspace still connects |
| W1's gap | `sign-up-form.tsx`, `email-confirmed/page.tsx` | The confirmed page's button goes to `next` when `safeNextPath` accepts it, otherwise to sign-in |

## 14. Scope step-up (T5)

| Connection | Calls a tool above its scopes | How it asks | What approval grants |
|---|---|---|---|
| A session bound to an agent token (signed in through a request, or a header token since D14) | A tool error: "goals.delete needs the destructive scope. Call account.startSignIn with scopes read, write, destructive, and ask the person to approve." | `account.startSignIn { scopes }` while signed in. The mail goes to the account's own address | `step_up_scopes` on that session until `step_up_until`. The token is unchanged |
| An OAuth grant | 403, `WWW-Authenticate: Bearer error="insufficient_scope", scope="read write destructive", resource_metadata="…"` | The client runs authorize again; the consent screen shows the destructive sentence | A grant with the wider scope, as consent does today |
| An agent token used without a session (`okr mcp` before this change) | Unchanged: the tool result names the scope | A token with `destructive`, minted on the tokens screen | |

- **Listing.** A session that can step up also lists the destructive tools of its toolsets, each description beginning "Needs your approval first.", so the agent knows they exist. An OAuth grant's list is unchanged.
- **The ceiling.** `token-scope-ceiling.md` holds: every call, nested ones included, is checked against the scopes the session holds at that moment. Step-up changes what the session holds for a bounded time after a person approved it; it never changes a token, a grant, or what `can()` allows. Nothing in `irreversible-scope.md` changes.
- **Visible.** Admin > Connections shows "May delete until 14:20" on a stepped-up session, and ending the connection ends it.

**As built (T5).** No migration: 0178 already added `step_up_scopes` and `step_up_until`.

| Point | As built |
|---|---|
| Who can step up | A session bound to an agent token: one signed in through a request, or a header token with its session id (D14). The route widens both through `withSessionScopes` (`packages/core/src/api/mcp/principal.ts`). Not offered while `auth.agentSignIn` is `off`, or when the token already holds all three scopes |
| The scopes held | The token's scopes plus `step_up_scopes` while `step_up_until` is in the future, computed per request. The dispatch passes them to `callAction`, so the scope ceiling checks nested calls against the same set |
| Listing | `account.startSignIn`, `account.signInStatus` and `account.cancelSignIn`, then every tool of the chosen toolsets; a tool above the held scopes has "Needs your approval first." in front of its description (`offeredWithStepUp`). This covers every scope a session lacks, not only `destructive` |
| `account.startSignIn` signed in | `startAgentStepUp` in `packages/core/src/auth/agent-sign-in.ts`. `scopes` is required and names every scope the session should hold; `email` and the rest are ignored. Asking only for scopes already held is refused. `email` became optional in the tool's schema, so a signed-in agent need not know the address; a sign-in without one is refused at the boundary |
| The mail | A new case, `step_up`, to the account's own address, naming the workspace and how many minutes. A suspended or moved account gets the `cannot` mail with no link; a second factor or single sign-on gets the link, and the page shows D18 |
| The request row | `purpose` `step_up`, `workspace_id` and `target_session_id` set at start. Approval sets `approved_at` and moves `expires_at` to `step_up_until`, so `account.signInStatus` answers `stepped_up` with `scopes` and `until`, then `expired` |
| Approval | In the page's own transaction, as completion writes its rows (S3b): decided again, the session's member must still be active and the same account, then `mcp_sessions` is widened and `agent_sign_in.stepped_up` written to the workspace chain with `channel: mcp`. Not through the Operation pipeline, for the reason S3b gives |
| The page | "Your agent is already connected to {workspace} and asks for more. Only this connection gets it, for {minutes} minutes." No fields and no picker |
| OAuth grant | The route checks a `tools/call` before the protocol runs (`scopeShortfall`) and answers 403 with `error="insufficient_scope"`, `scope` (held plus needed) and `resource_metadata`. The refusal is recorded as the dispatch records its own. A destructive action nested inside a write tool, such as the one `proposals.apply` applies, only shows once the call runs: the scope ceiling refuses it before anything commits, the dispatch records the refusal and returns the scope it needed (`scopeShortfall` on its result), and the route answers a single `tools/call` from a grant with the same 403 in place of the tool result. The body names the tool, the nested action and the scope, never the proposal's content. An agent token keeps its tool result, with the step-up sentence when its session can step up |
| Admin > Connections | `connections.list` returns `stepUpUntil` for an agent token with an open session whose step-up includes `destructive` and has not ended. Ending the token ends every session's step-up, because each session resolves through the token |

## 15. Self-hosted without mail (N6)

| Request | Answer |
|---|---|
| `setupCode` on an unclaimed instance | Works (§12) |
| `invitationToken`, personal, for this address | Works when the address has no account (§11). One that has an account connects through the browser |
| Anything else | "This instance cannot send mail, so it cannot confirm an address from an agent. Connect through your browser: {instance}/api/mcp (OAuth) or `okr login`." The same for every address |

"Cannot send mail" is `resolveCanSendMail` answering false: the mail transport delivers or it does not (as built in S3a; see §9).

## 16. Specification changed in this change

| Document | Change |
|---|---|
| AI-NATIVE-PLAN §8.1 | Identity row: a person may also sign up or sign in through their agent; the admin-scope sentence corrected |
| `hosting-profiles.md` §7 | `agentSurface` stays false for `workspace.provision`; a first workspace may come from agent sign-up |
| `agent-surface.md` §3.3 | The device flow is the command line's; an agent without a browser has the sign-in request |
| `registration-policy.md` | A section: the policy governs the agent path too |
| `email-verification.md` | A section: an approved request proves the address |
| `mcp-toolsets.md` | The "Registration" row names the three sign-in tools |
| TECHNICAL-PLAN §4.1, §4.12, §4.14, §7.2 | **Written with S2 and S3, not with this design.** Two gates read these sections against the code (`mapping-coverage.test.ts` for §7.2, `settings-map.test.ts` for §4.14), so a row for a table or a setting that does not exist yet fails the build. S2 adds the record, the two column changes and the §7.2 "no legacy source" row with its migration. S3 adds the settings to §4.14 with the registry entries |
| UIUX-PLAN §6 | S-52, and S-40's email option |

DATABASE.md, the portability policy entry and the migration are S2's.

## 17. Acceptance criteria

### S2, the record

- Given the migration, when `pnpm db:lint` runs, then `agent_sign_in_requests` has row-level security forced and the policy of §3.2.
- Given a connection that sets `app.agent_request_hash` to one row's `link_hash`, when it selects from the table, then it sees that row only.
- Given a connection with no setting, when it inserts a row whose `link_hash` it did not set, then the insert is refused.
- Given an `mcp_sessions` row with both `grant_id` and `api_token_id` set, or neither, then the check refuses it.
- Given an existing token, when the migration has run, then its `unused_expiry_days` is null and it resolves as before.
- Given `portability-policy.test.ts`, then the new table has an `exclude` entry.

### S3, the service

- Given a new address, an existing account, an invited address and a refused address, when each starts a request, then the four answers have the same keys and types, and each wrote one request row and one outbox row.
- Given an approved request, when `signInStatus` is called from another session, then it answers as for an unknown request and nothing is created.
- Given an approved request, when two status calls race, then one token is minted.
- Given an approved request never collected, when `collectMinutes` pass, then the state is `expired`, and no account, workspace or token exists.
- Given five starts from one caller address in an hour, when a sixth arrives, then it is refused with the limit sentence and nothing is sent.
- Given three open requests for one address, when a fourth starts, then it is refused the same way.
- Given `newWorkspacesPerHour` reached, when a new-account request completes, then it is refused and the person is told by mail.
- Given a new account completed, then the account has `emailVerified` true, a password nobody was given, a workspace from the same after hook as the web, and an `mcp` token with `read` and `write`, expiring in 365 days, with `unused_expiry_days` 90.
- Given a token from a request unused for 91 days, when it is presented, then it is refused as expired.
- Given policy `invite_only` and a new address with no invitation, when the request is started, then the mail says registration is closed and contains no link, and the agent sees `pending` and then `expired`.
- Given the policy changed to `invite_only` between approval and completion, when the agent polls, then it sees `refused` and no account is made.
- Given `auth.agentSignIn` off, when any address starts, then the answer is the same sentence for all and no mail is sent.
- Given any of these, then no log line and no audit payload holds the address in the clear.

### S4, the page

- Given a valid link, when a scanner sends a GET, then the request is unchanged.
- Given the right number, when the person approves, then the request is approved, the link is spent, and no browser session cookie is set.
- Given a wrong number three times, then the request is refused and the link is spent.
- Given "This was not me", then the request is refused and the agent sees `refused`.
- Given an account with a second factor, when the link is opened, then the page explains D18 and offers no Approve button.
- Given a person in two workspaces, when they pick the second and approve, then the token belongs to the second.
- Given the instance has terms, then the terms line shows and nothing records acceptance.
- Given the accessibility scan, then S-52 has no serious or critical finding.

### S5, the endpoint

- Given `/api/mcp` with no token, when any request arrives, then it answers 401 with today's header.
- Given `/api/mcp?signin=email` with no token, when `initialize`, `ping`, `tools/list` or one of the three tools arrives, then it is answered, and `initialize` returns a session id.
- Given the same address with no token, when `goals.create` is called, then it answers 401 with the challenge.
- Given a session id the server did not issue, then the request is refused with `invalid_session`.
- Given a session signed in through a request, when it calls `goals.create` with no `Authorization` header, then the objective is created as that member, and when the token is revoked the next call answers 401.
- Given a session idle for 25 hours, then it is closed and the next call answers 401.
- Given an agent token in a header, when `initialize` succeeds, then an `mcp_sessions` row names the token and the client's name and version.
- Given the AI provider off, then every criterion above holds.
- End to end: a client holding only the address signs up, the test approves from the outbox mail, and the same session creates an objective.

### S6, invitations

- Given an open personal invitation for an address, when its agent signs in and the person approves, then the account joins the inviting workspace with the invitation's role and space, and no other workspace is made.
- Given the invitation revoked before approval, then the request is handled as any uninvited address under the policy.
- Given the invitation revoked after approval, then the request is refused, under every policy and even when another workspace has invited the same address.
- Given an address that has an account, when a request presents its invitation token, then nothing is made until the mailbox approves.
- Given an instance without mail and a personal invitation token for the address, when the agent starts with it, then the account joins with no mail and no page.
- Given a shared workspace link as `invitationToken`, then it is ignored.
- Given a full workspace, then the agent sees `refused`, and the invited person and the inviter each get a mail.

### S7, the consent screen

- Given a signed-out visitor at `/oauth/authorize` with a registered client, when they continue with their email, type the number on S-52 and approve, then the waiting tab ends at the client's redirect with a code, no password was typed, and no browser session exists.
- Given the waiting tab's authorize parameters changed, then no code is issued.
- Given an instance without mail, then the email option is not shown and password sign-in works as today.
- Given an open personal invitation for the address and no account, or an account with no active membership, when the visitor continues with their email and approves, then they join the inviting workspace, own no workspace of their own, the invitation is used, and the code's grant names the inviting workspace.
- Given the same and the inviting workspace is full, then the waiting tab is refused, no code is issued, and the invited person and the inviter are both mailed.
- Given a sign-up from the consent screen that waits for a confirmation mail, when the mail's link is opened, then the confirmed page's button returns to the consent screen.

### S8, the first administrator

- Given an unclaimed instance, when an agent starts with the right setup code, then the first status poll creates the first account, verified, with no mail.
- Given a wrong setup code, then the answer is `SETUP_CODE_WRONG` and nothing is made.
- Given a claimed instance, when a setup code is sent, then the answer says it is already set up.
- Given the first account's session, when it calls `instance.setRegistrationPolicy` and `instance.finishSetup`, then both are applied and audited as the wizard's are.
- Given the deployment scripts, then they claim exactly as before.

### S9, finding out

- Given `/agent-setup/prompt.md`, then it leads with `?signin=email` and never tells the agent to ask for a password.
- Given `auth.agentSignIn` off, then the sign-up page does not show "Sign up from your AI agent".

### T5, step-up

- Given a request-signed session with `read` and `write`, when it calls `goals.delete`, then the tool result names `destructive` and `account.startSignIn`.
- Given that session asks with `destructive` and the person approves, when it calls `goals.delete` within 60 minutes, then the goal is deleted; after 60 minutes the call is refused again.
- Given the step-up, then the token's own scopes are unchanged and another session with the same token cannot delete.
- Given an OAuth grant without `destructive`, when it calls `goals.delete`, then the answer is HTTP 403 with `error="insufficient_scope"` and `scope` naming `destructive`.
- Given a stepped-up session applying a proposal whose action is destructive, then it is applied; without the step-up it is refused as `token-scope-ceiling.md` says.

## 18. Tests

| Row | File |
|---|---|
| S2 | `packages/db/test/agent-sign-in-requests.test.ts`, the policy and the checks |
| S3 | `packages/core/test/agent-sign-in.test.ts`, from §17. Setup through the test-support factory |
| S4 | `e2e/s52-agent-approval.spec.ts`, reading the mail from the outbox |
| S5 | `apps/web/test/mcp-sign-in.test.ts`; the end-to-end happy path in `e2e/s41-mcp-transport.spec.ts` |
| S6, S8 | Cases in the S3 file; S8's wizard-project spec claims through `/api/mcp` |
| S7 | `e2e/s41-mcp-transport.spec.ts`, signed out at `/oauth/authorize` |
| T5 | `packages/core/test/agent-step-up.test.ts`, and a route test for the 403 |

## 19. Open questions for the owner

| # | Question | Options | Recommended |
|---|---|---|---|
| Q1 | Plan row S5 lets plain `/api/mcp` answer `initialize` without a token. A hosted client that today starts OAuth on that 401 might then never start it, and its users would get a mail in every conversation instead of a lasting grant. Nobody has watched a hosted client against a 200 `initialize` | a) Opt-in address `?signin=email` now, revisit after a live test with two hosted clients. b) Plain address, as the plan says | **a)**. It costs one query parameter and cannot break a client that works today |
| Q2 | The residual phishing risk: somebody who can make a person type a number they were told can approve a request for that person's address | a) Accept, with the page's guard sentence. b) Also show the caller's network address on the page | **a)**. An address means little to most people and is personal data on the page |
| Q3 | D18 refuses accounts with a second factor and workspaces that require one. Should the page instead ask for the second factor? | a) Refuse in this release. b) Verify a one-time code on the page | **a)**. b) is a second security mechanism with its own design |
| Q4 | **Finding.** On a self-hosted instance with policy `open` or `company_domains`, every new account owns a workspace at `full`, and `full` is what the instance setting actions check. So any of them can change the registration policy, email confirmation, the instance name and language. Who should? | a) The members of the instance's first workspace at `full`. b) A named instance administrator role. c) Leave as it is | **a)** for this release, as its own change before S8. An access change, so it needs your decision |
| Q5 | The limits in §9 have no screen and no environment variable. Change them only in a later release? | a) Stored settings with defaults, no screen yet. b) One environment variable each | **a)**. Ten variables nobody asked for is noise. A card can follow when someone needs one |
| Q6 | An existing account with no active membership (left every workspace): a new workspace under the policy, or refused? | a) Under the policy, as a new address. b) Refused | **a)** |
| Q7 | `newWorkspacesPerHour` default of 20 for the whole instance | A number | **20** on self-hosted. A cloud operator may want more; it is a stored setting |
| Q8 | N8 b): record the time terms were accepted, on both paths. A migration | a) Not in this release. b) Add it to S2's migration | **a)**, as N8 answered. Ask whoever advises on the terms |
