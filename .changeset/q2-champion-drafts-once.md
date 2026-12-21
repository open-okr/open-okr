---
"@openokr/core": patch
"@openokr/web": patch
---

The Champion drafts a check-in once for each due date. Before, an objective that stayed overdue made one paid model call every hour and discarded the result. A pending draft is reused, and a draft somebody dismissed is not drafted again for that due date.
