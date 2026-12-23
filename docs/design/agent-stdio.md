# The standard input and output transport for local agents

Status: approved 10 November 2026 and built in 0.7.0 (plan A1). It is a way in for an agent, so it was designed first (security).

Authority: AI-NATIVE-PLAN §8.1 ("standard input and output for local or air-gapped desktop agents"); `agent-surface.md` §5.1, whose correction at completeness review M-12 says the transport "is still owed, for a desktop agent that speaks only that".

## 0. What exists

| Piece | Where | Today |
|---|---|---|
| The agent endpoint | `apps/web/app/api/mcp/route.ts`, `packages/core/src/api/mcp/dispatch.ts` | Streamable HTTP. Accepts an OAuth access token or an agent API token (audience `mcp`), checked on every request: revocation, expiry, membership, suspension. Rate limited, scope-checked, every call recorded (A2) |
| Agent tokens | `/account/api-tokens`, audience `mcp` | Minted by the member, listed and ended by an administrator (A4) |
| The command line | `packages/cli`, `okr` | Reads `contract/cli.json`, calls REST with a stored profile's token. No runtime dependency |

So every check an agent meets already lives behind the HTTP endpoint. What is missing is only a process a desktop agent can start and talk to over its own standard input and output.

## 1. Decisions

| # | Decision | Why |
|---|---|---|
| T1 | **A bridge, not a second server.** `okr mcp` reads JSON-RPC messages from standard input, sends each to the instance's `/api/mcp` with the profile's agent token, and writes the answer to standard output | Every authorisation, scope, rate limit, record and refusal stays on the server, in one place. A second implementation of the protocol beside the first would be a second door with its own mistakes |
| T2 | **Only an agent token.** `okr mcp` uses a token minted for the `mcp` audience, stored in the profile as `mcpToken` by `okr login --mcp-token <token>`. It never uses the profile's REST token, and the server refuses a REST token at `/api/mcp` anyway | Two audiences stay separate (TECHNICAL-PLAN §14). An administrator who ends the token on Agent connections ends the bridge too, with nothing else to find |
| T3 | **Nothing new is stored on the desktop beyond the token**, in the profile file the command line already keeps, readable only by its owner. The bridge logs nothing of the messages it carries | The token is the only secret. Message bodies can hold workspace content, so they never reach a log |
| T4 | **One message at a time, in order**, as JSON-RPC over standard input and output requires. A message the server answers with an error is passed through unchanged. A network failure answers the JSON-RPC request with an error saying the instance could not be reached | The desktop agent sees one protocol and real errors |
| T5 | **No new dependency.** The platform `fetch` and line-delimited JSON, as the command line already does | `packages/cli` has none, and keeps none |
| T6 | **Air-gapped is the point.** The bridge talks only to the instance the profile names, which on an air-gapped install is on the same network | Nothing reaches the internet |

## 2. Acceptance criteria

- Given a profile with an agent token, when a desktop agent starts `okr mcp` and sends `initialize` then `tools/list`, then it receives the instance's answers, the same as over HTTP.
- Given the token is ended on Agent connections, when the next message is sent, then it answers with the server's refusal and no tool runs.
- Given a profile with only a REST token, when `okr mcp` starts, then it exits with a message saying to add an agent token with `okr login --mcp-token`.
- Given the instance is unreachable, when a request is sent, then the agent receives a JSON-RPC error naming the instance address, and the bridge keeps running.
- Given any run, then nothing of the messages is written to a log or a file.

## 3. Tests

| Kind | File | Covers |
|---|---|---|
| Unit | `packages/cli/test/mcp-bridge.test.ts` | Line framing, pass-through, the missing token, the network error, no logging |
| Browser | `e2e/s41b-mcp-stdio.spec.ts` | The bridge as its own process against a running instance, with an agent token minted on the tokens screen: initialize, then tools/list. Chosen over a core integration test, because `packages/cli` imports nothing from core and the endpoint's own refusals are tested where they are made |

## 4. Question for Akmal

None: the design adds no authority and no secret beyond the agent token the product already mints.

## 5. As built

| Piece | Where |
|---|---|
| The bridge | `packages/cli/src/mcp-bridge.ts`, `runMcpBridge`: one POST per line, the session and protocol version the server gives sent back, an event-stream answer read as well as JSON |
| The command | `okr mcp [--profile name]` in `packages/cli/src/run.ts`; it refuses a profile with no agent token before reading anything |
| Storing the token | `okr login --url <instance> --mcp-token <token>` keeps it as `mcpToken` beside the profile's REST token |

## 6. The device login can mint an agent token (0.12.0 W2)

Status: approved 21 December 2026 and built the same day. It changes what a device approval may mint, so it was designed first (security). As built: the core grant returns `tokens`, one `{ audience, token, name }` per requested audience, and the poll route maps them to `token`/`name` and `mcpToken`/`mcpName`. `tokens.pendingDevice` gains `requestedAudiences` for the page, so `contract/openapi.json` moves for that one action, unlike §6.6 expected. `okr login --mcp` beside `--token` or `--mcp-token` is a usage error. Migration 0179 checks emptiness and membership; repeats are refused by the start route only.

