import { getRagStats } from "@/lib/actions/rag";
import { ReindexButton } from "@/components/rag/reindex-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatStableDateTime } from "@/lib/format/date";

type RagStatsCardProps = {
  orgId: string;
};

export async function RagStatsCard({ orgId }: RagStatsCardProps) {
  const stats = await getRagStats(orgId);

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">RAG index</CardTitle>
        <CardDescription>
          Vector embeddings used for AI answers
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Chunks</p>
            <p className="text-lg font-semibold">{stats.totalChunks}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Indexed pages</p>
            <p className="text-lg font-semibold">{stats.indexedPages}</p>
          </div>
        </div>
        {stats.lastIndexedAt && (
          <p className="text-xs text-muted-foreground">
            Last indexed{" "}
            {formatStableDateTime(stats.lastIndexedAt)}
          </p>
        )}
        <ReindexButton orgId={orgId} />
      </CardContent>
    </Card>
  );
}
