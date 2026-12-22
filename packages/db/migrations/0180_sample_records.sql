-- The sample ledger (docs/design/sample-data-removal.md S1, S2, §4, approved
-- by Agung on 21 December 2026).
--
-- One row for each root the sample company builder created. A row is sample
-- when this ledger names it, because neither a title nor an author can tell a
-- sample row from a real one: every sample row names the person who pressed
-- the button. Only roots are recorded; a key result, a check-in or a KPI
-- reading goes with the root it hangs from.
--
-- `load_id` groups the roots of one load, so loading the sample again after
-- removing it is a second load (S14). `removed_at` is set when
-- `workspace.removeSample` soft-deletes the roots, and the ledger row stays
-- so the audit row's counts can be traced back to ids. `deleted_at` is the
-- repository's soft delete, unused by the removal itself.
--
-- `subject_id` names a row in the table its `subject_type` names. It has no
-- foreign key because it names nine tables, as `activities.subject_id` does.
--
-- Forward-only and safe for a rolling upgrade: a new table the previous
-- release names nowhere. The tenant policy ships with it.
create table sample_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  load_id uuid not null,
  subject_type text not null check (subject_type in (
    'member',
    'space',
    'cycle',
    'goal',
    'kpi_category',
    'kpi_tree',
    'kpi',
    'session',
    'workflow_issue',
    'workflow_priority'
  )),
  subject_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  deleted_at timestamptz
);

-- A root is recorded once. A second load creates new rows with new ids, so
-- this never stops a reload.
create unique index sample_records_subject_idx
  on sample_records (workspace_id, subject_type, subject_id);

-- Settings, General asks "does this workspace hold a sample not yet removed"
-- on every visit.
create index sample_records_open_idx
  on sample_records (workspace_id, removed_at);

alter table sample_records enable row level security;
alter table sample_records force row level security;

create policy sample_records_tenant on sample_records
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
