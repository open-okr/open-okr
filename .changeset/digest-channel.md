---
"@openokr/core": patch
"@openokr/web": patch
---

Grouped notifications go by the channel each person chose. They always went by mail. "In the product only" now sends nothing, and Slack, Teams, Telegram and WhatsApp receive the list there. A chat account that cannot be reached falls back to the person's main channel and then to mail, and so does WhatsApp outside its 24-hour window.
