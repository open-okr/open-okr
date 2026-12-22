---
"@openokr/db": minor
"@openokr/core": minor
"@openokr/web": minor
"@openokr/ui": patch
---

The retired `cycle_calibrations` table is dropped (migration 0177). `workflow.read` no longer returns the `calibration` key, which has been `null` since 0.11.0. The person export no longer lists calibration notes, and phase 6 of the cycle screen no longer has a branch for a recorded calibration.
