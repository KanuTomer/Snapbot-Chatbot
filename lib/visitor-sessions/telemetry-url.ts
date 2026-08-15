/**
 * Retains only a public HTTP(S) page location for visitor telemetry. Query
 * strings and fragments may contain tokens, search terms, or form state and
 * are intentionally never persisted.
 */
export function sanitizeTelemetryUrl(
  value: string | null | undefined
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
