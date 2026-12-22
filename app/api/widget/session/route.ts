import {
  widgetCorsPreflightResponse,
  widgetCorsResponse,
} from "@/lib/api/cors";
import { isOrgAnalyticsEnabled } from "@/lib/analytics/org-switch";
import { getClientIp } from "@/lib/api/client-ip";
import { authorizeWidgetRequest } from "@/lib/api/widget-auth";
import { resolveWidgetCorsOrigins } from "@/lib/api/widget-cors-policy";
import {
  issueWidgetSessionToken,
  widgetSessionTtlSeconds,
} from "@/lib/api/widget-session-token";
import { createOrTouchSession } from "@/lib/visitor-sessions/create-session";
import { isWidgetVisitorSessionsEnabled } from "@/lib/visitor-sessions/feature-flag";
import { isWidgetGeoIpEnabled } from "@/lib/visitor-sessions/geoip/feature-flag";
import { resolveVisitorGeo } from "@/lib/visitor-sessions/geoip/lookup";
import { visitorSessionSchema } from "@/lib/validations/visitor-session";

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

    if (!isWidgetVisitorSessionsEnabled()) {
      return respond({ skipped: true });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return respond({ error: "Invalid JSON body" }, 400);
    }

    const parsed = visitorSessionSchema.safeParse(body);
    if (!parsed.success) {
      return respond(
        { error: "Invalid session payload", details: parsed.error.flatten() },
        400
      );
    }

    let ip: string | null = null;
    let geo = null;
    // The session itself is needed for chat; only the geo lookup is analytics.
    if (isWidgetGeoIpEnabled() && (await isOrgAnalyticsEnabled(orgId))) {
      const rawIp = getClientIp(request);
      const clientIp = rawIp === "unknown" ? null : rawIp;
      const resolved = await resolveVisitorGeo(clientIp);
      ip = resolved.ip ?? clientIp;
      geo = resolved.geo;
    }

    const result = await createOrTouchSession(orgId, parsed.data, { ip, geo });
    if (!result) {
      return respond({ error: "Failed to create session" }, 500);
    }

    const sessionToken = issueWidgetSessionToken({
      organizationId: orgId,
      visitorId: result.visitorId,
      sessionId: result.sessionId,
      origin: authorization.origin,
      widgetKeyVersion: authorization.widgetKeyVersion,
    });
    const sessionTokenExpiresAt = new Date(
      Date.now() + widgetSessionTtlSeconds * 1000
    ).toISOString();

    return respond({
      visitorId: result.visitorId,
      sessionId: result.sessionId,
      sessionToken,
      sessionTokenExpiresAt,
      isReturning: result.isReturning,
      visitCount: result.visitCount,
    });
  } catch (error) {
    console.error("[visitor-sessions] unexpected error", error);
    return respond({ error: "Session tracking unavailable" }, 500);
  }
}
