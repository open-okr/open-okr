---
"@openokr/core": patch
"@openokr/web": patch
---

An OAuth grant without the `destructive` scope that calls a write tool whose nested action is destructive, such as `proposals.apply` on a proposal that deletes a goal, now gets HTTP 403 `insufficient_scope` with the `WWW-Authenticate` challenge, the same answer as a direct destructive call, so the client asks the person again. Nothing of the call is committed. Agent tokens keep their tool error.
