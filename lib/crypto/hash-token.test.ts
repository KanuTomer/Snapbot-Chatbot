import { describe, expect, it } from "vitest";

import { generateApiToken, hashApiToken } from "@/lib/crypto/hash-token";

describe("hash-token", () => {
  it("generates sbt_ prefixed tokens", () => {
    const token = generateApiToken();
    expect(token.startsWith("sbt_")).toBe(true);
    expect(token.length).toBeGreaterThan(20);
  });

  it("hashes tokens deterministically", () => {
    const token = "sbt_test_token_value";
    expect(hashApiToken(token)).toBe(hashApiToken(token));
    expect(hashApiToken(token)).not.toBe(token);
  });
});
