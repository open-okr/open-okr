---
"@openokr/core": minor
"@openokr/web": minor
---

An AI agent that holds only a person's email address can now sign them in at `/api/mcp?signin=email`. With no token, that address answers `initialize`, `ping`, the lists and three tools, `account.startSignIn`, `account.signInStatus` and `account.cancelSignIn`; every other request is refused with the same 401 as before. Once the person approves from the mail, the same session works with no `Authorization` header, through the agent token the sign-in minted, and is refused as soon as that token is revoked or the session sits idle for `auth.agentSignIn.sessionIdleHours`. Plain `/api/mcp` still refuses every request without a token, and its 401 now names the sign-in address. An agent token's `initialize` now opens a recorded session too, with the client's name and version, and session ids are signed so one the server did not issue is refused.
