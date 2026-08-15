import Link from "next/link";

import type { VisitorConversationItem } from "@/lib/chat-history/queries";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ConversationsTableProps = {
  orgId: string;
  items: VisitorConversationItem[];
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ConversationsTable({ orgId, items }: ConversationsTableProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No visitor conversations yet. Chats from the widget will appear here.
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Visitor</TableHead>
          <TableHead>Preview</TableHead>
          <TableHead>Sessions</TableHead>
          <TableHead>Messages</TableHead>
          <TableHead>Geo</TableHead>
          <TableHead>Last activity</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.visitorId}>
            <TableCell>
              <Link
                href={`/organizations/${orgId}/conversations/${item.visitorId}`}
                className="font-medium hover:underline"
              >
                {item.anonymousCookie}
              </Link>
            </TableCell>
            <TableCell className="max-w-xs whitespace-normal">
              {item.preview || "Conversation"}
            </TableCell>
            <TableCell>
              <div className="flex items-center px-2">
                <span>{item.sessionCount}</span>
                {/* <Badge variant="secondary">{item.conversationCount} conv</Badge> */}
              </div>
            </TableCell>
            <TableCell>
              <div>
                <span className="px-2">{item.messageCount}</span>
              </div>
            </TableCell>
            <TableCell>{item.city || item.country || "—"}</TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(item.lastMessageAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
