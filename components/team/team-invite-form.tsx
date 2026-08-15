"use client";

import { useActionState } from "react";

import { inviteMemberAction } from "@/lib/actions/team";
import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TeamInviteFormProps = {
  orgId: string;
  canInviteAdmin: boolean;
};

export function TeamInviteForm({ orgId, canInviteAdmin }: TeamInviteFormProps) {
  const { modal, showLimitError } = useUsageLimitModal();

  const [state, formAction, pending] = useActionState(
    async (
      _prev: { error?: string; success?: boolean; warning?: string } | null,
      formData: FormData
    ) => {
      const result = await inviteMemberAction(orgId, formData);
      if (!result.success) {
        if (result.code) {
          showLimitError(result.error, result.code);
          return null;
        }
        return { error: result.error };
      }
      return { success: true, warning: result.warning };
    },
    null
  );

  return (
    <>
      {modal}
      <form action={formAction} className="space-y-4">
        {state?.error && (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        {state?.success && (
          <Alert>
            <AlertDescription>
              {state.warning ?? "Invitation sent."}
            </AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="colleague@company.com"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            name="role"
            className="flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground dark:bg-input/30"
            defaultValue="member"
          >
            <option value="member">Member</option>
            {canInviteAdmin && <option value="admin">Admin</option>}
          </select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending..." : "Send invite"}
        </Button>
      </form>
    </>
  );
}
