import { describe, expect, it } from "vitest";

import { UsageLimitError } from "@/lib/billing/errors";
import { rateLimitResponse } from "@/lib/api/rate-limit";

describe("UsageLimitError", () => {
  it("serializes to JSON with 402 status", () => {
    const error = new UsageLimitError("MESSAGES", "Limit reached");
    expect(error.status).toBe(402);
    expect(error.toJSON()).toEqual({
      error: "limit_exceeded",
      code: "MESSAGES",
      message: "Limit reached",
      upgradeUrl: "/billing",
    });
  });
});

describe("rateLimitResponse", () => {
  it("returns 429 with Retry-After header", async () => {
    const response = rateLimitResponse(30);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
    const body = await response.json();
    expect(body.error).toBe("rate_limit_exceeded");
    expect(body.retryAfterSeconds).toBe(30);
  });
});
