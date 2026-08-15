import type { Metadata } from "next";

import { ClientOnly } from "@/components/auth/client-only";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Set a new password for your account",
};

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <ClientOnly>
      <ResetPasswordForm hasSession={!!user} />
    </ClientOnly>
  );
}
