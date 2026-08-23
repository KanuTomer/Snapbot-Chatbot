import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isByokGeminiPlan } from "@/lib/billing/byok";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/organizations",
  "/knowledge",
  "/billing",
  "/settings",
  "/onboarding",
];

const BYOK_EXEMPT_PREFIXES = [
  "/onboarding",
  "/billing",
  "/settings/api-keys",
];

async function userNeedsByokSetup(
  supabase: ReturnType<typeof createServerClient<Database>>,
  userId: string
): Promise<boolean> {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan:plans(allow_custom_api, allow_managed_api)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const plan = Array.isArray(sub?.plan) ? sub.plan[0] : sub?.plan;
  if (!plan || !isByokGeminiPlan(plan)) return false;

  const { data: keys } = await supabase
    .from("user_api_keys")
    .select("provider")
    .eq("user_id", userId)
    .eq("provider", "gemini")
    .eq("active", true);

  return (keys?.length ?? 0) === 0;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    supabaseUrl(),
    supabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isAuthRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password");

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(url);
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  if (user && isProtected) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("suspended_at")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.suspended_at && !pathname.startsWith("/billing")) {
      const url = request.nextUrl.clone();
      url.pathname = "/billing";
      url.searchParams.set("error", "suspended");
      return NextResponse.redirect(url);
    }

    const byokExempt = BYOK_EXEMPT_PREFIXES.some((prefix) =>
      pathname.startsWith(prefix)
    );

    if (!byokExempt && (await userNeedsByokSetup(supabase, user.id))) {
      const url = request.nextUrl.clone();
      url.pathname = "/onboarding/api-keys";
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/admin")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(url);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("platform_role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.platform_role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
