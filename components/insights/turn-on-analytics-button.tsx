"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { setOrganizationAnalyticsAction } from "@/lib/actions/organization";
import { Button } from "@/components/ui/button";

export function TurnOnAnalyticsButton({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await setOrganizationAnalyticsAction(orgId, true);
          if (!result.success) {
            toast.error(result.error);
            return;
          }
          toast.success("Analytics is on");
          router.push(`/organizations/${orgId}/conversations`);
          router.refresh();
        })
      }
    >
      {pending ? "Turning on..." : "Turn analytics on"}
    </Button>
  );
}
