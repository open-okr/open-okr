---
"@openokr/web": patch
---

Security: cross-spawn, which the agent protocol library brings in, moves to 7.1.2, past three published advisories. No instance was exposed: the advisories concern starting programs on Windows, and OpenOKR never starts a program through this library.
