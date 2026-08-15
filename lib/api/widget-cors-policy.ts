import { createAdminClient } from "@/lib/supabase/admin";
import {
  getApprovedWidgetOrigins,
  requestWidgetOrigin,
} from "@/lib/api/widget-origin";
import { normalizeApprovedWidgetOrigin } from "@/lib/widget/approved-origins";

export const WIDGET_CORS_ORGANIZATION_QUERY = "widgetOrg";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function organizationIdFromCorsRequest(request: Request): string | null {
  const organizationId = new URL(request.url).searchParams.get(
    WIDGET_CORS_ORGANIZATION_QUERY,
  );
  return organizationId && UUID_PATTERN.test(organizationId)
    ? organizationId
    : null;
}

function normalizedOrigins(values: unknown): ReadonlySet<string> {
  if (!Array.isArray(values)) return new Set();

  const origins = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const normalized = normalizeApprovedWidgetOrigin(value);
    if (normalized) origins.add(normalized);
  }
  return origins;
}

/**
 * Resolves the origin policy used for a browser preflight.
 *
 * CORS preflights do not include custom-header values, so the widget adds its
 * already-public organization UUID as `?widgetOrg=...`. The widget key is
 * intentionally never placed in the URL. Actual API calls independently
 * verify both the key and the same per-organization origin policy.
 */
export async function resolveWidgetCorsOrigins(
  request: Request,
): Promise<ReadonlySet<string>> {
  if (!requestWidgetOrigin(request)) return new Set();

  const organizationId = organizationIdFromCorsRequest(request);
  if (!organizationId) {
    // Keep older embeds working only when an operator supplied an explicit,
    // deployment-level allowlist. This is a safe subset, never a reflection.
    return getApprovedWidgetOrigins();
  }

  try {
    const { data, error } = await createAdminClient()
      .from("widget_settings")
      .select("approved_origins")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (error) return new Set();
    return normalizedOrigins(
      (data as { approved_origins?: unknown } | null)?.approved_origins,
    );
  } catch {
    // A failed policy lookup must fail closed. Do not fall back to a broad
    // origin set for a request that explicitly named an organization.
    return new Set();
  }
}
