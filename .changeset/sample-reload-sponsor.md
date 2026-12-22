---
"@openokr/core": patch
---

Loading the sample company again after removing it no longer fails with "The sponsor must be an active person". The loader now finds the person running it by their account instead of taking the first row of the directory, which could be an agent.
