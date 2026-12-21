import { loadEnv } from "@openokr/config";
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * The first gate in front of protected routes, plus the security response
 * headers every response carries (TECHNICAL-PLAN §8.2, P2-T09).
 *
 * Next 16 renamed this file convention from `middleware` to `proxy`; the
 * behaviour is the same.
 *
 * The session check only looks for a cookie, which is a cheap redirect for
 * the common signed-out case, not an authorisation decision: proxy code runs
 * before rendering and must not depend on the database. The page itself
 * still calls `requireSession`, which validates the session for real. A
 * forged cookie gets past here and is refused there.
 *
 * Every response carries a strict content security policy with a fresh nonce,
 * plus transport, frame and referrer policy. Nonce CSP needs every page
 * dynamically rendered, which every page under this proxy already is:
 * `requireSession`/`requireWorkspace` call `headers()`, a dynamic API, before
 * anything else.
 *
 * Three directives differ in development, each for a stated reason on
 * `buildContentSecurityPolicy` below: `'unsafe-eval'` is added because React
 * needs `eval` to reconstruct server error stacks and neither React nor Next
 * uses it in production, and `style-src` accepts inline styles the dev bundler
 * injects. Development also omits `upgrade-insecure-requests` so assets can
 * load on plain HTTP dev hosts.
 */
const PUBLIC_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/backup-code",
  // Where a sign-up's confirmation link lands (plan 0.8.0 S2). Better Auth
  // signs nobody in when it confirms an address, so the visitor has no
  // session, and this page is what tells them it worked.
  "/email-confirmed",
  "/api/auth",
  // The first-run wizard runs before anybody has an account, so it cannot sit
  // behind a session. Its own layout refuses once the instance is configured,
  // which is a database question and therefore not one this file can ask.
  "/setup",
  // **An invitation is a credential, and the visitor holding one has no
  // account yet** (P6-G06b). Gating `/join` behind a cookie sent every invitee
  // to sign in, which is the one thing they cannot do. The token in the
  // address is what authorises the page, and the page refuses an invalid one
  // with the same sentence for every reason rather than saying which.
  //
  // Found by the end-to-end spec on its first run: the invitee landed on the
  // sign-in page, which is exactly the dead end this whole task existed to
  // remove.
  "/join",
  // The container health check has no session and must answer while the
  // instance is still starting.
  "/api/health",
  // **Two surfaces that authenticate themselves, and must not be gated by a
  // cookie (P5-T07a).** A cookie is not the only credential this product
  // accepts, and this list was written when it was.
  //
  // The versioned REST surface resolves a bearer token and refuses without
  // one. A redirect here would answer every API call with the sign-in page at
  // status 200, which is what an HTTP client sees as success.
  "/api/v1",
  // The inbound channel webhooks verify a provider signature or shared secret
  // over the raw bytes before reading them at all. Slack and Telegram send no
  // cookie, so before this line every inbound message was answered with a 307
  // to /sign-in and nothing the channel layer does could ever have run in a
  // deployed instance. The unit tests call the handler directly and could not
  // see it; found while writing this task's first end-to-end request.
  "/api/channels",
  // Signed by the payment provider rather than sent by a person, so there is no
  // session to ask for. The route verifies the signature before anything else.
  "/api/billing/webhook",
  // The token endpoint of the authorisation server (P5-T08a). A client
  // redeeming a code has no session by definition: getting one is the point of
  // the exchange. The consent screen at /oauth/authorize is not a prefix
  // here; see SIGNED_OUT_PAGES below.
  "/api/mcp/token",
  // Registration is open by design (RFC 7591, P5-T08b): registering grants
  // nothing, and every authority still comes from the consent screen.
  "/api/mcp/register",
  // **The agent endpoint itself (P5-T09b).** It resolves an access token on
  // every request and refuses without one, carrying the challenge that says
  // where to get one. A redirect here would answer every tool call with the
  // sign-in page at status 200, which is what an HTTP client reads as success:
  // the same defect that hid behind this list until P5-T07a, when every inbound
  // channel webhook turned out to be answered with a 307.
  //
  // A prefix, so anything added under `/api/mcp` inherits it. Everything there
  // authenticates itself, and a path that did not would have to say so by
  // living somewhere else.
  "/api/mcp",
  // **The SCIM surface, and the fourth time this list has been the defect**
  // (P8-T08a). An identity provider sends a bearer token and no cookie, so
  // every request it made was answered with a 307 to the sign-in page, which
  // an HTTP client reads as success at status 200. The two comments above
  // say exactly this about the REST surface and the channel webhooks, and
  // P8-T08 shipped a third surface without adding its line.
  //
  // It authenticates itself: `resolveSCIMToken` refuses without a live token
  // and the route answers 401 in SCIM's own error shape. Found by this task's
  // first end-to-end request, the same way the channel webhooks were.
  "/api/scim",
  // **Two unauthenticated reads the sign-in page makes before anybody has a
  // session**, which is the fifth time this list has been the defect and the
  // first time it was found by reading rather than by a failed request.
  //
  // `/api/sso-providers` has been fetched by the sign-in page since P8-T07
  // and has never been on this list, so on a deployed instance every request
  // for it was answered with a 307 to the sign-in page. The page catches the
  // failure and renders no buttons, which is exactly why nobody noticed: an
  // instance with single sign-on configured showed no way to use it and no
  // error either.
  //
  // `/api/demo-personas` is the same shape (P8-T13c) and would have had the
  // same defect. Neither returns anything a visitor could not be told; the
  // provider list is ids and display names, and the persona list is only
  // populated when the deployment says it is a demo.
  "/api/sso-providers",
  "/api/demo-personas",
  // **The public status surface, the sixth time** (completeness review H-26).
  // P8-T06c designed `/api/status` for an uptime monitor, unauthenticated, and
  // its first acceptance criterion is an unauthenticated GET. It was never
  // added here, so every monitor received a 307 to the sign-in page, which
  // reads as success at status 200 and reports a healthy instance whatever
  // state it is in. Found by the first end-to-end request that asked it
  // anything. It says three component states and a time, by design.
  "/api/status",
  // The metrics a scraper reads (docs/design/metrics-scrape-token.md D5, plan
  // 0.7.0 B3). Prometheus sends a bearer token and no cookie, so every scrape
  // was sent to the sign-in page before the route ran. The route decides, and
  // answers not-found without a valid token or a session with full access.
  "/api/metrics",
  // A browser's error report (docs/design/error-reporting.md D17, plan 0.7.0
  // E3). The route answers 204 to everybody and acts only on a session, so a
  // redirect here would be the one answer that told a caller anything.
  "/api/client-errors",
  // The OAuth client metadata document FlowyTeam fetches to identify this
  // instance (docs/design/flowyteam-connect.md §4.4). FlowyTeam has no session
  // here, and the document holds only the instance's own address.
  "/api/imports/flowyteam/client",
  // The discovery documents are what a client reads *before* it has anything
  // to authenticate with. Gating them behind a session would mean no client
  // could ever find the endpoints it needs to get one.
  "/.well-known",
  // The agent setup instructions (docs/design/agent-setup-prompt.md §9.2).
  // The agent that fetches them has no session, and they hold the endpoint
  // and the instance's name, both public already.
  "/agent-setup/",
  // **The agent approval page, S-52** (docs/design/agent-sign-up.md §8). The
  // person opening it from a mail has no session, and may have no account
  // yet: the link's secret is the credential, and the page signs nobody in.
  "/agent-approval",
];

