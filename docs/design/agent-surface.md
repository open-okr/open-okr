# Public and external agent surfaces

Part two of the Phase 5 design gate. Authority: AI-NATIVE-PLAN.md §8,
TECHNICAL-PLAN.md §14 and §8, PLAN.md §4. Implemented at P5-T07 (REST, OpenAPI
and the command line), P5-T08 (the authorisation server), P5-T09 (transport,
sessions and the tool catalogue).

## 0. What already exists

| Component | Package | Ships at | What it holds |
|---|---|---|---|
| The action registry | `packages/core` | P1-T07 onward | 423 actions, each with a name, input and output schemas, an access level and a safety class |
| `defineReadAction` / `defineWriteAction` | `packages/core` | P1-T07 | A write is built from an operation spec, so no registry entry can write without the pipeline |
| `can()` and the access getter | `packages/core` | P2-T04 | One authorisation decision, not-found on forbidden |
| `registry.test.ts` invariants | `packages/core` | P2-T04 | No write reachable at `view`; every mutating action runs through the pipeline |
| Better Auth | `apps/web` | P1-T05 | Sessions, accounts, verifications, passkeys, two factors. Session tokens hashed at rest |
| `audit_events` with a hash chain | `packages/db` | P2-T03 | Append-only, verified by `pnpm audit:verify` |

**What did not exist at the design gate.** No REST surface, no OpenAPI document, no command line.
No `oauth_clients`, `oauth_grants`, `oauth_codes`, `oauth_access_tokens`,
`oauth_refresh_tokens` or `mcp_sessions` table. No MCP transport. The registry
is the one thing all of it is generated from, and it is ready.

## 1. The decision this document exists to make

TECHNICAL-PLAN §14 says every public surface is a **projection** of the action
registry. That word is doing real work, and Phase 5 is where it is tested:
five surfaces (the internal client, REST, OpenAPI, the command line, the MCP
tool catalogue, the chat commands) have to stay in step with one registry
across every future change.

There are two ways to do that and only one of them survives a year.

| Approach | What happens |
|---|---|
| Write each surface by hand against the registry | They agree on the day each is written and drift on the day somebody adds an action |
| Generate each surface, and fail the build when the committed artifact and the regenerated one differ | Drift is a red build with the action's name in it |

**The drift check is the design.** `pnpm gen:contract` regenerates the OpenAPI
document and the command line, and CI compares them against what is committed.
P5-T09 adds the MCP catalogue as a third generated artifact and pins its safety
classifications with an invariant test.

## 2. The three token audiences, and why they cannot be one

| Audience | Issued to | Used at | Lifetime |
|---|---|---|---|
| Session | A person in a browser | The internal API | Better Auth's own, rotating |
| API token | A person or a script | `/api/v1` | Long, revocable, scoped |
| MCP access token | An external agent, on behalf of one person in one workspace | The agent endpoint | Short, refreshed |

**A token for one audience is refused at the others, and that is checked at
issue and on every request.** §8.2 calls this resource binding. The reason it
matters: an API token is a bearer credential somebody pastes into a script and
sometimes into a file; an MCP access token authorises an autonomous agent. If
one worked where the other does, the weakest handling of either becomes the
security of both.

Every secret is stored as a hash with a type prefix, so a leaked database gives
an attacker nothing to present.

**Given** an API token with write scope,
**when** it is presented at the agent endpoint,
**then** the call is refused as unauthorised, and the reverse is refused too.

**Extended at completeness review M-12, 29 September 2026.** The API token row
has two audiences of its own, `rest` and `mcp`, and TECHNICAL-PLAN §4 already
named the second "an agent token". It is the scoped token §5.1 gives a local
agent, and the agent endpoint now accepts it. The rule above still holds, with
"API token" read as the `rest` audience:

| Token | `/api/v1` | `/api/mcp` |
|---|---|---|
| API token, `rest` audience | Accepted | Refused, and told to mint an agent token |
| API token, `mcp` audience (an agent token) | Refused | Accepted |
| MCP access token (OAuth) | Refused | Accepted |

**Given** an agent token with read scope,
**when** it is presented at the agent endpoint and calls a write tool,
**then** the call is refused as a tool result naming the scope it needed, as
for a grant, and the same token presented at `/api/v1` is refused as
unauthorised.

