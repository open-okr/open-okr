---
"@openokr/web": patch
---

Every sign-in now lands through `/sign-in/continue`, which picks the page to go to on the server and answers with a relative redirect. A sign-in behind a proxy whose internal host differs from the browser's address no longer ends back on the sign-in page.
