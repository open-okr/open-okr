---
"@openokr/core": patch
"@openokr/web": patch
---

The activity feed no longer shows housekeeping. Notification digest drains, blob sweeps, channel log sweeps and agent runs the system started stay out of the feed and send no live refresh to open feeds. A run somebody started by hand still appears. Rows already written disappear from the feed too, because the filter is on the read.
