"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  acceptInviteAction,
  declineInviteAction,
} from "@/lib/actions/team";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type InviteAcceptCardProps = {
  token: string;
  orgName: string;
  email: string;
  role: string;
  expired: boolean;
  isLoggedIn: boolean;
  userEmail?: string | null;
};

export function InviteAcceptCard({
  token,
  orgName,
  email,
  role,
  expired,
  isLoggedIn,
  userEmail,
}: InviteAcceptCardProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const emailMismatch =
    isLoggedIn && userEmail && userEmail.toLowerCase() !== email.toLowerCase();

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Team invitation</CardTitle>
        <CardDescription>
          Join <strong>{orgName}</strong> as {role}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {expired && (
          <Alert variant="destructive">
            <AlertDescription>This invitation has expired.</AlertDescription>
          </Alert>
        )}
        {emailMismatch && (
          <Alert variant="destructive">
            <AlertDescription>
              Sign in as {email} to accept this invite. You are signed in as{" "}
              {userEmail}.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {!isLoggedIn && (
          <Alert>
            <AlertDescription>
              <Link
                href={`/login?redirectTo=${encodeURIComponent(`/invite/${token}`)}`}
                className="font-medium underline"
              >
                Sign in
              </Link>{" "}
              or{" "}
              <Link href="/register" className="font-medium underline">
                create an account
              </Link>{" "}
              with {email} to accept.
            </AlertDescription>
          </Alert>
        )}
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={pending || expired || Boolean(emailMismatch) || !isLoggedIn}
            onClick={() =>
              startTransition(async () => {
                try {
                  const result = await acceptInviteAction(token);
                  if (result && !result.success) {
                    setError(result.error);
                  }
                } catch {
                  // redirect throws
                }
              })
            }
          >
            Accept
          </Button>
          <Button
            variant="outline"
            disabled={pending || expired}
            onClick={() =>
              startTransition(async () => {
                const result = await declineInviteAction(token);
                if (!result.success) {
                  setError(result.error);
                  return;
                }
                router.push("/dashboard");
              })
            }
          >
            Decline
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
