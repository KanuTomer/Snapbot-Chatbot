import { NextResponse } from "next/server";

import { safeRelativePath } from "@/lib/auth/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeRelativePath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const admin = createAdminClient();
        const fullName =
          (user.user_metadata?.full_name as string | undefined) ??
          (user.user_metadata?.name as string | undefined) ??
          null;

        // The signup trigger creates the profile. Only fill a blank name here:
        // callbacks also run for email confirmation and password reset and
        // must not undo a name changed in Settings.
        if (fullName) {
          await admin
            .from("profiles")
            .update({ full_name: fullName })
            .eq("id", user.id)
            .or("full_name.is.null,full_name.eq.");
        }
      }

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
