"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Button } from "@/components/ui/button";

type ResyncJobButtonProps = {
  orgId: string;
  jobId: string;
  disabled?: boolean;
};

export function ResyncJobButton({
  orgId,
  jobId,
  disabled,
}: ResyncJobButtonProps) {
  const router = useRouter();
  const { modal, handleApiResponse } = useUsageLimitModal();
  const [pending, setPending] = useState(false);

  async function handleResync() {
    if (!confirm("Re-sync this website? Existing pages will be replaced.")) {
      return;
    }

    setPending(true);
    try {
      const response = await fetch(
        `/api/organizations/${orgId}/imports/${jobId}/resync`,
        { method: "POST" }
      );

      if (await handleApiResponse(response)) {
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        alert(data.error ?? "Failed to re-sync website");
        return;
      }

      router.refresh();
    } catch {
      alert("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {modal}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleResync}
        disabled={pending || disabled}
      >
        <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
        {pending ? "Re-syncing..." : "Re-sync"}
      </Button>
    </>
  );
}
