import { NextResponse } from "next/server";
import { pathAfterSignIn } from "../deletion-actions";

/**
 * Where SSO and social sign-ins return. Applies a language picked on the
 * sign-in page, then goes where any other sign-in goes.
 */
export async function GET(request: Request) {
  const next = new URL(request.url).searchParams.get("next");
  const path = await pathAfterSignIn(next);
  return NextResponse.redirect(new URL(path, request.url));
}
