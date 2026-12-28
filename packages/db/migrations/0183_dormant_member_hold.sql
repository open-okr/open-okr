-- Holding mail and chat for a member who has stopped
-- (docs/design/agents.md §15, METHOD.md §11, plan 0.12.0 Q9).
--
-- **`dormant` joins the suppression reasons.** A wider check, so a row an
-- older release writes still passes it during a rolling upgrade.
alter table nudges drop constraint nudges_suppressed_reason_check;
alter table nudges add constraint nudges_suppressed_reason_check
  check (suppressed_reason in
    ('dedup', 'quiet_hours', 'snooze', 'disabled', 'ceiling', 'holiday',
     'leave', 'dormant'));

-- The sweep asks for each member's newest activity. The existing indexes are
-- by time and by subject. Plain rather than concurrent: a migration runs in
-- one transaction, and no earlier index here was built any other way.
create index activities_member_idx
  on activities (workspace_id, actor_member_id, at desc)
  where actor_kind = 'human';
