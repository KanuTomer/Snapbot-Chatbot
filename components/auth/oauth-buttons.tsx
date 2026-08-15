"use client";

import { useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type OAuthButtonsProps = {
  redirectTo?: string;
};

function GoogleIcon() {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.66z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.73-2.47 1.16-4.07 1.16-3.13 0-5.79-2.12-6.74-4.97H1.25v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.26 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.25a12 12 0 0 0 0 10.74l4.01-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.42-3.42C17.95 1.23 15.24 0 12 0A12 12 0 0 0 1.25 6.63l4.01 3.09c.95-2.85 3.61-4.97 6.74-4.97z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      className="h-12 w-12 shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="github-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#24292F" />
          <stop offset="100%" stopColor="#6e7681" />
        </linearGradient>
      </defs>

      <circle cx="12" cy="12" r="12" fill="url(#github-gradient)" />

      <path
        fill="#fff"
        d="M12 4.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.37v-1.3c-2.13.46-2.58-.9-2.58-.9-.35-.88-.85-1.12-.85-1.12-.7-.48.05-.47.05-.47.77.05 1.18.79 1.18.79.69 1.18 1.81.84 2.25.64.07-.5.27-.84.49-1.03-1.7-.19-3.48-.85-3.48-3.79 0-.84.3-1.53.79-2.07-.08-.19-.34-.96.08-2 .01 0 .65-.21 2.13.79a7.4 7.4 0 0 1 3.88 0c1.48-1 2.13-.79 2.13-.79.42 1.04.16 1.81.08 2 .49.54.79 1.23.79 2.07 0 2.95-1.79 3.59-3.5 3.78.28.24.52.71.52 1.44v2.14c0 .21.14.45.53.37A7.5 7.5 0 0 0 12 4.5z"
      />
    </svg>
  );
}

export function OAuthButtons({ redirectTo }: OAuthButtonsProps) {
  const [loading, setLoading] = useState<string | null>(null);

  async function signIn(provider: "google" | "github") {
    setLoading(provider);
    const supabase = createClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? window.location.origin;
    const next = redirectTo ?? "/dashboard";
    const redirectUrl = `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`;

    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: redirectUrl },
    });
  }

  return (
    <div className="flex flex-row gap-2">
      <Button
        type="button"
        variant="outline"
        className="w-full flex-1"
        disabled={loading !== null}
        onClick={() => signIn("google")}
      >
        <GoogleIcon />
        {loading === "google" ? "Redirecting..." : "Continue with Google"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="w-full flex-1"
        disabled={loading !== null}
        onClick={() => signIn("github")}
      >
        <GitHubIcon/>
        {loading === "github" ? "Redirecting..." : "Continue with GitHub"}
      </Button>
    </div>
  );
}
