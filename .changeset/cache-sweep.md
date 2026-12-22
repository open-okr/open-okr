---
"@openokr/adapters": patch
"@openokr/web": patch
---

Expired cache rows are deleted every hour. They were skipped on every read and never removed, so the rate limit counters of every address that ever called stayed in the database.
