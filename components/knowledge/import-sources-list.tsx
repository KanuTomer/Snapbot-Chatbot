import { ImportStatusBadge } from "@/components/import/import-status-badge";
import { ResyncJobButton } from "@/components/knowledge/resync-job-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatStableDate } from "@/lib/format/date";
import type { ImportJob } from "@/types";

type ImportSourcesListProps = {
  orgId: string;
  sources: ImportJob[];
};

export function ImportSourcesList({ orgId, sources }: ImportSourcesListProps) {
  if (sources.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          No import sources yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {sources.map((source) => (
        <Card key={source.id}>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div className="min-w-0 flex-1">
              <CardTitle className="truncate text-base">
                {source.source_url}
              </CardTitle>
              <CardDescription>
                {source.page_count} page{source.page_count !== 1 ? "s" : ""} ·{" "}
                {formatStableDate(source.created_at)}
              </CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImportStatusBadge status={source.status} />
              {source.source_type !== "file" ? (
                <ResyncJobButton
                  orgId={orgId}
                  jobId={source.id}
                  disabled={
                    source.status === "pending" || source.status === "processing"
                  }
                />
              ) : null}
            </div>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}
