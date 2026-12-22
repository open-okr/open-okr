---
"@openokr/core": patch
"@openokr/web": patch
---

The activity feed no longer shows housekeeping. Notification digest drains, blob sweeps, channel log sweeps and agent runs the system started stay out of the feed and send no live refresh to open feeds. A scheduled run that reminded somebody, made a proposal or found something still updates the review count and an open OKR tree. A run somebody started by hand still appears. Rows already written disappear from the feed too, because the filter is on the read.
