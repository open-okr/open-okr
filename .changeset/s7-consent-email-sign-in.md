---
"@openokr/core": minor
"@openokr/web": minor
---

The OAuth consent screen signs a visitor in by email. At `/oauth/authorize` with nobody signed in, "Continue with your email" asks only for an address: the approval mail's link and the number the waiting page shows approve the request, and the waiting page then sends the browser to the client's redirect with an authorisation code. No password is typed and no browser session is created. "Sign in with a password instead" stays below it, and an instance that cannot send mail, or that takes no sign-ins from agents, sends the visitor to sign in as before. A sign-up that waits for its confirmation mail now returns to the page it started from once the address is confirmed.
