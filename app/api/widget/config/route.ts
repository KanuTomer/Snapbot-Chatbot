import { buildPublicWidgetConfig } from "@/lib/widget/config";
import {
  widgetCorsPreflightResponse,
  widgetCorsResponse,
} from "@/lib/api/cors";
import { authorizeWidgetRequest } from "@/lib/api/widget-auth";
import { resolveWidgetCorsOrigins } from "@/lib/api/widget-cors-policy";

export async function OPTIONS(request: Request) {
  return widgetCorsPreflightResponse(request, await resolveWidgetCorsOrigins(request));
}

export async function GET(request: Request) {
  const cors = { approvedOrigins: undefined as Iterable<string> | undefined };
  const respond = (body: unknown, status = 200) =>
    widgetCorsResponse(body, status, undefined, request, cors.approvedOrigins);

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
  cors.approvedOrigins = [authorization.origin];

  const prefersDark = request.headers
    .get("Sec-CH-Prefers-Color-Scheme")
    ?.includes("dark");

  const config = await buildPublicWidgetConfig(
    orgId,
    widgetKey,
    prefersDark ?? false
  );

  if (!config) {
    return respond({ error: "Failed to load widget config" }, 500);
  }

  return respond(config);
}
