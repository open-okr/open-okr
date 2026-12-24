---
"@openokr/core": patch
"@openokr/web": patch
---

An instance stops recording sweeps that did nothing: notification digest drains, blob sweeps, channel log sweeps and agent tool call sweeps. Reopening a check-in draft records nothing either. Rows already written stay.
