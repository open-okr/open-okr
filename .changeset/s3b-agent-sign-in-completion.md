---
"@openokr/core": minor
---

An approved agent sign-in now completes on the agent's next poll: the account is made through Better Auth (verified, with no password given), its workspace is made by the same sign-up hook the web uses, and an agent token is minted for a year that stops working after 90 days unused. A token minted before this release never expires for being unused.
