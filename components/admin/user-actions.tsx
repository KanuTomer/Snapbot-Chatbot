"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import {
  assignPlanAction,
  resetUserUsageAction,
  suspendUserAction,
  unsuspendUserAction,
} from "@/lib/actions/admin/billing";
import { Button } from "@/components/ui/button";

const PLANS = [
  "free_trial",
  "starter_byok",
  "growth_byok",
  "starter_managed",
  "growth_managed",
  "agency",
];

type AdminUserActionsProps = {
  userId: string;
  isSuspended: boolean;
  currentPlanSlug: string;
};

export function AdminUserActions({
  userId,
  isSuspended,
  currentPlanSlug,
}: AdminUserActionsProps) {
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ success: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (result.success) {
        toast.success("Updated");
      } else {
        toast.error(result.error ?? "Failed");
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <select
        className="rounded-md border bg-background px-2 py-1 text-xs"
        defaultValue={currentPlanSlug}
        disabled={pending}
        onChange={(e) =>
          run(() => assignPlanAction(userId, e.target.value))
        }
      >
        {PLANS.map((slug) => (
          <option key={slug} value={slug}>
            {slug}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(() =>
            isSuspended
              ? unsuspendUserAction(userId)
              : suspendUserAction(userId)
          )
        }
      >
        {isSuspended ? "Unsuspend" : "Suspend"}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(() => resetUserUsageAction(userId))}
      >
        Reset usage
      </Button>
    </div>
  );
}
