"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";

type DeletePageButtonProps = {
  orgId: string;
  pageId: string;
};

export function DeletePageButton({ orgId, pageId }: DeletePageButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleDelete() {
    if (!confirm("Delete this page from the knowledge base?")) return;

    setPending(true);
    try {
      const response = await fetch(
        `/api/organizations/${orgId}/knowledge/${pageId}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const data = await response.json();
        alert(data.error ?? "Failed to delete page");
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
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={handleDelete}
      disabled={pending}
      className="text-destructive hover:text-destructive"
    >
      <Trash2 className="size-4" />
    </Button>
  );
}