## 3. REST, OpenAPI and the command line (P5-T07)

### 3.1 The mapping

| Registry field | REST |
|---|---|
| `name` | The path. `goals.create` becomes `POST /api/v1/goals/create` |
| `safety: "read"` | `GET` |
| `safety: "write"` | `POST`, and the token needs write scope |
| `safety: "destructive"` | `POST`, and the token needs destructive scope |
| `input` schema | The request body or the query, and the OpenAPI schema |
| `output` schema | The response body, and the OpenAPI schema |
| `access` | The level `can()` checks underneath. The scope comes from `safety` |

**The action's name is the path, for every action.** A registry with 423
actions has plenty that are not CRUD, and forcing
`sessions.revealObjectiveScore` into a noun is how a REST surface becomes
fiction. A mapping onto nouns would also be a hand-written table that goes
stale, so `packages/core/src/api/surface.ts` uses the generic form throughout.

### 3.2 Pagination, filtering and errors

| Concern | Decision |
|---|---|
| Pagination | Cursor, never offset. A cursor is opaque and encodes the sort key and the id, so a page cannot skip or repeat a row while somebody writes |
| Filtering | One grammar across every list, generated from each action's own input schema. A filter the action does not accept is a 400 naming the field |
| Errors | Typed: `unauthenticated`, `insufficient_scope`, `not_found`, `forbidden`, `invalid_input`, `unsupported_parameter`, `conflict`, `rate_limited` and the rest of `API_ERROR_CODES`. `forbidden` is only ever returned for something the caller can see exists |
| Not-found on forbidden | Kept. The REST surface does not become the one place the product confirms a private thing exists |

### 3.3 The command line

Generated from the same registry: one command per action, typed flags from the
input schema, file input for anything rich, and profiles so a person can hold
more than one instance.

Login is a browser device flow, not a pasted token by default. The token it
stores is an API token in the second audience above. The device flow is the
command line's. From 0.12.0 an agent with no browser and no token signs a person
in through the sign-in request instead: the person approves from a mailed link,
and the agent's session gets an agent token ([agent-sign-up](agent-sign-up.md)).

**Given** a change to a registry action's input schema,
**when** CI runs without regenerating,
**then** the drift check fails naming the action, and the message says which
artifact is stale.

## 4. The authorisation server (P5-T08)

### 4.1 Tables

| Table | Key columns | Notes |
|---|---|---|
| `oauth_clients` | `client_id`, `name`, `redirect_uris`, `source` (`allow_list` or `registered`), `metadata_url` | Static allow-list plus dynamic registration. Public clients only |
| `oauth_grants` | `member_id`, `workspace_id`, `client_id`, `scopes`, `revoked_at?` | One grant is one person and one workspace |
| `oauth_codes` | `code_hash`, `challenge`, `resource`, `grant_id`, `consumed_at?` | Single use, consumed inside the transaction that issues the token |
| `oauth_access_tokens` | `token_hash`, `grant_id`, `resource`, `expires_at` | Short-lived |
| `oauth_refresh_tokens` | `token_hash`, `grant_id`, `used_at?`, `replaced_by?`, `expires_at` | Rotating, with a lineage |
| `mcp_sessions` | `grant_id`, `protocol_version`, `last_seen_at`, `closed_at?` | The session identifier is bound to the grant |

### 4.2 The flow, and the four places it is easy to get wrong

1. **Authorise.** Sign in, pick a workspace, consent. The workspace picker is
   screen S-40 and it is not optional: a grant with no workspace would make
   every tool schema need a workspace identifier, and §8.1 says they never do.
2. **Code.** Single use, consumed **in the transaction that issues the
   token**. A code checked and then used in a second statement is a code two
   concurrent requests can both spend.
3. **Refresh.** Rotates on every use. Presenting a rotated-away token is not
   an error to shrug at: it means the token leaked, so **the whole lineage is
   revoked** and the person is told in their connections list.
4. **Resource binding.** Validated at issue and again on every request, which
   is what keeps §2's three audiences apart.

Client metadata fetches go through the outbound-request rules: no redirects to
private addresses, a timeout, a size cap. Native redirect rules are enforced,
custom schemes only to the callback path, dangerous schemes denied, and
transport security required in production.

