import type { Metadata } from "next";

import { ClientOnly } from "@/components/auth/client-only";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your account",
};

type LoginPageProps = {
  searchParams: Promise<{ redirectTo?: string; registered?: string; trial_warning?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;

  return (
    <ClientOnly>
      <LoginForm
        redirectTo={params.redirectTo}
        registered={params.registered === "true"}
        trialWarning={params.trial_warning === "1"}
      />
    </ClientOnly>
  );
}
