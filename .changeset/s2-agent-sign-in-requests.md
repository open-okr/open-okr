---
"@openokr/db": minor
"@openokr/core": patch
---

Migration 0178 adds the record an AI agent's sign-in request lives in, `agent_sign_in_requests`, with its row-level security policy. An MCP session may now be bound to an agent token instead of an OAuth grant, and a token may expire after a number of days unused. Every existing session and token keeps its meaning.
