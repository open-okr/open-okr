/**
 * The body of an error Better Auth threw, or `undefined` when it is not one.
 *
 * Read by shape, not by `instanceof APIError`: a production build can hold
 * two copies of the class (the bundler splits `better-auth/api` into more than
 * one chunk), and then an `APIError` thrown by `auth.api` is not an instance
 * of the class this module imported. That rethrew a wrong password as a
 * server error on the account page in CI (21 December 2026).
 */
export function apiErrorBody(
  error: unknown,
):
  | { readonly code?: unknown; readonly retryAfterSeconds?: unknown }
  | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "APIError"
  ) {
    const body = (error as { body?: unknown }).body;
    return typeof body === "object" && body !== null
      ? (body as { code?: unknown; retryAfterSeconds?: unknown })
      : undefined;
  }
  return undefined;
}
