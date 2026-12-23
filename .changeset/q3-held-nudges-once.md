---
"@openokr/core": patch
"@openokr/web": patch
---

A held reminder is recorded once. Before, a member past the weekly ceiling gained a held row and an inbox item on every hourly run. Now there is one row in each deduplication window, more only when the escalation step rises, and no second inbox item while an unread one for the same subject exists.
