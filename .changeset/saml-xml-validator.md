---
"@openokr/web": patch
---

Security: the XML library the SAML sign-in uses moves to fast-xml-parser 5.12.1. Before it, a crafted SAML response sent to the sign-in endpoint of an instance with a SAML connection could keep the server busy for a long time, because the library checked its attributes in quadratic time (advisory for fast-xml-parser 5.12.0 and earlier). Instances without a SAML connection were not exposed.
