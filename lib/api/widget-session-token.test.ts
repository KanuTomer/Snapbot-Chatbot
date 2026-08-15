import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  issueWidgetSessionToken,
  verifyWidgetSessionRequest,
  verifyWidgetSessionToken,
  widgetSessionTtlSeconds,
} from "@/lib/api/widget-session-token";

const ORGANIZATION_ID = "11111111-1111-4111-8111-111111111111";
const VISITOR_ID = "22222222-2222-4222-8222-222222222222";
const SESSION_ID = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-08-13T12:00:00.000Z");

describe("widget session tokens", () => {
  beforeEach(() => {
    vi.stubEnv("ENCRYPTION_SECRET", "a-strong-test-secret-that-is-at-least-thirty-two-characters-long");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function issue() {
    return issueWidgetSessionToken({
      organizationId: ORGANIZATION_ID,
      visitorId: VISITOR_ID,
      sessionId: SESSION_ID,
      origin: "https://customer.example",
      widgetKeyVersion: 3,
      now: NOW,
    });
  }

  it("issues an origin-bound token that expires after exactly 60 minutes", () => {
    const result = verifyWidgetSessionToken(issue(), {
      organizationId: ORGANIZATION_ID,
      origin: "https://customer.example",
      now: new Date(NOW.getTime() + 10_000),
    });

    expect(result.status).toBe("valid");
    if (result.status === "valid") {
      expect(result.claims.visitorId).toBe(VISITOR_ID);
      expect(result.claims.sessionId).toBe(SESSION_ID);
      expect(result.claims.widgetKeyVersion).toBe(3);
      expect(result.claims.expiresAt - result.claims.issuedAt).toBe(widgetSessionTtlSeconds);
    }
  });

  it("detects tampering, expiry, and organization/origin replay", () => {
    const token = issue();
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
    expect(verifyWidgetSessionToken(tampered, { now: NOW }).status).toBe(
      "invalid_signature",
    );
    expect(
      verifyWidgetSessionToken(token, {
        now: new Date(NOW.getTime() + 60 * 60 * 1000),
      }).status,
    ).toBe("expired");
    expect(
      verifyWidgetSessionToken(token, {
        organizationId: "44444444-4444-4444-8444-444444444444",
        now: NOW,
      }).status,
    ).toBe("mismatch");
    expect(
      verifyWidgetSessionToken(token, {
        origin: "https://other-approved.example",
        now: NOW,
      }).status,
    ).toBe("mismatch");
  });

  it("reports a missing header separately so routes can retain stateless fallback", () => {
    const request = new Request("https://api.example/api/widget/chat", {
      headers: { Origin: "https://customer.example" },
    });
    expect(verifyWidgetSessionRequest(request, { organizationId: ORGANIZATION_ID })).toEqual({
      status: "missing",
    });
  });
});
