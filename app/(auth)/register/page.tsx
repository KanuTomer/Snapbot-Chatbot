import type { Metadata } from "next";

import { ClientOnly } from "@/components/auth/client-only";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create a new account",
};

export default function RegisterPage() {
  return (
    <ClientOnly>
      <RegisterForm />
    </ClientOnly>
  );
}
