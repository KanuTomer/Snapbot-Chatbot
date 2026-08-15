import {
  approvedOriginForRequest,
  isWidgetRequestOriginApproved,
} from "@/lib/api/widget-origin";

const WIDGET_CORS_BASE_HEADERS = {
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, X-Org-Id, X-Widget-Key, X-Widget-Session",
  "Access-Control-Expose-Headers":
    "X-Request-Id, X-Chat-Stream, X-Chat-Cache, X-Chat-Timing, Server-Timing, Retry-After",
};

export function widgetCorsHeadersForRequest(
  request?: Request,
  approvedOrigins?: Iterable<string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    ...WIDGET_CORS_BASE_HEADERS,
    Vary: "Origin",
  };
  const approvedOrigin = request
    ? approvedOriginForRequest(request, approvedOrigins)
    : null;
  if (approvedOrigin) headers["Access-Control-Allow-Origin"] = approvedOrigin;
  return headers;
}

export function widgetCorsResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
  request?: Request,
  approvedOrigins?: Iterable<string>,
): Response {
  return Response.json(body, {
    status,
    headers: {
      ...widgetCorsHeadersForRequest(request, approvedOrigins),
      ...extraHeaders,
    },
  });
}

export function widgetCorsPreflightResponse(
  request?: Request,
  approvedOrigins?: Iterable<string>,
): Response {
  if (request && !isWidgetRequestOriginApproved(request, approvedOrigins)) {
    return new Response(null, {
      status: 403,
      headers: widgetCorsHeadersForRequest(request, approvedOrigins),
    });
  }

  return new Response(null, {
    status: 204,
    headers: widgetCorsHeadersForRequest(request, approvedOrigins),
  });
}
