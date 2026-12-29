# @openokr/adapters

## 0.12.0

### Minor Changes

- [#269](https://github.com/open-okr/open-okr/pull/269) [`5a5eff9`](https://github.com/open-okr/open-okr/commit/5a5eff9de4786dedfc6b05a70241fc2fd4e10cdc) Thanks [@agungksidik](https://github.com/agungksidik)! - An agent connected to a new workspace is told what to do first. A new read tool, `workspace.setupChecklist`, lists what is left to set up (name and time zone, rhythm, cycle, first objective, first key result, first check-in, a second person, and the plan on a cloud) with the tool that does each step. It stores nothing. The agent server can also send an `instructions` string at `initialize`, built from the tools the connection is offered.

### Patch Changes

- [#269](https://github.com/open-okr/open-okr/pull/269) [`30cf927`](https://github.com/open-okr/open-okr/commit/30cf927fa201b145adc94526ad9603a25781104e) Thanks [@agungksidik](https://github.com/agungksidik)! - Expired cache rows are deleted every hour. They were skipped on every read and never removed, so the rate limit counters of every address that ever called stayed in the database.

- [#273](https://github.com/open-okr/open-okr/pull/273) [`aabc830`](https://github.com/open-okr/open-okr/commit/aabc8304ebedea7b93a6a629898163ee9daf316a) Thanks [@dependabot](https://github.com/apps/dependabot)! - Runtime libraries move to their latest minor and patch releases: the Anthropic, Google, OpenAI and AWS clients, Stripe, Better Auth, TipTap, nodemailer, OpenTelemetry, the agent protocol SDK, pg-boss, mysql2, TanStack Query and the spreadsheet readers. `hono`, which the agent protocol SDK brings, moves past GHSA-fchq-xxfc-3c5m.
- Updated dependencies []:
  - @openokr/config@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.11.0

## 0.10.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.10.1

## 0.10.0

### Minor Changes

- [#234](https://github.com/open-okr/open-okr/pull/234) [`d48cd0a`](https://github.com/open-okr/open-okr/commit/d48cd0a8c3739cf58ebfc1e34084e65a748610c7) Thanks [@agungksidik](https://github.com/agungksidik)! - A workspace admin can connect OKRI.io over OAuth with PKCE, approved by an OKRI.io company admin, and disconnect it again. The access token is envelope-encrypted, re-wrapped by `pnpm keys:rotate`, never logged and never returned, and a disconnect revokes it at OKRI.io. Migration 0174 adds `import_connections` with row-level security. Three new instance settings: `OPENOKR_FLOWYTEAM_URL` (empty means https://okri.io, and `off` hides the connect step), `OPENOKR_FLOWYTEAM_CLIENT_ID` and `OPENOKR_FLOWYTEAM_CLIENT_SECRET`.

- [#234](https://github.com/open-okr/open-okr/pull/234) [`397c1f2`](https://github.com/open-okr/open-okr/commit/397c1f26c66efc7907c9ec6b2290eaf2fbc3276f) Thanks [@agungksidik](https://github.com/agungksidik)! - A connected workspace can preview and run the OKRI.io import from the server: `imports.flowyteamPreview` and `imports.flowyteamRun` record the run and queue a background job, which reads OKRI.io's read-only export over HTTPS (`POST /api/export/v1/query`, `GET /api/export/v1/files/{id}`), runs the same engine as `pnpm import:flowyteam`, and publishes progress per domain. A real run past ten minutes continues in a follow-up job from its next domain. The run is refused before any write when the latest preview named KPIs that will become more visible and the admin did not accept that, when OKRI.io runs another version of the query catalogue, when OKRI.io no longer accepts the token (the connection then reads as revoked), and when `OPENOKR_SCHEDULER=off` means nothing would run the job. `imports.listRuns` gains `via` (`export` for these runs). Every catalogue statement that is read in pages now has a deterministic order, so the catalogue version changes and OKRI.io must deploy the export build that carries it.

### Patch Changes

- [#236](https://github.com/open-okr/open-okr/pull/236) [`548966e`](https://github.com/open-okr/open-okr/commit/548966ef9c796fe220f06aaf30c9acb6fe680481) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - Security: the web framework the agent protocol library brings in moves to hono 4.13.23 and @hono/node-server 2.1.11, past seven published advisories. An address made mostly of slashes no longer slows the OKRI.io connect step, the agent setup line or the import drivers, because trailing slashes are now trimmed in linear time everywhere.
- Updated dependencies []:
  - @openokr/config@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.9.0

## 0.8.1

### Patch Changes

- [#210](https://github.com/open-okr/open-okr/pull/210) [`b30346d`](https://github.com/open-okr/open-okr/commit/b30346db74bdc5cd87d6d920224f915ce466023e) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - On OpenRouter, the fast and balanced AI tiers now default to GPT-6 Luna, and the deep tier stays on Claude Sonnet 4.5. Luna costs about a thirtieth of Sonnet 4.5 and, run live, passed every capability's evaluation set and filled every copilot proposal. This changes only a workspace or deployment that never chose a model: a model picked on the AI page, or in `ai.deployment.tierModels`, is kept. The recovery-title assist also gets more room to reply, because a reasoning model spends part of that budget thinking and ran out of it.
- Updated dependencies []:
  - @openokr/config@0.8.1

## 0.8.0

### Minor Changes

- [#204](https://github.com/open-okr/open-okr/pull/204) [`3e37fd0`](https://github.com/open-okr/open-okr/commit/3e37fd0ed8f008a0a3dc992b64ed18ca38d7e6d1) Thanks [@agungksidik](https://github.com/agungksidik)! - A single sign-on domain can be proved with a DNS TXT record. Enforcement can be turned on only for verified domains, a free-mail domain can never be verified, one workspace on an instance owns a verified domain, and a new password sign-up on a verified, enforced domain is refused. Verified domains are checked again every day and lose verification after three failed checks. Connections that already enforce keep enforcing for their members. An instance administrator can mark a domain verified by hand on an instance with no public DNS.

### Patch Changes

- Updated dependencies [[`cdad1fa`](https://github.com/open-okr/open-okr/commit/cdad1fa90e1f045a5907520c99f47de49f2748c9)]:
  - @openokr/config@0.8.0

## 0.7.0

### Patch Changes

- [#192](https://github.com/open-okr/open-okr/pull/192) [`25447b7`](https://github.com/open-okr/open-okr/commit/25447b75e076586eda4b0320689fc747b660fb2e) Thanks [@agungksidik](https://github.com/agungksidik)! - The outbound address guard now recognises every IPv6 form of a private IPv4 address.
- Updated dependencies []:
  - @openokr/config@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.6.0

## 0.5.0

### Patch Changes

- [#171](https://github.com/open-okr/open-okr/pull/171) [`8f202fc`](https://github.com/open-okr/open-okr/commit/8f202fcdb168a9d05ac4b46812218c1f7e22350e) Thanks [@dependabot](https://github.com/apps/dependabot)! - The Anthropic provider moves to version 1 of Anthropic's SDK, which uses API version 2026-10-21 and sends the API key as a bearer token. That API version refuses a temperature on every model, so requests to Anthropic models no longer carry one, and the sampling a workspace sets for a tier does not apply to them. Nothing set a temperature on a request before this change, so no request behaves differently. A proxy in front of Anthropic that reads the `X-Api-Key` header now has to read `Authorization` instead.
- Updated dependencies []:
  - @openokr/config@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.3.1

## 0.3.0

### Patch Changes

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

- [#123](https://github.com/open-okr/open-okr/pull/123) [`ca715ae`](https://github.com/open-okr/open-okr/commit/ca715aee40d0595062eb1f87afe8f0d77ba8f11c) Thanks [@agungksidik](https://github.com/agungksidik)! - The invitation, the notification digest and every agent nudge sent by email
  now arrive in the product's mail layout, beside the plain text, in the
  workspace's name, colour and language (English or Malay).
  
  The invitation names the workspace and who sent it, and when it expires. The
  digest says who did what, with a chip for why it reached you, and its "and N
  more" line is now in the HTML part as well as the text. A nudge shows the
  agent that sent it, the action as a button, and the rule it follows; the
  daily summary lists its rows. Every link opens a page the instance serves.
- Updated dependencies []:
  - @openokr/config@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies []:
  - @openokr/config@0.1.0
