import {
  widgetCorsPreflightResponse,
  widgetCorsResponse,
} from "@/lib/api/cors";
import { isOrgAnalyticsEnabled } from "@/lib/analytics/org-switch";
import { getClientIp } from "@/lib/api/client-ip";
import { authorizeWidgetRequest } from "@/lib/api/widget-auth";
import { resolveWidgetCorsOrigins } from "@/lib/api/widget-cors-policy";
import { isWidgetGeoIpEnabled } from "@/lib/visitor-sessions/geoip/feature-flag";
import { resolveVisitorGeo } from "@/lib/visitor-sessions/geoip/lookup";
import { isWidgetVisitorSessionsEnabled } from "@/lib/visitor-sessions/feature-flag";
import { upsertVisitorGeo } from "@/lib/visitor-sessions/upsert-visitor-geo";
import { visitorVisitSchema } from "@/lib/validations/visitor-visit";

export async function OPTIONS(request: Request) {
  return widgetCorsPreflightResponse(request, await resolveWidgetCorsOrigins(request));
}

export async function POST(request: Request) {
  let approvedOrigins: Iterable<string> | undefined;
  const respond = (body: unknown, status = 200) =>
    widgetCorsResponse(body, status, undefined, request, approvedOrigins);

  try {
    const orgId = request.headers.get("X-Org-Id");
    const widgetKey = request.headers.get("X-Widget-Key");

    if (!orgId || !widgetKey) {
      return respond(
        { error: "X-Org-Id and X-Widget-Key headers are required" },
        400
      );
    }

    const authorization = await authorizeWidgetRequest(request, orgId, widgetKey);
    if (!authorization.allowed) {
      return respond(
        { error: authorization.reason === "invalid_widget" ? "Invalid widget credentials" : "Origin is not approved" },
        authorization.reason === "invalid_widget" ? 401 : 403
      );
    }
    approvedOrigins = [authorization.origin];

    // Visit counts and geo are analytics; the widget treats `skipped` as no data.
    if (!isWidgetVisitorSessionsEnabled() || !(await isOrgAnalyticsEnabled(orgId))) {
      return respond({ skipped: true });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return respond({ error: "Invalid JSON body" }, 400);
    }

    const parsed = visitorVisitSchema.safeParse(body);
    if (!parsed.success) {
      return respond(
        { error: "Invalid visit payload", details: parsed.error.flatten() },
        400
      );
    }

    const rawIp = getClientIp(request);
    const clientIp = rawIp === "unknown" ? null : rawIp;
    const geoEnabled = isWidgetGeoIpEnabled();

    let ip: string | null = clientIp;
    let geo = null;
    if (geoEnabled) {
      const resolved = await resolveVisitorGeo(clientIp);
      ip = resolved.ip ?? clientIp;
      geo = resolved.geo;
    }

    const result = await upsertVisitorGeo({
      organizationId: orgId,
      anonymousCookie: parsed.data.anonymousCookie,
      ip: geoEnabled ? ip : null,
      geo: geoEnabled ? geo : null,
    });

    if (!result) {
      return respond({ skipped: true });
    }

    return respond({
      visitorId: result.visitorId,
      visitCount: result.visitCount,
      isReturning: result.isReturning,
    });
  } catch (error) {
    console.error("[visitor-visit] unexpected error", error);
    return respond({ skipped: true });
  }
}
