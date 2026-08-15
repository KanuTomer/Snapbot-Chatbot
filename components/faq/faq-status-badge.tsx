import type { FaqGenerationStatus, FaqSetStatus } from "@/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type FaqStatusBadgeProps = {
  status: FaqSetStatus;
  generationStatus: FaqGenerationStatus;
};

const generationLabels: Record<FaqGenerationStatus, string> = {
  pending: "Queued",
  generating: "Generating",
  completed: "Ready",
  failed: "Failed",
};

const statusStyles: Record<FaqSetStatus, string> = {
  draft: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  published: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
};

export function FaqStatusBadge({ status, generationStatus }: FaqStatusBadgeProps) {
  if (status === "published") {
    return (
      <Badge variant="outline" className={cn(statusStyles.published)}>
        Published
      </Badge>
    );
  }

  if (generationStatus !== "completed") {
    return (
      <Badge variant="outline">
        {generationLabels[generationStatus]}
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className={cn(statusStyles.draft)}>
      Draft
    </Badge>
  );
}
