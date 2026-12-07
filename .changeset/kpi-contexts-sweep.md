---
"@openokr/db": minor
---

Every KPI must now have its own access context. Migration 0175 runs data change 0038 first, which gives any KPI still without one its context and bindings and moves the feed rows 0.10 wrote on the workspace context, then refuses the upgrade while a KPI still has none. 0038 also does the work 0037 skipped on an instance whose data changes run as the table owner rather than a superuser.

Upgrade note: from 0.10 a rolling upgrade is safe. From 0.9, stop the old pods before upgrading (Compose does this already; on Helm scale the deployments to 0 first). See the upgrade runbook, "0.10 to 0.11".