/**
 * **Exact paths a visitor nobody signed in may open** (plan 0.12.0 S7).
 *
 * The consent screen offers "Continue with your email" to a visitor, so it
 * renders signed out and decides there: it validates the request first and
 * sends the visitor to sign in itself when it has nothing to offer. Its
 * waiting page and that page's poll are the visitor's too; the poll's only
 * credential is the holder cookie the start set. Exact, not a prefix, so the
 * decision handler at `/oauth/authorize/decide` stays behind the gate.
 */
const SIGNED_OUT_PAGES = new Set([
  "/oauth/authorize",
  "/oauth/authorize/email",
  "/oauth/authorize/email/status",
]);

/**
 * Pages whose address carries a secret in its query (S-52). No referrer, so
 * the link never leaves in a header; no store, so a shared machine's cache
 * keeps no copy; no index, in case a link is ever posted somewhere.
 */
const SECRET_IN_ADDRESS = ["/agent-approval"];

// Signed-out pages need the public CSS and pre-sliced web fonts.
const WEB_FONT_ASSET =
  /^\/fonts\/noto-sans-(?:arabic|sc)\/(?:fonts\.css|noto-sans-(?:arabic-arabic|sc-\d+)-wght-normal\.woff2)$/;

/**
 * The one route whose form must be allowed to submit somewhere else
 * (screen S-40, P5-T08c).
 *
 * **Chromium enforces `form-action` across redirects, and that is the whole
 * problem.** The consent form posts to this instance and the answer is a 303 to
 * an address the *client* owns. With a bare `form-action 'self'` the browser
 * blocks that navigation silently: no console error a person would find, no
 * failed request, just a page that does not move. It cost an end-to-end run to
 * find, and the screenshot of a consent screen sitting there after a click is
 * what it looks like from the outside.
 *
 * **Widening this authorises nothing.** The address is added to a header that
 * decides where a browser may navigate; whether a code is *issued* to it is
 * decided on the server, against the addresses the client registered, and an
 * unregistered one is refused before the person is shown a button. So the
 * header follows the request rather than the allow-list, and the allow-list
 * stays the only thing that grants anything.
 *
 * Only the origin is added, never the path or the query: a source expression
 * has no use for either, and putting one there would be putting a client's own
 * string into a security header.
 */