**Given** an external client that completes the flow and later presents a
refresh token that has already been rotated away,
**when** the token endpoint receives it,
**then** every token in that lineage is revoked, the grant is marked revoked,
and the person sees it in their connections list with the time it happened.

### 4.3 Revocation on membership loss

A grant is one person in one workspace. Losing membership, or being suspended,
invalidates it **on the next call** rather than by a sweep: the member and
their status are revalidated per request, which is the same rule
`resolveActor` already applies everywhere else. A sweep would leave a window;
per-request revalidation has none.

## 5. Transport, sessions and tools (P5-T09)

### 5.1 Two transports, one authorisation model

| Transport | Who uses it | Authentication |
|---|---|---|
| Streamable HTTP | Hosted agent clients | OAuth 2.1 with PKCE, the flow above |
| Standard input and output | Local or air-gapped desktop agents | A scoped token, because there is no browser to redirect |

**Corrected at completeness review M-12, 29 September 2026.** The scoped token
was not accepted anywhere, so a local agent had no way in that did not need a
browser. It is now an API token minted for the `mcp` audience on
`/account/api-tokens`, and the Streamable HTTP endpoint accepts it as a bearer
beside the OAuth access token. Most local agents speak HTTP with a configured
header, so this is the path they use today. For a desktop agent that speaks
only standard input and output, `okr mcp` bridges it to this endpoint with the
same agent token (plan 0.7.0 A1, [agent-stdio](agent-stdio.md)): every check
stays on the server.

| | OAuth grant | Agent token |
|---|---|---|
| Resolved by | `resolveAccessToken`, via `resolveAgentPrincipal` | `resolveApiToken` with audience `mcp`, via `resolveAgentPrincipal` |
| Scopes | `read`, `write`, `destructive`, as approved | The same three, as minted |
| Checked per request | Grant, membership, suspension | Revocation, expiry, membership, suspension |
| Session | Recorded against the grant at `initialize` | None. A session is recorded against a grant, and the protocol lets a server assign none |
| Rate limit key | `mcp:grant:<grant>` | `mcp:token:<token>` |

Both are limited to the REST surface's 600 requests a minute, and a full
window is a 429 with `Retry-After` and a JSON-RPC error. Registration and the
token endpoint have no token to count against, so they are limited per caller
address: registration at the device login's 10 a minute, because each call
writes a row, and the token endpoint at the REST allowance, because an office
of agents behind one address each refresh hourly. The caller address is the
one Better Auth counts sign-in attempts under, from the same header list, so a
forwarded chain whose first entry the caller wrote is not trusted.

**A token cannot administer tokens.** TECHNICAL-PLAN §8 says so, and until
this change nothing enforced it: a write-scoped grant, REST token or agent token
could call `tokens.create` and mint itself a destructive one. `tokens.create`,
`tokens.revoke` and `tokens.approveDevice` now refuse any call that names a
channel, which every surface except the browser does.

**Given** an agent token with read and write scope,
**when** it calls `tokens.create` asking for destructive scope,
**then** the call is refused as a tool result and no token is written.

**The MCP server makes no outbound AI calls of its own.** That is what makes it
air-gap safe by construction, and it is a property to protect rather than a
coincidence: a tool that called a provider would put an egress in the one
surface whose selling point is that it has none.

### 5.2 The tool catalogue

Generated from the registry. Each tool carries:

| Field | From |
|---|---|
| name, description | The action's `name` and `summary` |
| input schema | The action's `input`, unchanged |
| read-only or destructive hint | The action's `safety` |
| required scope | The action's `safety` |
| examples | Generated from the schema's own required fields, because a hand-written example goes stale when a field is renamed |

**The catalogue is per connection since 23 October 2026** (docs/design/mcp-toolsets.md).
A connection is offered the toolsets its address names, `core` and `setup` by default,
intersected with what its scopes can call. Forty-five actions marked
`agentSurface: false` (the importer's, the scheduler's, the copilot's own
bookkeeping, the token administration every token is refused, billing and the
workspace's own lifecycle, and the AI assists that need a provider the agent
path never has) are not tools at all.

