-- Every live KPI has its own access context from 0.11.0 on (plan 0.11.0 K9,
-- docs/design/kpi-access.md §4.1.4, approved by Agung on 4 December 2026).
--
-- 0.10.0 gave every KPI a context (migration 0172, data change 0037) and
-- kept a fallback for a KPI that had none, because a 0.9.x pod could still
-- write one during the rolling upgrade. 0.11.0 removes that fallback, so a
-- KPI with no context would be shown to nobody, its owner included. This
-- migration changes no schema. It makes sure the sweep has run, and refuses
-- the upgrade while a KPI is still without a context.
--
-- **The migrator runs 0038 first** when this instance never ran it, because
-- this file declares that it needs it (the line below). 0038 repeats 0037's
-- steps for any KPI that arrived after 0037 finished, and moves the
-- activities 0.10.x wrote on the workspace context onto the KPI's own.
--
-- openokr:requires-data-change: 0038_kpi_contexts_sweep
--
-- **The guard is a backstop**, as 0165's is, and should never fire on a
-- supported upgrade path: it counts live KPIs with no live `kpi` context,
-- which can only exist if one arrived after 0038 finished. That happens when
-- a 0.9.x deployment is rolled straight to 0.11.0 with old pods still
-- serving, which docs/runbooks/upgrade.md forbids. The count lifts FORCE ROW
-- LEVEL SECURITY on the two tables for this transaction only, so the owner
-- sees every workspace's rows whatever role runs the migration: a guard that
-- counted under the tenant floor would see nothing. FORCE is restored before
-- the transaction ends, and a refusal rolls the lift back with everything
-- else.
do $$
declare
  n bigint;
begin
  alter table kpis no force row level security;
  alter table access_contexts no force row level security;

  select count(*) into n
    from kpis k
   where k.deleted_at is null
     and not exists (
       select 1 from access_contexts c
        where c.workspace_id = k.workspace_id
          and c.resource_type = 'kpi'
          and c.resource_id = k.id
          and c.deleted_at is null
     );

  alter table kpis force row level security;
  alter table access_contexts force row level security;

  if n > 0 then
    raise exception using message = format(
      '%s KPI(s) still have no access context, so nothing was changed. Data change 0038_kpi_contexts_sweep is recorded as complete, so it will not run again by itself. Remove its ledger row (delete from _data_changes where name = ''0038_kpi_contexts_sweep'') and start again: the migrator then runs it before this migration. Or run pnpm db:change after removing the row (docs/runbooks/upgrade.md, 0.10 to 0.11).',
      n);
  end if;
end $$;
