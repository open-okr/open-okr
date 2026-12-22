-- An invited person joins from their own agent with only their address
-- (docs/design/agent-sign-up.md §11, plan 0.12.0 S6, approved by Agung on
-- 21 December 2026).
--
-- **Another pre-tenant key, and a narrow one.** An agent sign-in starts from
-- an address and nothing else, so the request service has to ask whether an
-- open personal invitation exists for it. Under the tenant floor that question
-- answers nothing: `invite_links` admits a row for its own workspace, or for
-- the digest of a token the caller already holds (migration 0075), and the
-- agent holds neither. `app.invite_email` names one lower-cased address, and
-- the policy below admits the `invite_links` rows that are a personal
-- invitation to exactly that address and can still be accepted: not revoked,
-- not used, not expired, not deleted. A shared workspace link names no address
-- and is never admitted.
--
-- **The address, not a digest of it.** `invite_links.email` already holds the
-- address in the clear, so a keyed hash beside it would protect nothing, and
-- it would need `BETTER_AUTH_SECRET` in every writer of this table and go
-- stale whenever that secret rotated. The setting lives for one transaction
-- (`set_config(..., true)`, which is SET LOCAL), set by `withInviteEmail` in
-- packages/db and by nothing else.
--
-- **Only when no workspace is scoped**, the rule migration 0104 follows:
-- inside a tenant transaction the tenant policy is the whole truth. SELECT
-- only, so it opens a read and never a write.
--
-- **The refusal a full workspace records.** S6 refuses a join when the
-- inviting workspace has no seat left, so `agent_sign_in_requests.refusal`
-- takes one more value, `workspace_full`. Widening a check refuses nothing the
-- previous release writes.
--
-- Additive and forward-only. The previous release never sets the key, so the
-- policy admits nothing for it and changes none of its reads.

create policy invite_links_open_personal_by_address on invite_links
  for select
  using (
    nullif(current_setting('app.workspace_id', true), '') is null
    and deleted_at is null
    and mode = 'personal'
    and revoked_at is null
    and member_id is null
    and (expires_at is null or expires_at > now())
    and lower(email) = nullif(current_setting('app.invite_email', true), '')
  );

create index invite_links_open_personal_email_idx
  on invite_links (lower(email))
  where mode = 'personal' and deleted_at is null and revoked_at is null
    and member_id is null;

alter table agent_sign_in_requests
  drop constraint agent_sign_in_requests_refusal_check;

alter table agent_sign_in_requests
  add constraint agent_sign_in_requests_refusal_check check (
    refusal in (
      'person', 'wrong_number', 'policy', 'second_factor', 'sso', 'suspended',
      'workspace_limit',
      -- Refused at completion because the inviting workspace is full (S6).
      'workspace_full'
    )
  );
