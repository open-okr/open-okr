---
"@openokr/web": patch
---

Security: minimatch, which the spreadsheet export's zip library brings in, is held at 11.0.8 or later, past two published advisories. No instance was exposed: the advisories concern matching file patterns, and the export only adds files it names itself.
