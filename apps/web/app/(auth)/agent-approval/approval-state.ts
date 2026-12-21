/**
 * What a decision on the approval page reports back (S-52, plan 0.12.0 S4).
 *
 * Its own module because `actions.ts` carries `"use server"` and such a module
 * may only export async functions. The action answers a kind and the form
 * turns it into a sentence, so the action needs no catalogue and a test can
 * read the outcome directly.
 */
export type ApprovalResult =
  | { readonly kind: "idle" }
  | {
      readonly kind:
        | "approved"
        | "refused"
        | "expired"
        | "used"
        | "limited"
        | "invalid_number"
        | "choose_workspace"
        | "failed";
    }
  | { readonly kind: "wrong_number"; readonly triesLeft: number }
  | {
      readonly kind: "blocked";
      readonly reason: "second_factor" | "sso" | "other";
    };

export const NOTHING_DECIDED: ApprovalResult = { kind: "idle" };

/** The outcomes after which the form is gone and only a sentence remains. */
export function isFinal(result: ApprovalResult): boolean {
  return (
    result.kind === "approved" ||
    result.kind === "refused" ||
    result.kind === "expired" ||
    result.kind === "used" ||
    result.kind === "blocked"
  );
}
