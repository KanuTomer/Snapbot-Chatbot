import { createHash, timingSafeEqual } from "node:crypto";

export const BENCHMARK_COOKIE = "snapbot_benchmark_access";
export const BENCHMARK_HEADER = "x-benchmark-token";

export function benchmarkProtectionEnabled(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

function benchmarkSecret(): string | null {
  const value = process.env.BENCHMARK_ACCESS_TOKEN?.trim();
  return value && value.length >= 24 ? value : null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function benchmarkCookieValue(): string {
  const secret = benchmarkSecret();
  if (!secret) throw new Error("BENCHMARK_ACCESS_TOKEN is not securely configured");
  return digest(secret).toString("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const a = digest(left);
  const b = digest(right);
  return timingSafeEqual(a, b);
}

function cookieValue(request: Request): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === BENCHMARK_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function isBenchmarkRequestAuthorized(request: Request): boolean {
  if (!benchmarkProtectionEnabled()) return false;
  const secret = benchmarkSecret();
  if (!secret) return false;

  const header = request.headers.get(BENCHMARK_HEADER);
  if (header && safeEqual(header, secret)) return true;

  const cookie = cookieValue(request);
  return Boolean(cookie && safeEqual(cookie, benchmarkCookieValue()));
}

export function shouldExposeBenchmarkTimings(request: Request): boolean {
  return benchmarkProtectionEnabled() && isBenchmarkRequestAuthorized(request);
}
