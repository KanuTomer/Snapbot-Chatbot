import { describe, expect, it } from "vitest";

import {
  chatErrorHeaders,
  chatPreparationErrorBody,
} from "@/lib/chat/chat-error-response";

describe("chatPreparationErrorBody", () => {
  it("keeps retry guidance for rate limits", () => {
    const body = chatPreparationErrorBody("rate_limit_org", "req-2", 30);
    expect(body).toMatchObject({ error: "rate_limited", retryAfterSeconds: 30 });
    expect(chatErrorHeaders("req-2", 30)).toEqual({ "X-Request-Id": "req-2", "Retry-After": "30" });
  });

  it("points a missing provider key at Admin → Provider Keys", () => {
    const body = chatPreparationErrorBody("provider_unavailable", "req-3");
    expect(body.error).toBe("chat_unavailable");
    expect(body.message).toMatch(/Provider Keys/);
  });

  it("explains maintenance and has a fallback for unknown reasons", () => {
    expect(chatPreparationErrorBody("maintenance", "req-4").message).toMatch(/maintenance/);
    expect(chatPreparationErrorBody("something_new", "req-5")).toMatchObject({
      error: "chat_unavailable",
      reason: "something_new",
      requestId: "req-5",
    });
  });

  it("no longer has billing limits", () => {
    for (const reason of ["credits", "message_limit", "subscription_inactive"]) {
      const body = chatPreparationErrorBody(reason, "req-6");
      expect(body.error).toBe("chat_unavailable");
      expect(body).not.toHaveProperty("upgradeUrl");
    }
  });
});
