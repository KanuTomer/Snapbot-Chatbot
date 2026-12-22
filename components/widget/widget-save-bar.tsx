"use client";

import { Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SaveStatus = "saved" | "unsaved" | "saving" | "error";

type WidgetSaveBarProps = {
  status: SaveStatus;
  error?: string | null;
  onSave: () => void;
  disabled?: boolean;
};

export function WidgetSaveBar({
  status,
  error,
  onSave,
  disabled,
}: WidgetSaveBarProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-6 flex flex-col gap-2 border-t bg-background px-4 py-4 sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-2 text-sm">
        {status === "saved" && (
          <>
            <Check className="size-4 text-emerald-600" />
            <span className="text-muted-foreground">All changes saved</span>
          </>
        )}
        {status === "unsaved" && (
          <span className="font-medium text-amber-600">Unsaved changes</span>
        )}
        {status === "saving" && (
          <>
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
            <span className="text-muted-foreground">Saving...</span>
          </>
        )}
        {status === "error" && (
          <span className="text-destructive">{error ?? "Failed to save"}</span>
        )}
      </div>
      <Button
        onClick={onSave}
        disabled={disabled || status === "saving" || status === "saved"}
        className={cn(status === "unsaved" && "animate-pulse")}
      >
        {status === "saving" ? "Saving..." : "Save settings"}
      </Button>
    </div>
  );
}
