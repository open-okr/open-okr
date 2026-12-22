import { pathAfterSignIn } from "../deletion-actions";

/**
 * Where every sign-in lands: password, code, passkey, SSO and social. Applies
 * a language picked on the sign-in page, notices a deletion just cancelled,
 * checks `next`, then goes there.
 *
 * The redirect carries a relative `Location`. `pathAfterSignIn` only returns
 * a path on this instance, and a relative location is resolved by the browser
 * against the address it is on. An absolute one built from `request.url`
 * names the host the server was bound to, which behind a proxy or in the
 * standalone server can differ from the browser's, and the session cookie
 * would not follow it.
 */
export async function GET(request: Request) {
  const next = new URL(request.url).searchParams.get("next");
  const path = await pathAfterSignIn(next);
  return new Response(null, { status: 307, headers: { location: path } });
}
