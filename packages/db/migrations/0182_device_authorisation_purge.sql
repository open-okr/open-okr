-- Removing spent device logins (docs/design/agent-stdio.md §7, plan 0.12.0 W6).
--
-- Nothing deleted a `device_authorisations` row, and a caller with no account
-- can add one. The only policy needs a workspace or one of the row's codes, so
-- a scheduled purge, which holds neither, saw nothing.
--
-- **The purge, and nothing else, through its own key**, as
-- `agent_request_purge` does in 0178. DELETE only, and only for a row consumed,
-- denied or expired more than an hour ago, so the key cannot remove a live
-- request whatever the statement says. It grants no read: the purge is a bare
-- `delete` with no WHERE and no RETURNING.
create policy device_authorisation_purge on device_authorisations
  for delete
  using (
    nullif(current_setting('app.device_authorisation_purge', true), '') = 'on'
    and (
      consumed_at < now() - interval '1 hour'
      or denied_at < now() - interval '1 hour'
      or expires_at < now() - interval '1 hour'
    )
  );

-- The purge scans by age.
create index device_authorisations_expires_idx
  on device_authorisations (expires_at);
