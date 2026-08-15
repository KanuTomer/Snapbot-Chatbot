import { describe, expect, it } from "vitest";

import {
  approvedOriginForRequest,
  getApprovedWidgetOrigins,
  isApprovedWidgetOrigin,
  isWidgetRequestOriginApproved,
  normalizeWidgetOrigin,
} from "@/lib/api/widget-origin";
import {
  widgetCorsHeadersForRequest,
  widgetCorsPreflightResponse,
} from "@/lib/api/cors";

describe("widget origin policy", () => {
  it("normalizes exact web origins and rejects paths or unsafe schemes", () => {
    expect(normalizeWidgetOrigin("https://Example.com:443")).toBe("https://example.com");
    expect(normalizeWidgetOrigin("preview.ngrok-free.dev")).toBe(
      "https://preview.ngrok-free.dev",
    );
    expect(normalizeWidgetOrigin("https://example.com/embed")).toBeNull();
    expect(normalizeWidgetOrigin("javascript:alert(1)")).toBeNull();
    expect(normalizeWidgetOrigin("null")).toBeNull();
  });

  it("builds an exact allowlist from configuration", () => {
    const origins = getApprovedWidgetOrigins({
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      NGROK_DEV_ORIGIN: undefined,
      WIDGET_ALLOWED_ORIGINS: "https://customer.example, https://preview.example",
    });
    expect([...origins]).toEqual([
      "http://localhost:3000",
      "https://customer.example",
      "https://preview.example",
    ]);
    expect(isApprovedWidgetOrigin("https://customer.example", origins)).toBe(true);
    expect(isApprovedWidgetOrigin("https://attacker.example", origins)).toBe(false);
  });

  it("echoes only an approved request origin and varies caches by Origin", () => {
    const approved = ["https://customer.example"];
    const request = new Request("https://api.example/api/widget/session", {
      headers: { Origin: "https://customer.example" },
    });
    const headers = widgetCorsHeadersForRequest(request, approved);

    expect(headers["Access-Control-Allow-Origin"]).toBe("https://customer.example");
    expect(headers.Vary).toBe("Origin");
    expect(headers["Access-Control-Allow-Headers"]).toContain("X-Widget-Session");
    expect(approvedOriginForRequest(request, approved)).toBe("https://customer.example");
  });

  it("fails closed instead of reflecting an arbitrary safe Origin without a policy", () => {
    const request = new Request("https://api.example/api/widget/session", {
      headers: { Origin: "https://attacker.example" },
    });
    const headers = widgetCorsHeadersForRequest(request);

    expect(isApprovedWidgetOrigin("https://attacker.example")).toBe(false);
    expect(isWidgetRequestOriginApproved(request)).toBe(false);
    expect(headers.hasOwnProperty("Access-Control-Allow-Origin")).toBe(false);
    expect(widgetCorsPreflightResponse(request).status).toBe(403);
  });

  it("rejects a disallowed browser preflight but permits origin-less clients", () => {
    const approved = ["https://customer.example"];
    const disallowed = new Request("https://api.example/api/widget/session", {
      headers: { Origin: "https://attacker.example" },
    });
    expect(isWidgetRequestOriginApproved(disallowed, approved)).toBe(false);
    expect(widgetCorsPreflightResponse(disallowed, approved).status).toBe(403);

    const serverClient = new Request("https://api.example/api/widget/session");
    expect(isWidgetRequestOriginApproved(serverClient, approved)).toBe(true);
    expect(widgetCorsPreflightResponse(serverClient, approved).status).toBe(204);
  });
});
