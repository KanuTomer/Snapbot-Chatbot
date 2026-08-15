"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  cancelSubscriptionAction,
  extendTrialAction,
} from "@/lib/actions/admin/billing";
import { Button } from "@/components/ui/button";

type AdminSubscriptionActionsProps = {
  subscriptionId: string;
  status: string;
};

export function AdminSubscriptionActions({
  subscriptionId,
  status,
}: AdminSubscriptionActionsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleCancel() {
    if (!confirm("Cancel this subscription?")) return;
    startTransition(async () => {
      await cancelSubscriptionAction(subscriptionId);
      router.refresh();
    });
  }

  function handleExtend() {
    const daysStr = prompt("Extend by how many days?", "7");
    if (!daysStr) return;
    const days = Number(daysStr);
    if (!Number.isFinite(days)) return;
    startTransition(async () => {
      await extendTrialAction(subscriptionId, days);
      router.refresh();
    });
  }

  return (
    <div className="flex justify-end gap-1">
      {(status === "trialing" || status === "active") && (
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={pending}
          onClick={handleExtend}
        >
          Extend
        </Button>
      )}
      {status !== "cancelled" && status !== "expired" && (
        <Button
          type="button"
          variant="destructive"
          size="xs"
          disabled={pending}
          onClick={handleCancel}
        >
          Cancel
        </Button>
      )}
    </div>
  );
}
