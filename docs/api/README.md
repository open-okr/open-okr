# The API

Everything a person can do, a program can do, on the same terms.

There is one action registry. The browser, the REST surface, the command line,
the agent tool catalogue and the chat commands are all projections of it, so a
capability that exists in one exists in all of them at the same access level.
There is no second permission model and no administrative back door.

| Page | What it holds |
|---|---|
| [Reference](reference.md) | Every action, generated from the contract |
| `/api/v1/openapi.json` | The same document, served live by your instance |

## Authenticating

A bearer token on every request.

```sh
curl -H "Authorization: Bearer $OPENOKR_TOKEN" \
  https://okr.example.com/api/v1/goals/list
```

Make one under **API tokens** in the avatar menu. A token is shown once,
hashed at rest, scoped, and it records when it was last used.

| Token property | Detail |
|---|---|
| Audience | **REST** for `/api/v1`, or **AI agent** for the agent endpoint. Each is refused at the other's door |
| Scopes | `read`, `write` and `destructive`. The form starts with `read` alone, and destructive is never granted by default. Destructive covers what removes something a person can see, and, from 0.7.0, closing a cycle or a session, suspending a member, making a member a guest and changing the workspace's state |
| Expiry | Set in days when you create it, or left empty for none |
| Revocation | Immediate. The next request fails |
| Membership | Revalidated on every request. Suspending the member kills the token |

**A token-authenticated caller cannot administer tokens.** Minting, revoking
and approving a terminal are refused to anything that arrived with a token, an
agent's grant or a chat link, whatever its scopes. That closes the loop where a
leaked token mints itself a better one. Make and revoke tokens on the tokens
screen, signed in.

## From a terminal

The command line is generated from the same contract, so it needs no domain
code of its own.

```sh
pnpm okr login --url https://okr.example.com
pnpm okr goals list --help
```

`login` runs a device flow: it prints a link, somebody approves it at
`/account/device`, and the granted token lands in the profile. `--token` stores
one you already made instead.

Exit 2 is a usage error decided before anything is sent. Exit 1 is the instance
refusing.

## From an AI agent

Your own Claude, ChatGPT or Cursor connects to the agent endpoint and gets the
same catalogue, through a consent screen that names what it will be able to do.
It acts as you, within your permissions, and every call is audited.

Each tool carries its safety class, so a read-scoped agent calling a write tool
is refused with the scope it needed rather than a generic error, and nothing is
written.

### Signing up or in from your agent, with no browser step

An agent that can keep a session may sign a person in by email. It connects to
`https://okr.example.com/api/mcp?signin=email` with no token, asks you for your
email address (a new person may also give a name and a workspace name), and
calls `account.startSignIn`. You get a mail with a link and a two-digit
number. Open the link, read what the agent asks for, enter the number the
agent told you and press Approve. The agent then collects an agent token, once,
and works as you. It is never given or asked for a password.

The same holds for a new person: an approved request proves the address, and
the registration policy decides whether a workspace is made. An invited person
who gives the agent the address the invitation was sent to joins that
workspace instead. The sign-up page links to
`/agent-setup/prompt.md`, a file an agent can fetch and follow, and the
invitation mail names the address.

| Point | Detail |
|---|---|
| Switch | `auth.agentSignIn`, on by default. Set it on General in admin, or with `OPENOKR_AGENT_SIGN_IN` (`on` or `off`). Off, the address answers as the plain one does, the sign-up page does not show the link and the invitation mail leaves the line out |
| Without mail | An instance that cannot send mail refuses this path, except for an invitation token for the same address. Use OAuth or `okr login` there |
| Limits | Five starts per caller per hour, and a request lives 15 minutes. A refusal reads the same for every address |
| Wider scopes | A signed-in agent asks for more through the same request and the same approval page |

### An agent that cannot open a browser

A coding agent in a terminal, or a desktop assistant set up from a file, has no
browser to send you to a consent screen. Give it an **agent token** instead.

1. Go to **API tokens** in the avatar menu.
2. Under **What it is for**, choose **An AI agent**. Pick the scopes it needs.
   Read is enough for an agent that only reports.
3. Create the token. It is shown once, already inside a configuration you can
   paste.

The agent sends the token as a bearer token to the agent endpoint,
`https://okr.example.com/api/mcp`. Most agents read a configuration like this:

```json
{
  "mcpServers": {
    "openokr": {
      "type": "http",
      "url": "https://okr.example.com/api/mcp",
      "headers": { "Authorization": "Bearer okr_mcp_..." }
    }
  }
}
```

**An agent sees the `core` tools unless the address names more.** The 62 tools
a member uses every week: goals and key results, check-ins, the review inbox,
notifications, comments, KPIs, tasks, initiatives, documents, `search` and
`fetch`. Name more toolsets in the address:

| Address | Tools |
|---|---|
| `https://okr.example.com/api/mcp` | `core` |
| `https://okr.example.com/api/mcp?toolsets=core,work` | Everyday work, including KPI trees, checklists and the copilot |
| `https://okr.example.com/api/mcp?toolsets=core,facilitation` | Preparing, running and following up sessions, the planning workflow, cycles and alignment |
| `https://okr.example.com/api/mcp?toolsets=core,facilitation,room` | The same, plus the live room's votes, reveals, pulse and kudos |
| `https://okr.example.com/api/mcp?toolsets=core,admin` | Workspace, people, spaces, roles, settings, agents and practice |
| `https://okr.example.com/api/mcp?toolsets=core,integrations` | AI providers, chat channels, single sign-on and spreadsheet imports |
| `https://okr.example.com/api/mcp?toolsets=all` | Every agent tool: `core`, `work`, `facilitation`, `room`, `admin` and `integrations` |

