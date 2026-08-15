"use client";

import { useActionState } from "react";

import {
  changePasswordAction,
  updateProfileAction,
} from "@/lib/actions/profile";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

type ProfileSettingsFormProps = {
  email: string;
  fullName: string;
};

export function ProfileSettingsForm({ email, fullName }: ProfileSettingsFormProps) {
  const [profileState, profileAction, profilePending] = useActionState(
    async (_prev: { error?: string; success?: boolean } | null, formData: FormData) => {
      const result = await updateProfileAction(formData);
      if (!result.success) return { error: result.error };
      return { success: true };
    },
    null
  );

  const [passwordState, passwordAction, passwordPending] = useActionState(
    async (_prev: { error?: string; success?: boolean } | null, formData: FormData) => {
      const result = await changePasswordAction(formData);
      if (!result.success) return { error: result.error };
      return { success: true };
    },
    null
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Update your display name</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={profileAction} className="space-y-4">
            {profileState?.error && (
              <Alert variant="destructive">
                <AlertDescription>{profileState.error}</AlertDescription>
              </Alert>
            )}
            {profileState?.success && (
              <Alert>
                <AlertDescription>Profile updated.</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={email} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName">Full name</Label>
              <Input
                id="fullName"
                name="fullName"
                defaultValue={fullName}
                required
              />
            </div>
            <Button type="submit" disabled={profilePending}>
              {profilePending ? "Saving..." : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Change your account password</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={passwordAction} className="space-y-4">
            {passwordState?.error && (
              <Alert variant="destructive">
                <AlertDescription>{passwordState.error}</AlertDescription>
              </Alert>
            )}
            {passwordState?.success && (
              <Alert>
                <AlertDescription>Password updated.</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <PasswordInput id="password" name="password" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <PasswordInput
                id="confirmPassword"
                name="confirmPassword"
                required
              />
            </div>
            <Button type="submit" disabled={passwordPending}>
              {passwordPending ? "Updating..." : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
