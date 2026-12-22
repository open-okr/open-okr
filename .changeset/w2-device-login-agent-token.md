---
"@openokr/db": minor
"@openokr/core": minor
"@openokr/web": minor
"@openokr/cli": minor
"@openokr/ui": minor
---

`okr login --url <instance> --mcp` now gets an agent token for `okr mcp` from the same browser approval as the script token, so nobody copies one by hand. The approval page names each kind of token being asked for, and the audit row names them too. A plain `okr login`, and every older `okr`, still receives a script token alone (migration 0179).