### 6.1 What is wrong today

| Piece | Where | Today |
|---|---|---|
| The poll | `packages/core/src/api/device.ts`, `pollDeviceAuthorisation` | Mints one token with `mintApiToken("rest")` and inserts it with `audience: "rest"`. Nothing else is possible |
| The request row | `device_authorisations` (migration 0059) | Holds `requested_scopes` and no audience |
| Starting a request | `apps/web/app/api/v1/cli/device/route.ts` | Reads `scopes` and `clientName`. No audience |
| The approval | `tokens.approveDevice` in `packages/core/src/actions/api-tokens.ts` | Signed-in only (`refuseUnlessSignedIn`). Takes `userCode` and `approve`, never scopes |
| The page | `apps/web/app/account/device/page.tsx` | Lists the scopes asked for. Says nothing about the kind of token |
| `okr mcp` | `packages/cli/src/run.ts` | Refuses a profile with no `mcpToken` and tells the person to mint one by hand, then run `okr login --mcp-token` |

### 6.2 Decisions

| # | Decision | Why |
|---|---|---|
| W2-1 | **The request names its audiences.** `POST /api/v1/cli/device` accepts `audiences`, a non-empty list drawn from `rest` and `mcp`, no repeats. Absent means `["rest"]` | An older `okr` sends no audience and keeps getting what it gets today |
| W2-2 | **The row stores them.** A new column `device_authorisations.requested_audiences text[] not null default '{rest}'`, with a check that every entry is `rest` or `mcp` and the list is not empty | The poll mints from the row, never from the poll's own body. So the poll cannot ask for more than the person saw |
| W2-3 | **One approval mints both when both were asked.** The poll mints one token per requested audience, inside the transaction that claims the row. Both carry the same `requested_scopes`, the same member, the same workspace, and no expiry, as the `rest` token does today | A person approves one request. Two approvals for one login is friction with no safety gain, because both tokens carry exactly the scopes shown |
| W2-4 | **The page says which kind of token is asked for.** One line per audience, above the scopes: "A script token, for the `okr` command line (REST)" and "An agent token, for a desktop agent through `okr mcp` (MCP)". There is still no input that can change the audiences or the scopes | The person approves what they read. The design principle of the page stays: nothing can be added on the way |
| W2-5 | **Names.** `Terminal: <client>` for `rest` as today, `Agent: <client>` for `mcp` | The tokens screen and Agent connections can tell them apart |
| W2-6 | **The poll answer gains a field.** `{ data: { token?, name?, mcpToken?, mcpName? } }`. `token` and `name` are present exactly when `rest` was asked, so an older `okr` reads what it reads today | Backward compatible for every existing client |
| W2-7 | **The command line.** `okr login --url <instance> --mcp` asks for `["rest", "mcp"]` and stores `token` and `mcpToken` in the profile. `okr login --mcp-token <token>` stays for a token minted by hand. `okr mcp`'s refusal text names `okr login --mcp` first | Nobody copies a token by hand |
| W2-8 | **The audit row says what was minted.** `tokens.approveDevice`'s audit payload gains `audiences`. The activity row is unchanged | The audit trail names every kind of token one approval let out |
| W2-9 | **An administrator sees an agent token minted this way where every agent token is listed** (Agent connections, A4), and ending it ends the bridge, as T2 already says | No new place to look |

### 6.3 What must not change

| Rule | Where it holds after the change |
|---|---|
| A token-authenticated caller cannot mint a token (TECHNICAL-PLAN §8, "API tokens") | `tokens.approveDevice` still calls `refuseUnlessSignedIn`. The start route mints nothing. The poll mints only for a row a signed-in member approved |
| The mint happens on a signed-in person's approval | Unchanged. The approval sets `approved_member_id`; the poll refuses a row without it |
| A token is collected once | The claim (`consumed_at`) and both inserts are one transaction. A second poll gets `invalid` |
| A token carries no more than what was asked | Both tokens copy `requested_scopes`. The approve action still takes no scopes and no audiences |
| `rest` and `mcp` stay separate (T2, TECHNICAL-PLAN §14) | Two rows, two prefixes, two audiences. `/api/mcp` still refuses the `rest` one and `/api/v1` the `mcp` one |

### 6.4 Acceptance criteria

- Given `okr login --url <instance> --mcp`, when a signed-in member approves the code, then the poll returns a `rest` token and an `mcp` token, and the profile stores both.
- Given a request for `["mcp"]` alone, approved, then the poll returns only `mcpToken`, `/api/mcp` accepts it and `/api/v1` refuses it with `wrong_audience`.
- Given a request with no `audiences`, approved, then exactly one `rest` token is minted, as today.
- Given a request with `audiences: ["rest", "scim"]` or `[]`, when it is posted, then it is refused with `invalid_input` and no row is written.
- Given a request for both, when the approval page opens, then it shows both kinds of token and the scopes, and offers only approve or deny.
- Given an approved request for both, when two polls race, then one receives both tokens and the other receives `invalid`, and exactly two `api_tokens` rows exist.
- Given a caller holding an API token of either audience, when it calls `tokens.approveDevice`, then it is refused and nothing is minted.
- Given an approved request for both, then the audit row for `tokens.approveDevice` names `audiences: ["rest", "mcp"]` and the scopes.
- Given `okr mcp` with a profile that has no agent token, then the message says to run `okr login --url <instance> --mcp`.

