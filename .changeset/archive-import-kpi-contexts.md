---
"@openokr/core": patch
---

A workspace archive taken before 0.10.0 now imports with every KPI visible to its owner and the workspace's members. The import gives each KPI that arrives without an access context its own, with the standard and owner bindings, adds the two missing bindings to a spaceless KPI that arrives with an agent-only context, and moves the KPI's feed rows onto that context. The import report counts them under `kpiAccess`.
