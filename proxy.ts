import { NextResponse, type NextRequest } from "next/server";

import { isPublicWidgetRequestPath } from "@/lib/api/public-widget-path";
import { updateSession } from "@/lib/supabase/middleware";

const BENCHMARK_COOKIE = "snapbot_benchmark_access";
const BENCHMARK_HEADER = "x-benchmark-token";

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const result = await crypto.subtle.digest("SHA-256", bytes);
  return btoa(String.fromCharCode(...new Uint8Array(result)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function safeEqual(left: string, right: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(left), sha256(right)]);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return difference === 0;
}

async function hasPreviewAccess(request: NextRequest): Promise<boolean> {
  if (process.env.VERCEL_ENV !== "preview") return true;
  const secret = process.env.BENCHMARK_ACCESS_TOKEN?.trim();
  if (!secret || secret.length < 24) return false;
  const header = request.headers.get(BENCHMARK_HEADER);
  if (header && (await safeEqual(header, secret))) return true;
  const cookie = request.cookies.get(BENCHMARK_COOKIE)?.value;
  return Boolean(cookie && (await safeEqual(cookie, await sha256(secret))));
}

function isChatPostprocessWorkerPath(request: NextRequest): boolean {
  return request.nextUrl.pathname === "/api/internal/chat-postprocess";
}

async function hasChatPostprocessWorkerAccess(
  request: NextRequest
): Promise<boolean> {
  if (!isChatPostprocessWorkerPath(request)) return false;
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const authorization = request.headers.get("authorization");
  return Boolean(
    authorization && (await safeEqual(authorization, `Bearer ${secret}`))
  );
}

export async function proxy(request: NextRequest) {
  const hasWorkerAccess = await hasChatPostprocessWorkerAccess(request);
  if (
    request.nextUrl.pathname !== "/api/benchmark/access" &&
    !hasWorkerAccess &&
    !(await hasPreviewAccess(request))
  ) {
    return NextResponse.json({ error: "Preview access required" }, { status: 401 });
  }

  // Supabase Cron authenticates this server-only route with CRON_SECRET. The
  // route repeats the check; bypassing browser preview/Auth middleware here
  // prevents an unrelated Supabase Auth round trip from blocking recovery.
  if (isChatPostprocessWorkerPath(request)) {
    return NextResponse.next();
  }

  // Public widget assets/APIs authenticate with widget credentials and must not
  // pay for (or depend on) an unrelated Supabase browser-session refresh.
  if (isPublicWidgetRequestPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
