/**
 * A base URL with its trailing slashes removed, without a regular expression.
 *
 * The same loop as `withoutTrailingSlashes` in `@openokr/formats`, which this
 * package may not import (TECHNICAL-PLAN §1: adapters depends on `config`
 * only). An anchored `\/+$` replace is quadratic in the number of slashes,
 * CodeQL `js/polynomial-redos`, and a driver's base URL is an administrator's
 * setting. 47 is the character code for `/`.
 */
export function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}