function formActionFor(request: NextRequest): string {
  if (request.nextUrl.pathname !== "/oauth/authorize") {
    return "'self'";
  }
  const offered = request.nextUrl.searchParams.get("redirect_uri") ?? "";
  if (offered === "") {
    return "'self'";
  }
  try {
    const url = new URL(offered);
    // A custom scheme has no meaningful origin, so the scheme itself is the
    // source. That is how a native application receives its answer.
    const source =
      url.protocol === "http:" || url.protocol === "https:"
        ? url.origin
        : url.protocol;
    // Nothing but an origin or a scheme reaches the header, so a crafted
    // redirect cannot inject a directive.
    return /^[a-z][a-z0-9+.-]*:(\/\/[a-z0-9.:[\]-]+)?$/i.test(source)
      ? `'self' ${source}`
      : "'self'";
  } catch {
    return "'self'";
  }
}

/**
 * The policy every page is served under.
 *
 * **`style-src-attr 'unsafe-inline'`, in production too** (completeness
 * review H-15). A progress bar's width is an inline `style` attribute, and
 * `style-src` with a nonce and no `unsafe-inline` refuses every attribute,
 * because an attribute cannot carry a nonce. So on every server-rendered page
 * a bar at 0% drew at 100%: the browser dropped the width and the element
 * filled its track. Development allowed `unsafe-inline` for the bundler, which
 * is why nobody saw it. This allows attributes only; a `<style>` element still
 * needs the nonce, and an attribute has no selectors to read a page with.
 */
function buildContentSecurityPolicy(request?: NextRequest): {
  nonce: string;
  header: string;
} {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const formAction = request ? formActionFor(request) : "'self'";
  // The configured public origin keeps this decision the same behind a TLS
  // terminator and for requests carrying caller-supplied forwarding headers.
  const upgradeInsecureRequests =
    !isDev && new URL(loadEnv().BETTER_AUTH_URL).protocol !== "http:";

  const cspHeader = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""};
    style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`};
    style-src-attr 'unsafe-inline';
    img-src 'self' blob: data:;
    font-src 'self';
    object-src 'none';
    base-uri 'self';
    form-action ${formAction};
    frame-ancestors 'none';${upgradeInsecureRequests ? "\n    upgrade-insecure-requests;" : ""}
  `;
  return { nonce, header: cspHeader.replace(/\s{2,}/g, " ").trim() };
}

function applySecurityHeaders(
  response: NextResponse,
  contentSecurityPolicy: string,
): NextResponse {
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  // CSP's own `frame-ancestors 'none'` already refuses framing in a
  // CSP-aware browser; this is the pre-CSP fallback for one that only reads
  // the older header.
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Harmless without HTTPS (browsers ignore it over plain HTTP); a reverse
  // proxy in front of the app cannot add this on the app's behalf without
  // knowing the app intends every response to opt in.
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains",
  );
  return response;
}

/** `NextResponse.next()`, carrying the nonce forward on the request too —
 * that is what lets a server component read it back via `headers()` for its
 * own inline scripts, and what Next parses off the response CSP header to
 * nonce its own framework and page scripts automatically. */
function next(request: NextRequest): NextResponse {
  const { nonce, header } = buildContentSecurityPolicy(request);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // The path, forwarded the same way, so the shell can mark the navigation item
  // the reader is actually on. A server component has no `usePathname`, and
  // making the whole sidebar a client component to learn one string would send
  // the navigation to the browser for no other reason.
  requestHeaders.set("x-openokr-path", request.nextUrl.pathname);
  requestHeaders.set("Content-Security-Policy", header);

  const response = applySecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    header,
  );
  if (
    SECRET_IN_ADDRESS.some((prefix) =>
      request.nextUrl.pathname.startsWith(prefix),
    )
  ) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    WEB_FONT_ASSET.test(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    SIGNED_OUT_PAGES.has(pathname)
  ) {
    return next(request);
  }

  if (getSessionCookie(request)) {
    return next(request);
  }

  const signIn = new URL("/sign-in", request.url);
  // Where to return to once they are in, so a shared link still works.
  signIn.searchParams.set("next", `${pathname}${search}`);
  const { header } = buildContentSecurityPolicy();
  return applySecurityHeaders(NextResponse.redirect(signIn), header);
}

export const config = {
  // Everything except Next's own assets and the tab icons. The icons are
  // asked for by the sign-in page too, before there is a session to check
  // (completeness review L-09).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