**The server tells a new connection what to do first** (plan 0.12.0 T1). The
`initialize` answer may carry an `instructions` string, built by
`agentInstructions()` from the tools the connection is offered, so it never
names a tool that is missing. It points at `workspace.setupChecklist`, which
reads what exists and stores nothing, and says never to ask the person for a
password.
Every other tool is in exactly one toolset, which a test holds.

**Fields only the server sets are not in a tool's schema.** `legacy`, the
import identity, and `aiGenerated`, the copilot's provenance label, stay in
the action for the importer and the copilot. The catalogue leaves them out and
the dispatcher refuses a call that sends either, before anything runs.

**Lifecycle and destructive actions are included.** Hiding them would not make
an agent safer; it would make the agent's user do the same thing by hand with
less oversight. What makes them safe is that `can()` runs, the token needs
destructive scope, and every call writes a tool-call row and an audit event.

A catalogue invariant test pins every tool's safety classification, so an
action that loses its `destructive` class fails the build rather than quietly
becoming something an agent may call without destructive scope.

### 5.3 The two tools that are not registry actions

| Tool | Why it is special |
|---|---|
| `search` | A global, permission-filtered search across everything. It is one tool rather than fifteen list tools, because that is how research connectors expect to work |
| `fetch` | Turns a canonical OpenOKR URL into structured content with a citation. Same access filter as any read |

Both go through the same access layer as everything else. `fetch` resolves a URL
to the action that would have served that page.

**Corrected at P5-T09c, 2 September 2026.** This section said `search` was
P5-T13's own read with a tool wrapper. P5-T13 had not been built and its index
table, `search_documents`, is written by nothing, so the sentence described a
read that did not exist. What does exist is P4-T13's retrieval, which ranks in
Postgres and then puts every candidate to `getAccessScoped` before keeping it.
`search` stands on that. P5-T13's palette uses the same read rather than
building a second one. Agung chose it on 2 September 2026.

| | `search` | `fetch` |
|---|---|---|
| Backing | `EmbeddingService.retrieve` | The page's own read action, or `mayRead` plus the embedded reader for content with no page |
| Reaches | Every embeddable content type: goal, key result, check-in, blocker, comment, learning, retro note, review narrative, kudos, next-cycle draft | Those, plus goal, KPI, space and session pages |
| Ranking | Postgres full text. No embedding function is passed, so the tool answers with the AI provider off | Not ranked |
| Addresses | Hands back an address `fetch` resolves | Takes a browser path, an absolute instance URL, or `openokr://<type>/<id>` |

A refusal about an address gives one sentence whatever the reason. A goal in
somebody else's workspace and a goal that never existed read alike, because the
difference between them is a fact about a workspace the caller cannot see.

**Given** an external agent holding read scope,
**when** it calls a write tool,
**then** the permission layer denies it, the denial is audited, and the agent
receives a clear error rather than a partial result.

**Given** two workspaces holding goals worded alike,
**when** an agent in one searches for the other's wording,
**then** no identifier, title or excerpt from the other workspace appears in the
answer.

### 5.4 What the live test proves

§10's own words: the claim that every call is permission-checked is
machine-verified, not asserted. P5-T09's test drives the real authorisation and
transport stack end to end and asserts two things:

1. An under-privileged call is denied by the permission layer, not by the tool
   list being filtered.
2. No cross-tenant data appears in any result, checked by running two
   workspaces and asserting the second's identifiers never appear in the
   first's responses.

**Where each of the two lives, decided at P5-T09c.** The first is in
`e2e/s41-mcp-transport.spec.ts`, over the real transport, because only a
transport can prove that a denial arrives as a tool result an agent can read
rather than as a fault it would retry. The second is in
`packages/core/test/mcp-research.test.ts`, against a real database, because the
end-to-end harness registers one instance account and a second workspace there
would be setup written for a single assertion. Splitting them is a deviation
from P5-T09c's own test-plan line, and Agung chose it on 2 September 2026.

## 6. Sequencing

P5-T07 before P5-T08 before P5-T09, and the reason is not preference. The
OpenAPI generator and the tool catalogue are the same projection with two
renderings, so building REST first means the catalogue is a second output of a
generator that already works rather than a parallel implementation of it.

## 7. Open questions for the human

