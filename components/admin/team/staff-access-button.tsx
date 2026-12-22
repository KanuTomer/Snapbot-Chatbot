"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { setStaffDisabledAction } from "@/lib/actions/staff";
import { Button } from "@/components/ui/button";

type StaffAccessButtonProps = {
  email: string;
  disabled: boolean;
  isSelf: boolean;
};

export function StaffAccessButton({ email, disabled, isSelf }: StaffAccessButtonProps) {
  const [pending, startTransition] = useTransition();

  if (isSelf) {
    return <span className="text-xs text-muted-foreground">You</span>;
  }

  function toggle() {
    if (
      !disabled &&
      !window.confirm(`Disable ${email}? They are signed out and can no longer sign in.`)
    ) {
      return;
    }
    startTransition(async () => {
      const result = await setStaffDisabledAction(email, !disabled);
      if (result.success) {
        toast.success(disabled ? "Access restored" : "Access disabled");
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <Button
      size="sm"
      variant={disabled ? "outline" : "destructive"}
      disabled={pending}
      onClick={toggle}
    >
      {pending ? "Saving..." : disabled ? "Re-enable" : "Disable"}
    </Button>
  );
}
