import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BENCHMARK_COOKIE,
  BENCHMARK_HEADER,
  benchmarkCookieValue,
  isBenchmarkRequestAuthorized,
  shouldExposeBenchmarkTimings,
} from "@/lib/api/benchmark-access";

const TOKEN = "benchmark-token-that-is-long-enough-for-tests";

function request(headers?: HeadersInit): Request {
  return new Request("https://preview.example/api/widget/chat", { headers });
}

describe("benchmark timing access", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never exposes timings outside a Vercel preview", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BENCHMARK_ACCESS_TOKEN", TOKEN);

    const authorizedHeader = request({ [BENCHMARK_HEADER]: TOKEN });
    expect(isBenchmarkRequestAuthorized(authorizedHeader)).toBe(false);
    expect(shouldExposeBenchmarkTimings(authorizedHeader)).toBe(false);
  });

  it("requires a securely configured credential in preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("BENCHMARK_ACCESS_TOKEN", "too-short");

    expect(
      shouldExposeBenchmarkTimings(
        request({ [BENCHMARK_HEADER]: "too-short" })
      )
    ).toBe(false);
  });

  it("accepts only the matching preview header or derived HttpOnly cookie value", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("BENCHMARK_ACCESS_TOKEN", TOKEN);

    expect(
      shouldExposeBenchmarkTimings(request({ [BENCHMARK_HEADER]: "wrong" }))
    ).toBe(false);
    expect(
      shouldExposeBenchmarkTimings(request({ [BENCHMARK_HEADER]: TOKEN }))
    ).toBe(true);
    expect(
      shouldExposeBenchmarkTimings(
        request({
          Cookie: `${BENCHMARK_COOKIE}=${encodeURIComponent(
            benchmarkCookieValue()
          )}`,
        })
      )
    ).toBe(true);
  });
});
