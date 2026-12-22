"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

/**
 * Landing page for invitation links. Supabase sends invite links either with
 * tokens in the URL hash (admin-sent invites have no PKCE verifier), a
 * `token_hash` (custom email template) or a `code`. Each becomes a session,
 * then the person sets their password.
 */
export default function ConfirmInvitePage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Read the hash before the client starts, which may clear it.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const supabase = createClient();

    async function confirm(): Promise<string | null> {
      const hashError = hash.get("error_description") ?? query.get("error_description");
      if (hashError) return hashError;

      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        return error?.message ?? null;
      }

      const tokenHash = query.get("token_hash");
      if (tokenHash) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: query.get("type") === "magiclink" ? "magiclink" : "invite",
        });
        return error?.message ?? null;
      }

      const code = query.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        return error?.message ?? null;
      }

      return "This link is missing its sign-in details.";
    }

    void confirm().then((message) => {
      if (message) {
        setError(message);
        return;
      }
      router.replace("/reset-password");
    });
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-sm space-y-2 text-center">
        {error ? (
          <>
            <h1 className="text-lg font-semibold">This invitation link didn&apos;t work</h1>
            <p className="text-sm text-muted-foreground">
              {error} Links expire after a while; ask a SnapBot admin to send a new invitation.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Signing you in...</p>
        )}
      </div>
    </main>
  );
}
