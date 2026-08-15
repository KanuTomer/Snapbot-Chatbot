"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { togglePlanActiveAction } from "@/lib/actions/admin/billing";
import { Badge } from "@/components/ui/badge";

type AdminPlanToggleProps = {
  planId: string;
  active: boolean;
};

export function AdminPlanToggle({ planId, active }: AdminPlanToggleProps) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await togglePlanActiveAction(planId, !active);
          if (result.success) toast.success(active ? "Plan deactivated" : "Plan activated");
          else toast.error(result.error ?? "Failed");
        })
      }
    >
      <Badge variant={active ? "default" : "secondary"}>
        {active ? "Active" : "Inactive"}
      </Badge>
    </button>
  );
}
