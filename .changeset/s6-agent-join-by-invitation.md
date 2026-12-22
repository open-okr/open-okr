---
"@openokr/db": minor
"@openokr/core": patch
"@openokr/web": patch
---

An invited person can join from their own AI agent with only their email address. When an agent starts a sign-in for an address with an open personal invitation, the mail asks to join the inviting workspace, and on approval the invitation is accepted as it is on the web. A full workspace refuses the join and tells both the invited person and the inviter by mail. An agent may also pass the invitation's own token to `account.startSignIn`, which joins without a mail when the address has no account yet; an address that has one approves from its mail. An approval holds for the invitation it named and ends when that invitation is revoked. The invitation mail now says how to join from an agent. Migration 0181 adds the address lookup and a new refusal value.