### 6.5 Tests

| Kind | File | Covers |
|---|---|---|
| Integration | `packages/core/test/device-login.test.ts` | `mcp` alone, both, none given, the race, the refusal through a token, the audit payload |
| Unit | `packages/cli/test/` (the device login and `run.ts` tests) | `--mcp` sends both audiences and stores both tokens; an answer with no `mcpToken` |
| Browser | The spec that covers `/account/device` today | The page names both kinds of token |
| Database | `pnpm --filter @openokr/db test` | The new column, its default and its check |

### 6.6 Migration, contract and specification changes

| Item | Detail |
|---|---|
| Migration (owner approval needed) | Adds `requested_audiences` with a default and a check to `device_authorisations`. Additive only, row-level security policies untouched. The plan row said "short" and named no migration; this is the one it needs, because the poll must mint from the row |
| Rolling upgrade | A 0.11 pod ignores the column and mints `rest` only. During the upgrade a `--mcp` login can therefore come back without `mcpToken`. The command line says so ("The instance did not issue an agent token. Try again after the upgrade finishes") rather than failing silently |
| Contract | The device routes are protocol routes outside the registry, so `contract/openapi.json` does not change. `okr login` is a hand-written command, so `contract/cli.json` should not move either; run `pnpm check:contract` to confirm. `tokens.approveDevice`'s input does not change |
| Specification change to make on approval | TECHNICAL-PLAN §4, the `device_authorisations` row: add `requested_audiences`. TECHNICAL-PLAN §14 and the command line line near its end: the device login may mint an agent token too. AI-NATIVE-PLAN §8.1: `okr login --mcp`. DATABASE.md: the column |
| Changeset | Minor, `@openokr/core`, `@openokr/web`, `@openokr/cli`, `@openokr/db` |

### 6.7 Open question

**Design approved by Agung on 21 December 2026**, with every open question answered as recommended. W2-Q1: a), the column.

| # | Question | Options | Recommended |
|---|---|---|---|
| W2-Q1 | The migration. The plan row did not expect one | a) Add the column as above. b) No column: mint both whenever the client name ends in a marker | **a)**. b) lets a client string decide what is minted |

## 7. Spent device logins are removed (0.12.0 W6)

**Design approved by Agung on 23 December 2026.** Akmal decided
on 23 December 2026 to build an hourly purge. It adds a policy, so it is
designed first.

### 7.1 What is wrong today

Nothing deletes a `device_authorisations` row. `POST /api/v1/cli/device` answers
a caller with no account, so anybody can add rows that stay for good. Row-level
security is forced, and the only policy needs a workspace or one of the row's
codes, so a purge that holds neither deletes nothing.

### 7.2 Decisions

| # | Decision | Why |
|---|---|---|
| W6-1 | A migration adds one policy, `device_authorisation_purge`, `for delete` only, under a key of its own, `app.device_authorisation_purge` | The pattern of migration 0178. The key gives no read and no write |
| W6-2 | The policy admits only a row consumed, denied or expired more than one hour ago | A live request cannot be deleted, whatever the statement says |
| W6-3 | A request approved but never collected goes one hour after it expires | It minted nothing. The token is minted on collection |
| W6-4 | A bare `delete` with no `where` and no `returning`, in `packages/core/src/auth/`, beside `agent-sign-in-purge.ts` | Reading nothing keeps the read policy out of it |
| W6-5 | An hourly job `auth.purgeDeviceAuthorisations` in `apps/web/lib/scheduler.ts`, beside `auth.purgeAgentSignInRequests`. It logs the count only when it is above zero | One pattern for both |
| W6-6 | An index on `expires_at` | The purge scans by age |
| W6-7 | No activity and no audit row | There is no workspace and no actor. The approval's own audit event stays |

### 7.3 What a person sees afterwards

| Where | After the purge |
|---|---|
| The token a login minted | Stays, with its name, in Your account > API tokens |
| The audit event of the approval | Stays |
| The person export | Unchanged. `people/export.ts` already leaves this table out as a credential |
| The workspace archive | Unchanged. `portability/policy.ts` already excludes this table |
| A terminal polling with an old code | An unknown code, where it said expired. The command line must treat both as "start again" |

### 7.4 Acceptance criteria

- Given a pending request and an approved one, both inside their ten minutes,
  when the purge runs, then both remain.
- Given rows consumed, denied and expired two hours ago, then one run removes
  all three.
- Given a row that expired 30 minutes ago, then it remains.
- Given the same `delete` without the key, then nothing is removed.
- Given the key, then a `select` still returns no row.
- Given a purged login, then its token still works and its audit event is there.

### 7.5 Migration

Forward only, no data change. An older release ignores the policy and the index.
TECHNICAL-PLAN §4 and DATABASE.md get the policy in the same change.
