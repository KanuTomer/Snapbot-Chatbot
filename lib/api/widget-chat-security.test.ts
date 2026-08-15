import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { verifyWidgetChatContext } from "@/lib/api/widget-chat-security";
import { issueWidgetSessionToken } from "@/lib/api/widget-session-token";

const organizationId = "11111111-1111-4111-8111-111111111111";
const visitorId = "22222222-2222-4222-8222-222222222222";
const sessionId = "33333333-3333-4333-8333-333333333333";

describe("widget chat security context", () => {
  beforeEach(() => {
    vi.stubEnv(
      "ENCRYPTION_SECRET",
      "a-strong-test-secret-that-is-at-least-thirty-two-characters-long"
    );
  });
  afterEach(() => vi.unstubAllEnvs());

  function request(token?: string) {
    return new Request("https://api.example/api/widget/chat", {
      headers: {
        Origin: "https://customer.example",
        "x-forwarded-for": "203.0.113.2",
        ...(token ? { "X-Widget-Session": token } : {}),
      },
    });
  }

  it("downgrades missing tokens to stateless and ignores supplied UUIDs", () => {
    const result = verifyWidgetChatContext({
      request: request(),
      organizationId,
      visitorId,
      sessionId,
    });
    expect(result.stateful).toBe(false);
    expect(result.visitorId).toBeNull();
    expect(result.sessionId).toBeNull();
  });

  it("binds a valid token and rejects caller ID mismatch", () => {
    const token = issueWidgetSessionToken({
      organizationId,
      visitorId,
      sessionId,
      origin: "https://customer.example",
      widgetKeyVersion: 2,
    });
    expect(
      verifyWidgetChatContext({ request: request(token), organizationId })
    ).toMatchObject({ visitorId, sessionId, widgetKeyVersion: 2, stateful: true });
    expect(() =>
      verifyWidgetChatContext({
        request: request(token),
        organizationId,
        visitorId: "44444444-4444-4444-8444-444444444444",
      })
    ).toThrow("invalid_session");
  });
});
