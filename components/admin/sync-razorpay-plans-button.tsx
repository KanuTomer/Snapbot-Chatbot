"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { syncRazorpayPlansAction } from "@/lib/actions/admin/razorpay-plans";
import { Button } from "@/components/ui/button";

export function SyncRazorpayPlansButton() {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await syncRazorpayPlansAction();
          if (result.success) {
            toast.success(
              `Synced ${result.data?.plans.length ?? 0} plans to Razorpay`
            );
          } else {
            toast.error(result.error ?? "Sync failed");
          }
        })
      }
    >
      {pending ? "Syncing…" : "Sync Razorpay plans"}
    </Button>
  );
}
