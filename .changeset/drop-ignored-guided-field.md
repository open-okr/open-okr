---
"@openokr/core": patch
"@openokr/web": patch
---

The `guided` field is gone from the documented input of `goals.create` and `goals.addKeyResult` (REST, command line and agent tools). It had been accepted and ignored since 0.2.0. A client that still sends it is not refused.
