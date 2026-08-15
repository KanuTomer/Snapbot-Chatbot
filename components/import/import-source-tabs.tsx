"use client";

import { useState } from "react";
import { FileText, Globe } from "lucide-react";

import { FileImportForm } from "@/components/import/file-import-form";
import { WebsiteImportForm } from "@/components/import/website-import-form";
import { cn } from "@/lib/utils";

type ImportSourceTabsProps = {
  orgId: string;
};

type SourceTab = "url" | "file";

export function ImportSourceTabs({ orgId }: ImportSourceTabsProps) {
  const [tab, setTab] = useState<SourceTab>("url");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-lg border bg-muted/30 p-1">
        {(
          [
            { id: "url" as const, label: "Website", icon: Globe },
            { id: "file" as const, label: "File", icon: FileText },
          ]
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setTab(option.id)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              tab === option.id
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <option.icon className="size-3.5" />
            {option.label}
          </button>
        ))}
      </div>

      {tab === "url" ? (
        <WebsiteImportForm orgId={orgId} />
      ) : (
        <FileImportForm orgId={orgId} />
      )}
    </div>
  );
}
