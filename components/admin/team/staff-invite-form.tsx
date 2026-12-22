"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";

import { inviteStaffAction } from "@/lib/actions/staff";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StaffInviteForm() {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string } | null, formData: FormData) => {
      const result = await inviteStaffAction(formData);
      if (!result.success) return { error: result.error };
      toast.success(
        result.data.invited
          ? "Invitation sent"
          : "Access granted. They already have an account and can sign in now."
      );
      return null;
    },
    null
  );

  return (
    <form action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <div className="space-y-2">
          <Label htmlFor="staff-name">Name</Label>
          <Input
            id="staff-name"
            name="name"
            placeholder="Their name"
            autoComplete="off"
            maxLength={80}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="staff-email">Email</Label>
          <Input
            id="staff-email"
            name="email"
            type="email"
            placeholder="name@company.com"
            autoComplete="off"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="staff-role">Role</Label>
          <select
            id="staff-role"
            name="role"
            defaultValue="developer"
            className="h-9 rounded-md border bg-transparent px-3 text-sm"
          >
            <option value="developer">Developer</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <Button type="submit" disabled={pending}>
          <Send />
          {pending ? "Sending..." : "Invite"}
        </Button>
      </div>
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
