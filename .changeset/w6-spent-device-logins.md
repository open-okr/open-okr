---
"@openokr/core": patch
"@openokr/web": patch
"@openokr/db": patch
---

Device logins that were used, refused or expired more than an hour ago are now removed by an hourly job. Tokens already issued and the audit trail stay. A terminal polling an old code is told to start another login.
