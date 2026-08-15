"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";

import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Button } from "@/components/ui/button";

type GenerateFaqsButtonProps = {
  orgId: string;
  importJobId?: string;
  label?: string;
};

export function GenerateFaqsButton({
  orgId,
  importJobId,
  label = "Generate 50 FAQs",
}: GenerateFaqsButtonProps) {
  const router = useRouter();
  const { modal, handleApiResponse } = useUsageLimitModal();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/organizations/${orgId}/faqs/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ importJobId }),
        }
      );

      if (await handleApiResponse(response)) {
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to start FAQ generation");
        return;
      }

      router.push(`/organizations/${orgId}/faqs/${data.faqSet.id}`);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {modal}
      <div className="space-y-2">
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="button" onClick={handleGenerate} disabled={pending}>
          <Sparkles className={`size-4 ${pending ? "animate-pulse" : ""}`} />
          {pending ? "Starting..." : label}
        </Button>
      </div>
    </>
  );
}
