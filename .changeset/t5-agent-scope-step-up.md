---
"@openokr/core": minor
"@openokr/web": minor
---

An agent signed in with an agent token can ask for more scope for a while. A session bound to an agent token that calls a tool above its scopes is told which scope it lacks and to call `account.startSignIn` with the wider scopes. The person gets a mail at the account's own address and approves on the same page as a sign-in. That one session then holds the approved scopes for `auth.agentSignIn.stepUpMinutes` (60 by default); the token itself never changes. Such a session also lists the tools it would need to ask for, each description beginning "Needs your approval first.". An OAuth grant calling a tool above its scopes now gets HTTP 403 with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…"`, so a hosted client asks again. Admin, Agent connections shows "May delete until HH:MM" on an agent token whose session stepped up, and ending the connection ends it. `account.startSignIn` no longer requires `email` in its schema; signing in still needs it.
