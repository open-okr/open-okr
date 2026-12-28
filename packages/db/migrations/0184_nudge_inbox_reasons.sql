-- 0.12.0 H4, docs/design/agents.md section 17. A nudge's inbox item says which
-- kind of reminder it is. Every one of them was written as `check_in`, so
-- session, blocker and KPI reminders sat under the check-in filter.
--
-- Widened only. Rows already written are left as they are, and the previous
-- release never writes either new value. `subscriptions` is widened too so the
-- one reason enum in the schema matches both tables; nothing writes a
-- subscription with these reasons.
alter table notifications
drop constraint if exists notifications_reason_check;

alter table notifications
add constraint notifications_reason_check check (
  reason in (
    'invited',
    'joined',
    'mentioned',
    'role',
    'review',
    'check_in',
    'support_request',
    'support_ended',
    'connection_ended',
    'self_deleted',
    'session',
    'reminder'
  )
);

alter table subscriptions
drop constraint if exists subscriptions_reason_check;

alter table subscriptions
add constraint subscriptions_reason_check check (
  reason in (
    'invited',
    'joined',
    'mentioned',
    'role',
    'review',
    'check_in',
    'support_request',
    'support_ended',
    'connection_ended',
    'self_deleted',
    'session',
    'reminder'
  )
);
