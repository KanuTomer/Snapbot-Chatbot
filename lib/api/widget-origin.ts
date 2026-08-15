import {
  approvedWidgetOriginMatches,
  normalizeApprovedWidgetOrigin,
} from "@/lib/widget/approved-origins";

const HTTP_PROTOCOLS = new Set(["http:", "https:"]);

export interface WidgetOriginEnvironment {
  [key: string]: string | undefined;
  NEXT_PUBLIC_APP_URL?: string;
  NGROK_DEV_ORIGIN?: string;
  WIDGET_ALLOWED_ORIGINS?: string;
}

function originCandidates(env: WidgetOriginEnvironment): string[] {
  return [
    env.NEXT_PUBLIC_APP_URL,
    env.NGROK_DEV_ORIGIN,
    ...(env.WIDGET_ALLOWED_ORIGINS?.split(",") ?? []),
  ].filter((value): value is string => Boolean(value?.trim()));
}

/**
 * Normalizes an absolute browser origin and rejects non-web schemes, credentials,
 * paths, query strings, and fragments.
 */
export function normalizeWidgetOrigin(value: string | null | undefined): string | null {
  if (!value) return null;

  const candidate = value.trim();
  if (!candidate || candidate === "null") return null;

  try {
    const url = new URL(candidate);
    if (!HTTP_PROTOCOLS.has(url.protocol)) return null;
    if (url.username || url.password) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    // NGROK_DEV_ORIGIN was historically allowed to be a bare hostname.
    try {
      const url = new URL(`https://${candidate}`);
      if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
        return null;
      }
      return url.origin;
    } catch {
      return null;
    }
  }
}

export function getApprovedWidgetOrigins(
  env: WidgetOriginEnvironment = process.env,
): ReadonlySet<string> {
  const approved = new Set<string>();
  for (const candidate of originCandidates(env)) {
    const origin = normalizeApprovedWidgetOrigin(candidate);
    if (origin) approved.add(origin);
  }
  return approved;
}

export function isApprovedWidgetOrigin(
  origin: string | null | undefined,
  approvedOrigins?: Iterable<string>,
): boolean {
  const normalized = origin?.includes("://")
    ? normalizeApprovedWidgetOrigin(origin)
    : normalizeWidgetOrigin(origin);
  if (!normalized) return false;

  // Never turn a syntactically valid Origin into an implicit allowlist entry.
  // Callers that do not yet know the organization policy must omit CORS rather
  // than reflect the request Origin. The per-organization database policy is
  // still the authorization authority; this guard only controls browser
  // transport exposure.
  if (!approvedOrigins) return false;

  for (const approved of approvedOrigins) {
    if (approvedWidgetOriginMatches(normalized, approved)) return true;
  }
  return false;
}

/**
 * Requests without Origin are non-browser/server-to-server calls and remain
 * supported. Browser requests must come from an explicitly approved origin.
 */
export function isWidgetRequestOriginApproved(
  request: Request,
  approvedOrigins?: Iterable<string>,
): boolean {
  const origin = request.headers.get("origin");
  return origin === null || isApprovedWidgetOrigin(origin, approvedOrigins);
}

export function approvedOriginForRequest(
  request: Request,
  approvedOrigins?: Iterable<string>,
): string | null {
  const origin = request.headers.get("origin");
  return isApprovedWidgetOrigin(origin, approvedOrigins)
    ? normalizeApprovedWidgetOrigin(origin ?? "")
    : null;
}

export function requestWidgetOrigin(request: Request): string | null {
  const value = request.headers.get("origin");
  if (value === null) return null;
  return normalizeApprovedWidgetOrigin(value);
}
