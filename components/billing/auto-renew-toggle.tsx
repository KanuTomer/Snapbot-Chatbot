"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { toggleAutoRenewAction } from "@/lib/actions/billing";
import { Button } from "@/components/ui/button";

type AutoRenewToggleProps = {
  enabled: boolean;
  hasRazorpaySubscription: boolean;
};

export function AutoRenewToggle({
  enabled,
  hasRazorpaySubscription,
}: AutoRenewToggleProps) {
  const [pending, startTransition] = useTransition();

  if (!hasRazorpaySubscription) return null;

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">Auto-renew</p>
        <p className="text-xs text-muted-foreground">
          {enabled
            ? "Your plan renews automatically each billing cycle"
            : "Renewal cancelled — access continues until period end"}
        </p>
      </div>
      <Button
        variant={enabled ? "outline" : "default"}
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await toggleAutoRenewAction(!enabled);
            if (result.success) {
              toast.success(
                !enabled ? "Auto-renew enabled" : "Auto-renew disabled"
              );
            } else {
              toast.error(result.error ?? "Failed to update");
            }
          })
        }
      >
        {pending ? "…" : enabled ? "Turn off" : "Turn on"}
      </Button>
    </div>
  );
}
