import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  getStaffRole,
  isSignUpPath,
  isStaffExemptPath,
  type StaffRole,
} from "@/lib/auth/staff";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/organizations",
  "/knowledge",
  "/settings",
];

/** Redirect, keeping any auth cookies set on the pass-through response. */
function redirectWithCookies(
  request: NextRequest,
  from: NextResponse,
  pathname: string
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const response = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

export async function updateSession(request: NextRequest) {
  // Accounts are invite-only; old sign-up links go to sign-in.
  if (isSignUpPath(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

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
    pathname.startsWith("/login") || pathname.startsWith("/forgot-password");

  // Only people on the staff list may use SnapBot. Anyone else who is signed
  // in (a stray account, or someone disabled) is signed out and told why.
  let staffRole: StaffRole | null = null;
  if (user && !isStaffExemptPath(pathname)) {
    staffRole = await getStaffRole(supabase);
    if (!staffRole) {
      await supabase.auth.signOut({ scope: "local" });
      if (pathname.startsWith("/api/")) {
        const response = NextResponse.json({ error: "No access" }, { status: 403 });
        supabaseResponse.cookies
          .getAll()
          .forEach((cookie) => response.cookies.set(cookie));
        return response;
      }
      return redirectWithCookies(request, supabaseResponse, "/no-access");
    }
  }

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

  if (pathname.startsWith("/admin")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(url);
    }

    if (staffRole !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
