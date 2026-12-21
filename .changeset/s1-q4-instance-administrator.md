---
"@openokr/core": patch
"@openokr/web": patch
---

On a self-hosted instance, only a member with full access in the instance's first workspace may change instance-wide settings on Admin > General: the instance name, the default language, the registration policy, email confirmation and the update check. Until now the owner of any workspace could, which on an instance open to sign-ups meant anybody who signed up. Other workspace owners no longer see the instance group on that page, and the actions answer them not-found. A managed cloud is unchanged: its operator decides these settings.
