---
"@openokr/db": patch
"@openokr/core": patch
---

The retired `kpi_shares` table is dropped (migration 0176). KPI shares have lived in access bindings tagged `share` since 0.10.0, and nothing has read the table since 0.11.0.
