---
"@openokr/core": patch
"@openokr/web": patch
"@openokr/db": patch
---

An upgrade marks older duplicate reminders in the inbox as read, keeping the newest one unread for each person, subject and kind of rule. Nothing is deleted. Mentions, comments and snoozed items are left as they are.
