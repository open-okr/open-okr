---
"@openokr/core": minor
"@openokr/web": patch
---

A fresh self-hosted instance can be set up from an AI agent. `account.startSignIn` takes the deployment's setup code on an instance nobody has claimed: no mail is sent, and the first status poll makes the first account and its workspace. A wrong code answers `SETUP_CODE_WRONG` and counts against the caller's sign-in limit. A claimed instance answers that it is already set up. Instance settings are now registry actions, so REST, the command line and an agent can call them as well as the screens: `instance.finishSetup`, `instance.setRegistrationPolicy`, `instance.setEmailVerification`, `instance.rename`, `instance.setLanguage` and `instance.setAgentSignIn`. Only the instance administrator may call them, which is a member with full access in the instance's first workspace. On a managed cloud they are not offered to agents and are refused. Finishing the setup wizard now also requires that administrator. Admin > General gains an Agent sign-in card beside Registration, for the instance administrator.
