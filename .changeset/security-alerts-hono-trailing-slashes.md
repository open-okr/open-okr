---
"@openokr/web": patch
"@openokr/core": patch
"@openokr/adapters": patch
"@openokr/formats": patch
---

Security: the web framework the agent protocol library brings in moves to hono 4.13.23 and @hono/node-server 2.1.11, past seven published advisories. An address made mostly of slashes no longer slows the OKRI.io connect step, the agent setup line or the import drivers, because trailing slashes are now trimmed in linear time everywhere.
