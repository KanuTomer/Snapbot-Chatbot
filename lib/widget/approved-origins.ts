const WILDCARD_ORIGIN = /^(https):\/\/\*\.([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?$/i;

export function normalizeApprovedWidgetOrigin(value: string): string | null {
  const candidate = value.trim().toLowerCase();
  if (!candidate) return null;

  const wildcard = candidate.match(WILDCARD_ORIGIN);
  if (wildcard) {
    const hostname = wildcard[2];
    const port = wildcard[3];
    if (!hostname.includes(".") || hostname.includes("..")) return null;
    if (port && Number(port) > 65535) return null;
    return `https://*.${hostname}${port ? `:${Number(port)}` : ""}`;
  }
  if (candidate.includes("*")) return null;

  try {
    const url = new URL(candidate);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return null;
    }
    const localDevelopment =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]";
    if (url.protocol !== "https:" && !(localDevelopment && url.protocol === "http:")) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function normalizeApprovedWidgetOrigins(values: string[]): string[] {
  const output = new Set<string>();
  for (const value of values) {
    const normalized = normalizeApprovedWidgetOrigin(value);
    if (normalized) output.add(normalized);
  }
  return [...output];
}

/** Keeps the records whose origin is still covered by an approved address. */
export function filterSeenToApproved<T extends { origin: string }>(
  rows: T[],
  approvedPatterns: string[]
): T[] {
  return rows.filter((row) =>
    approvedPatterns.some((pattern) => approvedWidgetOriginMatches(row.origin, pattern))
  );
}

export function approvedWidgetOriginMatches(
  requestOrigin: string,
  approvedPattern: string
): boolean {
  const request = normalizeApprovedWidgetOrigin(requestOrigin);
  const pattern = normalizeApprovedWidgetOrigin(approvedPattern);
  if (!request || !pattern) return false;
  if (!pattern.includes("*.")) return request === pattern;

  const wildcard = pattern.match(WILDCARD_ORIGIN);
  if (!wildcard) return false;
  const requestUrl = new URL(request);
  const suffix = wildcard[2];
  const expectedPort = wildcard[3] ? String(Number(wildcard[3])) : "";
  return (
    requestUrl.protocol === "https:" &&
    requestUrl.port === expectedPort &&
    requestUrl.hostname !== suffix &&
    requestUrl.hostname.endsWith(`.${suffix}`)
  );
}
