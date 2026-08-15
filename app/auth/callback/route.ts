import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";
  const trialFailed = searchParams.get("setup") === "trial_failed";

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

        await admin.from("profiles").upsert({
          id: user.id,
          full_name: fullName,
        });

        const { data: subscription } = await admin
          .from("subscriptions")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (!subscription) {
          const { createTrialSubscription } = await import("@/lib/billing/usage");
          try {
            await createTrialSubscription(user.id);
          } catch (trialError) {
            console.error("OAuth trial setup failed:", trialError);
            return NextResponse.redirect(
              `${origin}/billing?setup=trial_failed`
            );
          }
        }
      }

      if (trialFailed) {
        return NextResponse.redirect(`${origin}/billing?setup=trial_failed`);
      }

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
