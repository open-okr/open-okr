import type { ReactNode } from "react";
import { AppShellLayout } from "../../lib/app-shell.tsx";
import { currentSession } from "../../lib/session";

/**
 * The application shell around this segment (UIUX-PLAN §4, P6-G24b).
 *
 * **Moved out of the pages so an error boundary can render inside it.** Every
 * page under here used to render `AppShellLayout` itself, which put the
 * segment's `error.tsx` *outside* the shell: a failed read replaced the
 * sidebar, the topbar and the navigation along with the panel that failed, and
 * a reader had no way back except the browser's own history. Next renders a
 * segment's error boundary inside that segment's layout, so the shell has to
 * be the layout for the boundary to sit within it. `admin/layout.tsx` has
 * done it this way since P2-T08 and is the shape this follows.
 *
 * **Nobody signed in gets no shell** (plan 0.12.0 S7). The consent screen
 * offers a visitor the email sign-in, and its waiting page is theirs too;
 * both draw the signed-out card, as sign-in does. The shell needs a member.
 */
export default async function SegmentLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  if (!(await currentSession())) {
    return <>{children}</>;
  }
  return <AppShellLayout>{children}</AppShellLayout>;
}
