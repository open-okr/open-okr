---
"@openokr/core": patch
"@openokr/web": patch
---

The review inbox, the notification list and every signed-in page read the reader's language with fewer database statements. The member's and the workspace's language come back in one statement instead of five, and a page resolves it once per render instead of once per caller. Which language is chosen does not change.
