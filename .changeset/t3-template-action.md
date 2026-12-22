---
"@openokr/core": patch
"@openokr/web": patch
---

Applying a starting template is now a registry action, `workspace.applyStartingTemplate`, so REST, the command line and an agent can do what the welcome wizard does. The wizard calls it. Behaviour in the browser is unchanged.
