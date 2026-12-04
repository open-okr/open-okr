---
"@openokr/core": patch
"@openokr/db": patch
---

The retired `kpi_shares` table is no longer read. A workspace archive leaves it out, and the personal data export no longer names it. An archive from 0.10.x that still lists the table imports as before. The table stays in the database until 0.12.0 drops it.
