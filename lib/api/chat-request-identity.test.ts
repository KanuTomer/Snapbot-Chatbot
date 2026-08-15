import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  chatRequestIpHash,
  hashChatRequestIdentity,
} from "@/lib/api/chat-request-identity";

describe("chat request identity hashing", () => {
  beforeEach(() => {
    vi.stubEnv(
      "ENCRYPTION_SECRET",
      "a-strong-test-secret-that-is-at-least-thirty-two-characters-long"
    );
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is stable, scoped and does not expose the raw identifier", () => {
    const raw = "203.0.113.42";
    const ip = hashChatRequestIdentity("ip", raw);
    expect(ip).toHaveLength(64);
    expect(ip).not.toContain(raw);
    expect(ip).toBe(hashChatRequestIdentity("ip", raw));
    expect(ip).not.toBe(hashChatRequestIdentity("session", raw));
  });

  it("uses the first forwarded client address", () => {
    const request = new Request("https://example.test", {
      headers: { "x-forwarded-for": "203.0.113.42, 10.0.0.1" },
    });
    expect(chatRequestIpHash(request)).toBe(
      hashChatRequestIdentity("ip", "203.0.113.42")
    );
  });
});
