"use server";

import { deletionJustCancelled } from "@openokr/core";
import { headers } from "next/headers";
import { applyChosenLanguage } from "../../../lib/apply-chosen-language";
import { getAuth, getPool } from "../../../lib/auth";
import { safeNextPath } from "../../../lib/safe-next";

/**
 * Where a sign-in lands (docs/design/account-deletion.md §3.2, plan 0.8.0
 * Y7): Your account, saying the account is kept, when this sign-in just
 * cancelled a deletion the person had asked for; home otherwise.
 *
 * The cancellation itself happened inside the sign-in, in the session hook,
 * so this only reads what became of the request.
 *
 * `next` is where the person was going when the proxy sent them to sign in
 * (docs/design/account-self-service.md, "Where sign-in returns"). It is
 * checked again here, because a server action takes whatever the browser
 * sends. A deletion just kept wins over it: that notice is shown once.
 */
export async function pathAfterSignIn(next?: string | null): Promise<string> {
  const target = safeNextPath(next) ?? "/";
  const session = await getAuth()
    .api.getSession({ headers: await headers() })
    .catch(() => null);
  if (!session) {
    return target;
  }
  await applyChosenLanguage();
  const kept = await deletionJustCancelled(getPool(), session.user.id).catch(
    () => false,
  );
  return kept ? "/account?deletion=kept" : target;
}
