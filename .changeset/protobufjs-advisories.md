---
"@openokr/web": patch
---

Security: protobufjs, which Google's AI library brings in, moves to 7.6.6, past two published advisories. No instance was exposed: that library loads protobufjs only for its local token counter, which OpenOKR never imports. The Google driver sends and reads JSON over HTTPS, so no model output ever reaches protobufjs.
