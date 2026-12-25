const BASE = "http://internal.invalid";

/**
 * Validates a `next` redirect target taken from a URL. Returns a same-origin
 * path or the fallback.
 *
 * The value is resolved the way a browser resolves it, instead of checking
 * prefixes: browsers read "/\\evil.com" and "/<tab>/evil.com" as
 * "//evil.com", an absolute URL to another host.
 */
export function safeNextPath(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  // Backslashes and control characters never occur in our own links.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  const path = `${url.pathname}${url.search}${url.hash}`;
  // "/.//evil.com" stays on our origin but normalizes to "//evil.com".
  return path.startsWith("//") ? fallback : path;
}
