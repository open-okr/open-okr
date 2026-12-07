---
"@openokr/core": patch
---

The cycle screen's phase 6 no longer shows a mid-cycle calibration recorded before 0.2.0. `workflow.read` answers `calibration: null`, and the key goes in 0.12.0. A workspace archive leaves the retired `cycle_calibrations` table out. A person's own data export still includes the calibration notes they wrote.