| # | Question | My position |
|---|---|---|
| A1 | Resource-shaped REST paths, or generic `actions/<name>` for everything? | Both, with the generator choosing. A pure generic surface is honest and unpleasant; a pure resource surface is a lie for a third of the registry |
| A2 | Does the command line ship with the product or as a separate package? | The same repository, published separately. It is generated, so it cannot drift, and a separate install is what people expect |
| A3 | Are API tokens per member or per workspace? | Per member, always. A workspace token is an ambient authority with no accountable person, which is the thing CLAUDE.md's agent rules exist to prevent |
| A4 | Rate limits: per token, per member, or both? | Both, with the tighter one applying. A person with five tokens is still one person |

## The authorisation server: the token half (P5-T08a)

The half a client can hold a token from. Discovery and registration are P5-T08b;
the consent screen is P5-T08c.

### Five tables, five lifetimes

| Table | Lives for | Ends when |
|---|---|---|
| `oauth_clients` | Years | The operator removes it |
| `oauth_grants` | Until somebody ends it | Revoked, or membership is lost |
| `oauth_codes` | 60 seconds | Redeemed once, or it expires |
| `oauth_access_tokens` | 1 hour | Expiry, or the grant is revoked |
| `oauth_refresh_tokens` | 30 days, or one use | Rotation, replay, or revocation |

Collapsing any two of these puts two lifetimes in one row.

### Every dangerous moment is a race, so every one is a transaction

| Moment | The race | What stops it |
|---|---|---|
| Redeeming a code | Two redemptions of one code | Consumed in the same transaction that mints, conditioned on still being unconsumed |
| Rotating a refresh token | Two refreshes of one token | Claimed before anything is minted, conditioned on still being unused |

### A replayed secret is evidence, not an error

Both a code and a refresh token are used exactly once. A second presentation
means the value was copied, and one of the two holders is not the client. The
answer in both cases is to end the whole grant: revoking one link and leaving the
chain would refuse one request and change nothing an attacker cares about.

The person is told which happened. `REVOCATION_REASONS` distinguishes "you ended
this", "a refresh token was presented twice" and "you are no longer a member",
because those are three very different things to read in a connections list.

### Resource binding

Every grant carries the instance URL it was made against, and it is compared at
issue and on every use. A token minted for one instance is refused by another
even if the databases were somehow shared.

An API token is not an MCP token, and the rule is not a comparison anybody could
forget to write: the two live in different tables with different prefixes, so
presenting one where the other belongs finds nothing at all.

### Where the allow-list lives

In the lookup, not in a seeding step. A seed has to run somewhere, and the only
place that runs once per instance is the first-run wizard, which an instance
upgraded from an earlier release never runs again. So an allow-listed client's
row is written the first time somebody actually uses it: no configuration, and
correct on both a fresh install and an upgrade. A row that already exists wins,
so an operator's edit survives and P5-T08b's registered clients are read by the
same query.

### Acceptance

**Given** an external client holding a grant, **when** it presents a
rotated-away refresh token, **then** the entire lineage is revoked, every token
in it stops working, and the grant records that a token was replayed.

## Discovery, registration and the outbound rules (P5-T08b)

The half that lets a client which has been told only the instance URL find the
server and register itself.

### Three documents, one builder, six paths

| Document | Specification | Answers |
|---|---|---|
| Protected resource metadata | RFC 9728 | Which authorisation server guards this |
| Authorisation server metadata | RFC 8414 | Where to send a person, and where to redeem a code |
| OpenID configuration | OpenID Connect Discovery | The same, for clients that only look there |

They overlap heavily, and that is fine because all three come from one builder.
Two builders would be two answers to where the token endpoint lives.

Each is served at its plain path and at its transport-suffixed one: RFC 9728
puts the resource path *after* the well-known segment, so a resource at
`/api/mcp` has its document at
`/.well-known/oauth-protected-resource/api/mcp`. Clients differ on which they
try, and serving one is how a connection fails with nothing in a log to explain
it.

`S256` is the only challenge method advertised, because it is the only one
accepted. Advertising `plain` and refusing it would be a downgrade an attacker
could ask for.

### The outbound rules

Four rules, and each closes a different way around the others.

