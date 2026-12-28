---
"@openokr/core": patch
"@openokr/web": patch
---

A scheduled Champion or Coach run that did nothing no longer records a run, activity, audit or outbox row. Contract change: `agents.runChampion` and `agents.runCoach` answer `runId: null` for such a run.
