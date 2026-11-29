/** This machine's own addresses, as `URL` writes their host. */
const isLoopback = (host: string): boolean =>
  host === "localhost" ||
  host === "[::1]" ||
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);

/**
 * A web address this instance will call: whole, with a host, and on http or
 * https (guided-inputs §4.11). `secure` takes https only, which is what an
 * OpenID provider's endpoints must be: OAuth 2.0 requires TLS for the
 * authorisation and token endpoints (RFC 6749 §3.1 and §3.2).
 *
 * **Except on this machine.** Plain http to localhost never leaves the
 * host, so TLS protects nothing there, which is the same reason OAuth lets a
 * loopback redirect address be http (RFC 8252 §8.3). It keeps an identity
 * provider being tried out locally, a Keycloak on http://localhost:8080,
 * usable.
 *
 * Read with `new URL` rather than a pattern, because that is the parser the
 * call itself is made with, so an address accepted here is one it can reach.
 */
export function isWebUrl(
  value: string,
  options: { readonly secure?: boolean } = {},
): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hostname === "") {
    return false;
  }
  if (url.protocol === "https:") {
    return true;
  }
  return (
    url.protocol === "http:" && (!options.secure || isLoopback(url.hostname))
  );
}

/**
 * A base URL with its trailing slashes removed, without a regular expression.
 *
 * **The regular expression is the reason this function exists.** An anchored
 * `\/+$` replace is a polynomial denial of service to CodeQL: the `+` is
 * retried from every slash, so the work grows with the square of the length
 * and a URL made mostly of slashes stalls whatever carries it. The pattern
 * came back twice because there was nowhere the code that needed it could
 * import this from: first in the OAuth code, then in the FlowyTeam connect
 * code and two screens. It lives here because this package is the one the
 * browser and the server both reach, and `packages/core` re-exports it.
 * `packages/adapters` may not import this package, so its drivers keep the
 * same loop in `src/urls.ts`. A test in this package fails when the replace
 * appears in any source file again.
 *
 * The loop is linear, and 47 is the character code for `/`.
 */
export function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}
