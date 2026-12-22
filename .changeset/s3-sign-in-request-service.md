---
"@openokr/core": minor
---

The request service behind signing up and signing in from an AI agent: start, status, cancel and the approval decision, with the mail through the outbox, the instance audit rows, and twelve new instance settings under `auth.agentSignIn` with working defaults (on, a 15-minute link, 5 starts per caller an hour, 3 open per address and per session, 20 new workspaces an hour). Nothing calls it yet; the approval page and the agent endpoint come next. A scheduled job removes finished requests every hour.
