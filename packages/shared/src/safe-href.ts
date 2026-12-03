// Whitespace, control characters, backslashes, quotes and angle brackets are never
// valid in a link we render.
// eslint-disable-next-line no-control-regex
const UNSAFE_HREF_CHARS = /[\s\u0000-\u001f\u007f\\"'<>]/;

/** Same-site path: "/eventos", "/a?b=1#c" — never "//host". */
export function isSafeRelativePath(value: string): boolean {
  return (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !UNSAFE_HREF_CHARS.test(value)
  );
}

/** Absolute http(s) URL with a host. */
export function isSafeAbsoluteUrl(value: string): boolean {
  if (UNSAFE_HREF_CHARS.test(value)) return false;
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Link we are willing to render: a same-site path or an absolute http(s) URL.
 * Rejects javascript:, data:, vbscript:, mailto:, "//host", quotes and control chars.
 */
export function isSafeHref(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return false;
  return isSafeRelativePath(value) || isSafeAbsoluteUrl(value);
}
