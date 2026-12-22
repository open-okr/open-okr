---
"@openokr/core": minor
---

An agent can read the plan and hand over the payment address. `billing.summary`, `billing.startCheckout`, `billing.openPortal` and `billing.buyCredits` are on the agent surface, in the `setup` toolset. They return only the address of a page the payment provider hosts, so a call spends nothing. Changing a plan stays off the surface.
