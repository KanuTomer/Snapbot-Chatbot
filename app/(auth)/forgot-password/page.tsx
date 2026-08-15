import type { Metadata } from "next";

import { ClientOnly } from "@/components/auth/client-only";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Reset your account password",
};

export default function ForgotPasswordPage() {
  return (
    <ClientOnly>
      <ForgotPasswordForm />
    </ClientOnly>
  );
}