| Rule | What it stops |
|---|---|
| The literal host is checked | `http://127.0.0.1/admin` |
| **Every** resolved address is checked | `http://evil.test/` where the name resolves to `10.0.0.5` |
| No redirect is followed | A public address answering `302 http://169.254.169.254/` |
| Size and time are capped | A URL that streams forever, or answers a gigabyte |

Checking the name alone is defeated by DNS. Checking only the first resolved
address is defeated by a name that returns one public and one private answer.
Following one redirect is enough to reach anything the address checks refused.
And the size cap is enforced on what arrives rather than on `content-length`,
which a hostile server is free to understate or omit.

The cloud metadata address is the reason this matters: a plain GET of
`169.254.169.254` returns credentials on most hosting, with no authentication,
because the service assumes only the instance can reach it.

The helper lives in `packages/adapters` because it is the one place code that
touches the network lives. It is not a driver: there is no vendor, only the
platform `fetch` with the rules a hostile URL requires.

### Why open registration is not a hole

Registering grants nothing. It records a name and a set of redirect addresses.
Every authority still comes from a person approving a specific client, in a
specific workspace, with specific scopes, on the consent screen. What
registration buys is that an agent nobody has heard of can start the flow with
no operator pasting anything, which is the same rule every setting in this
product follows.

The identifier is issued by this server rather than chosen by the client. A
client that picked its own could claim another's, and every grant is keyed on it.
No `client_secret` is returned at all: every client here is public, and emitting
an empty one would be worse than omitting it, because a client that finds the
field will try to use it.

### Redirect rules, checked twice

| Scheme | Rule |
|---|---|
| `https:` | Allowed |
| `http:` | Loopback only, where there is no network to listen on |
| Custom (`myagent://host/callback`) | Allowed, but only to a path: claiming the bare scheme claims every address in it |
| `javascript:`, `data:`, `file:`, `vbscript:`, `blob:` | Never |

Checked at registration and again at authorisation. A registration is a claim
and an authorisation is a use, and a check that ran only once ran before the
rules were last changed.

### Acceptance

**Given** a client that knows only the instance URL, **when** it reads the
discovery documents and registers itself, **then** it can complete the
authorisation flow without an administrator having entered anything.

## The consent screen and the connections list (P5-T08c)

### Where a refusal goes

RFC 6749 §4.1.2.1 draws the line, and it is the right one.

| What is wrong | Where the error goes | Why |
|---|---|---|
| Unknown client | The person | The redirect cannot be trusted with it |
| Unregistered redirect | The person | Same |
| Wrong response type, missing or `plain` challenge, wrong resource | The client | The address is the client's own by then |
| The person refused | The client, as `access_denied` | It is waiting on the redirect either way |

### `form-action` and the redirect Chromium blocks

The consent form posts to this instance and the answer is a 303 to an address
the client owns. Chromium enforces `form-action` across redirects, so a bare
`form-action 'self'` blocks that navigation with **no console error, no failed
request, and a page that does not move**.

The proxy therefore widens `form-action` on `/oauth/authorize` alone, to the
origin named in that request's own `redirect_uri` (or its scheme, for a native
application). Only an origin or a scheme reaches the header, never a path or a
query.

Widening it authorises nothing. The header decides where a browser may
*navigate*; whether a code is *issued* to that address is decided on the server
against what the client registered, and an unregistered one is refused before
the person is shown a button.

### Validated twice, on purpose

The screen validates the request to decide what to show. The handler validates
it again to decide what to grant. They are a page load apart, the fields in
between travelled through a browser, and a client can be revoked or a field
edited in that gap. Re-running the check is a few queries.

### What no control can do

| Field | Comes from |
|---|---|
| Scopes | The request, narrowed to what this server issues |
| Workspace | The picker, checked against this person's own memberships |
| Member | The session, never the form |

A field that could widen a request is a path by which a grant becomes wider than
the request. The way to grant less is to refuse and ask for less.

### Acceptance

**Given** a user whose refresh token was replayed by a client, **when** they
open their connections list, **then** the grant is shown as revoked, the reason
is named, and no token in the lineage works.

## The tool catalogue (P5-T09a)

