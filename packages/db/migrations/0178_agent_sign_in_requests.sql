-- Signing up and signing in from an AI agent (docs/design/agent-sign-up.md
-- §3, plan 0.12.0 S2).
--
-- **A table of its own, not new columns on `device_authorisations`** (D2,
-- §3.1). The two flows share a shape and differ in nearly every column that
-- matters: who holds the secret that polls, what the person enters, whether
-- the account exists yet, and what is minted. Merging would make three of the
-- device table's not-null columns nullable and add about ten the device flow
-- must ignore.
--
-- **A row that exists before a workspace does**, like `device_authorisations`
-- (migration 0059). An agent with only an address has no workspace, and for a
-- new person there is none until completion. So `workspace_id` is null until
-- then and the policy admits a null-workspace row through a second key,
-- `app.agent_request_hash`, matching either secret's digest. The caller
-- reaches only the row whose secret it already holds.
--
-- **Two secrets, both hashed, for two different holders.** The link secret
-- goes in the mail and only the mailbox owner has it. The holder is what may
-- finish the request: the MCP session id that started it, or for the consent
-- screen the waiting browser's cookie (D6). Neither is stored in the clear.
--
-- **The address is never stored in the clear.** `email_hmac` is a keyed
-- digest for limits and lookups. The address itself, and the name and
-- workspace name a new person gave, are envelope-encrypted, because the mail
-- and the account need them and nothing else does. They go with the row.
--
-- **State is the timestamps**, as in 0059: pending is every decision column
-- null, approved and not collected is `approved_at` set with `consumed_at`
-- null, and so on.
--
-- **Removed, not kept** (§3.2). Rows are deleted once spent, refused,
-- cancelled or expired. The audit chain keeps the history; nothing reads a
-- spent row. `deleted_at` is carried because every table carries it, and the
-- soft-delete scope keeps working if anything ever sets it.
create table agent_sign_in_requests (
  id uuid primary key,
  -- Null until approval for an existing account, or completion for a new
  -- one. The workspace the token belongs to is decided by the person.
  workspace_id uuid references workspaces (id) on delete cascade,
  -- `sign_in`, or `step_up` for a session that asks for more (T5).
  purpose text not null check (purpose in ('sign_in', 'step_up')),
  -- `mcp`, or `consent_screen` for the OAuth email sign-in (S7).
  origin text not null check (origin in ('mcp', 'consent_screen')),
  -- SHA-256 hex of the 32-byte link secret in the mail. Unique because the
  -- approval page has only the digest to go on.
  link_hash text not null,
  -- SHA-256 hex of what may finish the request.
  holder_hash text not null,
  -- HMAC-SHA256 of the lower-cased, trimmed address, keyed with the auth
  -- secret. Never shown.
  email_hmac text not null,
  -- The envelope: `{ email, name?, workspaceName?, language? }` sealed with a
  -- data key that the root key wraps, as every stored secret is.
  details_ciphertext text not null,
  details_data_key text not null,
  details_key_id text not null,
  -- 10 to 99, in the clear on purpose: it is not a secret, the agent already
  -- shows it, and any digest of a two-digit number is reversed by trying all
  -- ninety (§3.2).
  number smallint not null check (number between 10 and 99),
  -- The third wrong number refuses the request.
  wrong_numbers smallint not null default 0 check (wrong_numbers between 0 and 3),
  -- What the client calls itself. Untrusted text: shown escaped, labelled
  -- "calls itself", and read as nothing.
  client_name text not null,
  -- Exactly what will be granted. The approval takes no scopes, so there is
  -- nothing to widen.
  requested_scopes text[] not null,
  -- Set only when the agent presented an invitation token (S6).
  invite_link_id uuid,
  -- For `consent_screen`: the authorize parameters. None of them is a secret.
  oauth_params jsonb,
  -- For `step_up`: the session to widen. Cascade, because a step-up for a
  -- session that has gone is a step-up for nothing.
  target_session_id uuid references mcp_sessions (id) on delete cascade,
  -- For an existing account, the account approved. Better Auth's ids are text.
  approved_user_id text references users (id) on delete cascade,
  approved_at timestamptz,
  refused_at timestamptz,
  cancelled_at timestamptz,
  -- Set in the same transaction that mints the token, so two polls mint once.
  consumed_at timestamptz,
  -- For the audit row only; never told to the agent.
  refusal text check (
    refusal in (
      'person', 'wrong_number', 'policy', 'second_factor', 'sso', 'suspended',
      -- Refused at completion by `newWorkspacesPerHour` (S3b).
      'workspace_limit'
    )
  ),
  expires_at timestamptz not null,
  -- RFC 8628's `slow_down`, as the device login does it.
  last_polled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table agent_sign_in_requests enable row level security;
alter table agent_sign_in_requests force row level security;

create policy tenant_isolation on agent_sign_in_requests
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    or link_hash = nullif(current_setting('app.agent_request_hash', true), '')
    or holder_hash = nullif(current_setting('app.agent_request_hash', true), '')
  )
  with check (
    -- A request with no workspace may only be written by a caller that names
    -- one of its own secrets, so nobody can insert or edit a row they do not
    -- hold.
    (
      workspace_id is null
      and (
        link_hash = nullif(current_setting('app.agent_request_hash', true), '')
        or holder_hash = nullif(current_setting('app.agent_request_hash', true), '')
      )
    )
    or workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
  );

