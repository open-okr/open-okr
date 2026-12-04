---
"@openokr/core": patch
---

KPI access is decided one way only: by the KPI's own access context. The 0.10.x fallback that let any member read a KPI with no context of its own is gone. Upgrading runs data change 0038 first, which gives every KPI its context, and an archive import does the same for what it brings. A 0.9.x Helm deployment must be scaled to zero before the upgrade (see the upgrade runbook, "0.10 to 0.11").
