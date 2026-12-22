---
"@openokr/core": minor
"@openokr/db": minor
"@openokr/web": minor
---

The sample company can be removed. A workspace that loaded it from the setup wizard sees a Sample company card on Admin, General, with a preview of what goes, what people wrote on sample rows that goes with it, and what is kept. Removing it soft-deletes the sample people, spaces, goals, KPIs and sessions in one step and writes one audit row. Real goals are kept, and so is a sample space that holds a real goal, KPI, task, initiative or session; a pointer they held to a sample row is cleared or passed to the person removing it. Migration 0180 adds the sample ledger, and a data change records the sample in workspaces that loaded it before this release, from their audit trail.