A third projection of the one action registry, beside `contract/openapi.json`
and `contract/cli.json`. 275 tools at P5-T09a, one per action. Since mcp-toolsets.md, one per action except
those marked `agentSurface: false`, and offered per connection by toolset: 380
in `contract/mcp.json` today, `search` and `fetch` included.

| What a tool carries | Where it comes from |
|---|---|
| Name | The action's own name, dots and all |
| Description | The action's summary |
| Input schema | The action's Zod schema, converted to JSON Schema |
| Scope | The action's safety class |
| `readOnlyHint`, `destructiveHint`, `idempotentHint` | The same safety class |
| Example | The schema's own required fields |

### The safety class does two jobs, and only one is enforcement

It is the **scope** a grant must carry, which the server checks before an action
runs. And it is the **hint** a client shows a person before it lets an agent
call something, which the server never reads.

Losing either fails in a different direction. A tool with no scope reaches a
surface no grant narrowed. A write tool that claims to be read-only is a client
telling somebody an agent is only looking while it deletes a goal. The invariant
test pins both, across every tool rather than a sampled few.

### Destructive tools are listed, not hidden

Leaving them out would make the surface look safer than it is while an agent
reached them through the REST endpoint anyway. What protects somebody is that
the scope is separate, the grant has to carry it, and the client is told.

### The drift gate names what moved

A scope change is reported as *its scope moved from read to destructive*, not as
"changed". One of those is a security change and the rest are not, and a gate
that says "the file differs" sends somebody hunting.

### Acceptance

**Given** the action registry, **when** the catalogue is generated, **then**
every tool carries its safety hint, its scope and its input schema, and the
drift gate refuses a change that leaves them out of step.

## The transport and the session (P5-T09b)

### The order of checks, which is not rearrangeable

| # | Check | What it stops |
|---|---|---|
| 1 | Origin | A page in a browser talked into pointing at a local agent's instance |
| 2 | Access token | An unauthenticated caller learning which tools exist, one refusal at a time |
| 3 | Protocol version | A client and a server speaking past each other |
| 4 | Rate limit | One grant or agent token taking more than 600 requests a minute |
| 5 | Session | An identifier from one grant used on another |

### The session is ours, not the transport's

The SDK keeps session state in memory. A server built per request has no memory
to keep it in, and a module map of transports stops working the moment a second
instance answers a request.

So the transport runs **stateless**, the identifier is generated at
`initialize`, written against the grant, and checked against that same grant on
every later request. It authorises nothing: the token on each request is
resolved from scratch, so a grant revoked a second ago is refused a second ago.

That was a correction. The first implementation asked the library to generate
session identifiers, and it could not work; the design had already said a session
was a record rather than an authority, and the code now matches it.

### Two gates on every call

| Gate | Where | Decides |
|---|---|---|
| Scope | `dispatchTool`, before the action runs | What a token reaches |
| `can()` | Inside the action, as for a click | Whether that member reaches it |

A token with write scope held by a view-level member writes nothing.

### A refusal is a result, not a thrown error

The protocol has `isError` on a tool result exactly so an agent can read a denial
and report it. Throwing reaches a client as a transport fault, which is a thing
to retry, and an agent retrying a permission denial looks broken to the person
watching it.

The refusal names the scope held and the scope needed. What it never carries is
anything about a workspace the caller cannot see: a not-found stays not-found.

### The resource identifier, and a bug the transport found

Grants were bound to the issuer while RFC 9728's metadata named
`${issuer}/api/mcp` as the protected resource. A spec-following client that read
the document and sent it back as RFC 8707's `resource` would have been refused at
the authorise step, and any token minted before that refused at the endpoint.

There is now one `resourceIdentifier()`, and the metadata, the grant, the token
endpoint and the agent endpoint all read it.

### Acceptance

**Given** an external agent holding read scope, **when** it calls a write tool,
**then** the call is denied by the permission layer, the denial is audited with
the channel named, and the agent receives a clear error rather than a partial
result.

## The tool-call record (release 0.7.0, plan A2)

Built in 0.7.0 from [agent-tool-calls.md](agent-tool-calls.md), approved
9 November 2026. It is a document of its own because this one is long. Every
call writes a tool-call row, and a write or a scope refusal also writes an
audit event; a read writes no audit event.
