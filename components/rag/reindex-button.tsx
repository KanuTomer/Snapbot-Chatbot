"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

type ReindexButtonProps = {
  orgId: string;
  importJobId?: string;
  importedPageId?: string;
  label?: string;
};

export function ReindexButton({
  orgId,
  importJobId,
  importedPageId,
  label = "Re-index content",
}: ReindexButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleReindex() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/organizations/${orgId}/rag/index`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importJobId, importedPageId }),
      });


      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Re-index failed");
        return;
      }

      setMessage("Indexing started. This may take a minute.");
      router.refresh();
    } catch {
      setMessage("Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="space-y-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={handleReindex}
        >
          <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} />
          {pending ? "Starting..." : label}
        </Button>
        {message && (
          <p className="text-xs text-muted-foreground">{message}</p>
        )}
      </div>
    </>
  );
}
