import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import { widgetCorsPreflightResponse } from "@/lib/api/cors";
import {
  resolveWidgetCorsOrigins,
  WIDGET_CORS_ORGANIZATION_QUERY,
} from "@/lib/api/widget-cors-policy";

const organizationId = "11111111-1111-4111-8111-111111111111";

function request(origin: string, organization = organizationId): Request {
  return new Request(
    `https://api.example/api/widget/chat?${WIDGET_CORS_ORGANIZATION_QUERY}=${organization}`,
    {
      method: "OPTIONS",
      headers: { Origin: origin },
    },
  );
}

describe("per-organization widget CORS policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("NGROK_DEV_ORIGIN", "");
    vi.stubEnv("WIDGET_ALLOWED_ORIGINS", "");
    mocks.createAdminClient.mockReturnValue({ from: mocks.from });
    mocks.from.mockReturnValue({ select: mocks.select });
    mocks.select.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockReturnValue({ maybeSingle: mocks.maybeSingle });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("allows a preflight only for the requested organization's approved origin", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        approved_origins: [
          "https://customer.example",
          "https://*.customer-preview.example",
        ],
      },
      error: null,
    });

    const allowedRequest = request("https://customer.example");
    const origins = await resolveWidgetCorsOrigins(allowedRequest);
    const allowed = widgetCorsPreflightResponse(allowedRequest, origins);
    const rejectedRequest = request("https://attacker.example");
    const rejected = widgetCorsPreflightResponse(rejectedRequest, origins);

    expect([...origins]).toEqual([
      "https://customer.example",
      "https://*.customer-preview.example",
    ]);
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://customer.example",
    );
    expect(rejected.status).toBe(403);
    expect(rejected.headers.has("Access-Control-Allow-Origin")).toBe(false);
    expect(mocks.eq).toHaveBeenCalledWith("organization_id", organizationId);
  });

  it("fails closed when an explicit organization policy cannot be loaded", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: null,
      error: { message: "database unavailable" },
    });

    const deniedRequest = request("https://customer.example");
    const origins = await resolveWidgetCorsOrigins(deniedRequest);
    const response = widgetCorsPreflightResponse(deniedRequest, origins);

    expect(origins.size).toBe(0);
    expect(response.status).toBe(403);
    expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
  });

  it("uses an explicit deployment allowlist only for legacy embeds without widgetOrg", async () => {
    vi.stubEnv("WIDGET_ALLOWED_ORIGINS", "https://legacy.example");
    const legacyRequest = new Request("https://api.example/api/widget/config", {
      method: "OPTIONS",
      headers: { Origin: "https://legacy.example" },
    });

    const origins = await resolveWidgetCorsOrigins(legacyRequest);
    const response = widgetCorsPreflightResponse(legacyRequest, origins);

    expect([...origins]).toEqual(["https://legacy.example"]);
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://legacy.example",
    );
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });
});