-- **The purge, and nothing else, through its own key** (§3.2, decided by the
-- owner on 21 December 2026). A scheduled purge holds no secret, so the
-- policy above shows it nothing. This one admits DELETE only, only under
-- `app.agent_request_purge`, and only for a row that was spent, refused,
-- cancelled or expired more than an hour ago, so the key cannot remove a live
-- request whatever the statement says. It grants no read: the purge is a bare
-- `delete` with no WHERE and no RETURNING, which is what keeps the SELECT
-- policies out of it. `app.instance_admin` was not reused because it also
-- opens instance settings and the tenant rows.
create policy agent_request_purge on agent_sign_in_requests
  for delete
  using (
    nullif(current_setting('app.agent_request_purge', true), '') = 'on'
    and (
      consumed_at < now() - interval '1 hour'
      or refused_at < now() - interval '1 hour'
      or cancelled_at < now() - interval '1 hour'
      or expires_at < now() - interval '1 hour'
    )
  );

create unique index agent_sign_in_requests_link_idx
  on agent_sign_in_requests (link_hash);

-- Not unique: one MCP session may hold up to three open requests (§9).
create index agent_sign_in_requests_holder_idx
  on agent_sign_in_requests (holder_hash);

create index agent_sign_in_requests_expires_idx
  on agent_sign_in_requests (expires_at);

-- **A session may now be bound to an agent token rather than a grant** (D13,
-- D14). Until now only an OAuth grant could hold one. Exactly one of the two
-- is set, which every existing row already satisfies: each has a grant and no
-- token. Making a column nullable is additive, so a rolling upgrade's older
-- release still reads every row it wrote.
alter table mcp_sessions alter column grant_id drop not null;

alter table mcp_sessions
  add column api_token_id uuid references api_tokens (id) on delete cascade;

alter table mcp_sessions
  add constraint mcp_sessions_one_binding
  check ((grant_id is null) <> (api_token_id is null));

-- Step-up (D15, T5): what this one session may do beyond its token's scopes,
-- and until when. Null on every row until a person approves a step-up.
alter table mcp_sessions add column step_up_scopes text[];
alter table mcp_sessions add column step_up_until timestamptz;

create index mcp_sessions_token_idx
  on mcp_sessions (workspace_id, api_token_id);

-- **A token may expire for being unused** (D12). Null for every existing
-- token, so none changes meaning; a token minted by an approved sign-in
-- request carries 90. Resolve refuses a token whose
-- `coalesce(last_used_at, created_at)` is older than this many days.
alter table api_tokens
  add column unused_expiry_days smallint check (unused_expiry_days > 0);
