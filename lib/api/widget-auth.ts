import { createAdminClient } from "@/lib/supabase/admin";
import { requestWidgetOrigin } from "@/lib/api/widget-origin";
import { approvedWidgetOriginMatches } from "@/lib/widget/approved-origins";

export async function verifyWidgetKey(
  orgId: string,
  widgetKey: string
): Promise<boolean> {
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("verify_widget_key", {
    p_organization_id: orgId,
    p_widget_key: widgetKey,
  });

  if (error) return false;

  return data === true;
}

export type WidgetRequestAuthorization =
  | { allowed: true; widgetKeyVersion: number; origin: string }
  | { allowed: false; reason: "invalid_widget" | "origin_not_allowed" };

/** Authorizes non-chat widget bootstrap calls against the per-org allowlist. */
export async function authorizeWidgetRequest(
  request: Request,
  orgId: string,
  widgetKey: string
): Promise<WidgetRequestAuthorization> {
  const origin = requestWidgetOrigin(request);
  if (!origin) return { allowed: false, reason: "origin_not_allowed" };

  const admin = createAdminClient();
  const [valid, settingsResult, organizationResult] = await Promise.all([
    verifyWidgetKey(orgId, widgetKey),
    admin.from("widget_settings").select("*").eq("organization_id", orgId).maybeSingle(),
    admin.from("organizations").select("*").eq("id", orgId).maybeSingle(),
  ]);
  if (!valid) return { allowed: false, reason: "invalid_widget" };

  const settings = settingsResult.data as { approved_origins?: string[] } | null;
  const approvedOrigins = Array.isArray(settings?.approved_origins)
    ? settings.approved_origins
    : [];
  if (!approvedOrigins.some((value) => approvedWidgetOriginMatches(origin, value))) {
    return { allowed: false, reason: "origin_not_allowed" };
  }

  const organization = organizationResult.data as {
    widget_key_version?: number;
  } | null;
  return {
    allowed: true,
    origin,
    widgetKeyVersion: Number(organization?.widget_key_version ?? 1),
  };
}
