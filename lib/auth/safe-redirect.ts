/**
 * Returns `value` only when it is a same-origin path such as `/dashboard`.
 * Rejects protocol-relative (`//host`), backslash (`/\host`) and absolute
 * URLs, and anything that would change the host when appended to an origin
 * (for example `@evil.com`).
 */
export function safeRelativePath(
  value: unknown,
  fallback = "/dashboard"
): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  try {
    const base = "http://snapbot.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
