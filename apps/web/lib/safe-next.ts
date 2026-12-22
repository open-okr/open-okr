/**
 * Where sign-in may send a person afterwards: the `next` the proxy puts on
 * `/sign-in` so a shared link still works.
 *
 * The risk is an open redirect, a sign-in link that ends on somebody else's
 * site. A safe value is a path on this instance: exactly one leading `/`,
 * no backslash, no control character, no `..` that climbs back to a second
 * leading `/`, and the same under percent-decoding.
 * Anything else is refused, never repaired, and the caller falls back to its
 * own default.
 */
const MAX_LENGTH = 2048;
const MAX_DECODE_PASSES = 3;
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point
const CONTROL = /[\u0000-\u001f\u007f]/;
/**
 * A `Location` header carries plain ASCII only, and a browser encodes anything
 * else before it sends it, so a raw one was typed by hand.
 */
const BEYOND_ASCII = /[\u0080-\uffff]/;

function plainPath(value: string): boolean {
  if (!value.startsWith("/")) {
    return false;
  }
  // `//host` is a protocol-relative URL. Browsers also read `/\host` as one.
  if (value.startsWith("//") || value.startsWith("/\\")) {
    return false;
  }
  if (value.includes("\\") || CONTROL.test(value)) {
    return false;
  }
  // `/..//host` starts with one `/` and resolves to a path that starts with
  // two, which is a protocol-relative URL to whatever reads it next.
  const base = "http://instance.invalid";
  try {
    const resolved = new URL(value, base);
    return resolved.origin === base && !resolved.pathname.startsWith("//");
  } catch {
    return false;
  }
}

export function safeNextPath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value === "" ||
    value.length > MAX_LENGTH ||
    BEYOND_ASCII.test(value)
  ) {
    return null;
  }
  let candidate = value;
  // An encoded `//host` or `/\host` must be refused too, whatever the number
  // of times it was encoded, so every decoded form is held to the same rule.
  for (let pass = 0; pass <= MAX_DECODE_PASSES; pass++) {
    if (!plainPath(candidate)) {
      return null;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      return null;
    }
    if (decoded === candidate) {
      break;
    }
    candidate = decoded;
    if (pass === MAX_DECODE_PASSES) {
      return null;
    }
  }
  return value;
}
