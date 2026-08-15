"use client";

import { usePlanCheckout } from "@/components/billing/use-plan-checkout";
import { Button } from "@/components/ui/button";

type RenewPlanButtonProps = {
  planSlug: string;
  planName: string;
};

export function RenewPlanButton({ planSlug, planName }: RenewPlanButtonProps) {
  const { checkout, loading } = usePlanCheckout();

  return (
    <div className="rounded-lg border border-dashed p-3 space-y-2">
      <p className="text-sm font-medium">Manual renewal</p>
      <p className="text-xs text-muted-foreground">
        Your plan uses one-time checkout. Renew {planName} before it expires to
        keep access.
      </p>
      <Button
        type="button"
        size="sm"
        disabled={loading}
        onClick={() => checkout({ planSlug })}
      >
        {loading ? "Opening checkout…" : `Renew ${planName}`}
      </Button>
    </div>
  );
}
