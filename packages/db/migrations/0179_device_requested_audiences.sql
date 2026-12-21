-- The device login can mint an agent token too (docs/design/agent-stdio.md §6,
-- plan 0.12.0 W2).
--
-- A request names the token audiences its approval mints: `rest` for the `okr`
-- command line, `mcp` for a desktop agent through `okr mcp`. The poll mints one
-- token per entry, read from this row and never from the poll's own body, so a
-- poll cannot ask for more than the person saw on the approval screen.
--
-- Additive only. The default makes every existing row and every request from an
-- `okr` before 0.12 mean `rest` alone, which is what they get today. A 0.11 pod
-- ignores the column and mints `rest` only, so a rolling upgrade loses nothing.
-- The row-level security policies from 0059 cover the new column unchanged.
alter table device_authorisations
  add column requested_audiences text[] not null default '{rest}';

alter table device_authorisations
  add constraint device_authorisations_requested_audiences_check
  check (
    cardinality(requested_audiences) > 0
    and requested_audiences <@ array['rest', 'mcp']::text[]
  );
