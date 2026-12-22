---
"@openokr/web": patch
---

The scheduler skips a frozen or read-only workspace for the jobs that write, instead of counting them as failed on every tick. The failure log line names the workspace id, not its slug.
