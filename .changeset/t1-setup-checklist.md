---
"@openokr/core": minor
"@openokr/adapters": minor
---

An agent connected to a new workspace is told what to do first. A new read tool, `workspace.setupChecklist`, lists what is left to set up (name and time zone, rhythm, cycle, first objective, first key result, first check-in, a second person, and the plan on a cloud) with the tool that does each step. It stores nothing. The agent server can also send an `instructions` string at `initialize`, built from the tools the connection is offered.
