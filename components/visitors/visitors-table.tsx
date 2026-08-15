import Link from "next/link";

import type { VisitorListItem } from "@/lib/visitors/queries";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type VisitorsTableProps = {
  orgId: string;
  items: VisitorListItem[];
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function ScoreCell({ item }: { item: VisitorListItem }) {
  if (item.scoringStatus === "scored") {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="secondary">{item.leadCategory ?? "Scored"}</Badge>
        <span className="text-xs text-muted-foreground">{item.leadScore}</span>
      </div>
    );
  }
  if (item.scoringStatus === "pending") {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Pending
      </Badge>
    );
  }
  return <span className="text-muted-foreground">—</span>;
}

export function VisitorsTable({ orgId, items }: VisitorsTableProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No visitors yet. Widget visits will appear here.
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Visitor</TableHead>
          <TableHead>First seen</TableHead>
          <TableHead>Last seen</TableHead>
          <TableHead>Sessions</TableHead>
          <TableHead>Messages</TableHead>
          <TableHead>Country</TableHead>
          <TableHead>Category / score</TableHead>
          <TableHead>Contact</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.visitorId}>
            <TableCell>
              <Link
                href={`/organizations/${orgId}/visitors/${item.visitorId}`}
                className="font-medium hover:underline"
              >
                {item.anonymousCookie}
              </Link>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(item.firstSeenAt)}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(item.lastSeenAt)}
            </TableCell>
            <TableCell>{item.sessionCount}</TableCell>
            <TableCell>{item.messageCount}</TableCell>
            <TableCell>{item.city || item.country || "—"}</TableCell>
            <TableCell>
              <ScoreCell item={item} />
            </TableCell>
            <TableCell>
              {item.hasContact ? (
                <Badge variant="secondary">Yes</Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  No
                </Badge>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
