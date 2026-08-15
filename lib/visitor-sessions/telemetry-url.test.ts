import { describe, expect, it } from "vitest";

import { sanitizeTelemetryUrl } from "@/lib/visitor-sessions/telemetry-url";

describe("visitor telemetry URL redaction", () => {
  it("strips query strings, fragments, and embedded credentials", () => {
    expect(
      sanitizeTelemetryUrl(
        "https://user:password@example.com/pricing?email=visitor%40example.com&utm_source=ad#checkout"
      )
    ).toBe("https://example.com/pricing");
  });

  it("rejects non-web, relative, malformed, and empty values", () => {
    expect(sanitizeTelemetryUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeTelemetryUrl("/account?token=secret")).toBeNull();
    expect(sanitizeTelemetryUrl("not a URL")).toBeNull();
    expect(sanitizeTelemetryUrl("   ")).toBeNull();
    expect(sanitizeTelemetryUrl(null)).toBeNull();
  });
});