A token is shown only the tools its scopes can call, and a call to a tool
outside the chosen toolsets is refused with the toolset that holds it. The
importer's and the scheduler's actions are not agent tools at all; they stay on
`/api/v1`.

| | An agent you approve in the browser | An agent token |
|---|---|---|
| Who starts it | The agent, which sends you to a consent screen | You, on the tokens screen |
| Scopes | What you approved | What you chose when you made it |
| Lifetime | Until you revoke it, on access tokens that last an hour and refresh | Until it expires or you revoke it |
| Where you see it | **Connected apps** in the avatar menu, on the page headed Connected agents | **API tokens** in the avatar menu, with when it was last used |
| Permissions | Yours, narrowed by its scopes | The same |

### A desktop agent that speaks standard input and output

Some local agents start a command and talk to it over its standard input and
output instead of HTTP. `okr mcp` is that command: it passes each message to
the agent endpoint with your agent token and writes the answer back.

```sh
pnpm okr login --url https://okr.example.com --mcp-token okr_mcp_...
pnpm okr mcp
```

Point the agent's configuration at `okr mcp` as its command. Every check,
scope and record is the endpoint's, exactly as over HTTP.

**An agent token opens the agent endpoint and nothing else.** A REST token is
refused there, and an agent token is refused at `/api/v1`. The endpoint does
not assign a session to an agent-token connection; the protocol allows that,
and every request is checked from scratch either way.

## Rate limits

Every door a program uses is limited, and a refusal says when to try again.

| Door | Counted per | Limit | Refusal |
|---|---|---|---|
| `/api/v1` | Token | 600 a minute | 429, `Retry-After`, `error.code` of `rate_limited` |
| `/api/mcp` | Approved agent, or agent token | 600 a minute | 429, `Retry-After`, a JSON-RPC error answering the request's id |
| `/api/mcp/register` | Caller address | 10 a minute | 429, `Retry-After`, OAuth error `temporarily_unavailable` |
| `/api/mcp/token` | Caller address | 600 a minute | 429, `Retry-After`, OAuth error `temporarily_unavailable` |
| `/api/v1/cli/device` | Caller address | 10 a minute | 429, `Retry-After`, `error.code` of `rate_limited` |
| `/api/scim/v2` | Directory token | 600 a minute | 429, `Retry-After`, the SCIM error schema |

The limits are fixed rather than settings: they bound abuse of a public door,
and nobody should have to configure one to be protected.

**The caller address is the one the sign-in lockout counts.** With nothing
set it is read from `X-Forwarded-For`, and only when the header holds exactly
one address. The shipped reverse proxy replaces `X-Forwarded-For` with the
address it saw, so that is what it holds. A proxy that appends to the header
instead leaves a chain whose first entry the caller wrote, so a chain is not
trusted, and every caller the instance cannot place shares one count. Behind
such a proxy, or a CDN, the deployment names the proxies or the one header to
read ([behind a CDN or a load balancer](../install/behind-a-proxy.md)).

## Answers and errors

Every answer is an object with the action's own output under `data`.

A refusal names what happened rather than leaving the caller to guess:

| Status | Means |
|---|---|
| 400 | A parameter this action does not declare. The answer names it |
| 401 | No token, or a token that is expired or revoked |
| 403 | Authenticated, and not allowed to do this, or the token's scopes do not cover it |
| 404 | No such thing, **or** something you may not see. The two are deliberately the same answer. Also an action name that does not exist |
| 405 | A read sent with POST, or a write sent with GET |
| 409 | A conflict: the thing is not in a state that allows this, or somebody changed it since you read it, and then the answer carries what is stored now |
| 422 | The input did not validate. The answer names the field |
| 429 | Rate limited |

### Checking a write without committing it

Add `?validate=true` to a write, or `--validate` to an `okr` command, and the
instance runs the write's own checks and rolls it back. Nothing is kept.

```sh
curl -X POST "https://okr.example.com/api/v1/goals/create?validate=true" \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"title": "Become the platform mid-market teams reach for first", "level": "team"}'
pnpm okr goals create --title "Win the mid-market" --level team --validate
```

| The write would | The check answers |
|---|---|
| Succeed | 200, with `data` as `{ "valid": true, "input": ..., "result": ... }`: the input with its defaults filled in, and what the write would have returned |
| Be refused | The same status and error the write would answer, with `fields` on a 422 |

A check needs the scope the write needs and counts against the same rate
limit, because it does the same work. A few writes are not one database
operation and cannot be checked this way; they answer 400 and say so. The
OpenAPI document marks every write that can.

**404 covering both "gone" and "forbidden" is deliberate.** A distinct 403 on a
protected resource tells an unauthorised caller that the resource exists, which
is itself a leak.

## Versioning

The surface is under `/api/v1`. Actions are added without a version bump.
Removing or renaming one spans two releases: the first adds the replacement and
serves both, the second removes the old.

Continuous integration compares the generated contract against the committed
one, so the document and the code cannot drift.

## Next

- [Reference](reference.md)
- [Administrator guide](../admin/README.md)
