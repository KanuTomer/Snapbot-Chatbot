import { NextResponse } from "next/server";

import {
  BENCHMARK_COOKIE,
  benchmarkCookieValue,
  benchmarkProtectionEnabled,
  isBenchmarkRequestAuthorized,
} from "@/lib/api/benchmark-access";

export async function POST(request: Request) {
  if (!benchmarkProtectionEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isBenchmarkRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const response = NextResponse.json({ authorized: true });
  response.cookies.set(BENCHMARK_COOKIE, benchmarkCookieValue(), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 4,
  });
  return response;
}
