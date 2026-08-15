import type { VisitorSessionGroup } from "@/lib/chat-history/queries";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type ConversationThreadProps = {
  sessions: VisitorSessionGroup[];
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ConversationThread({ sessions }: ConversationThreadProps) {
  if (sessions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No session-linked messages for this visitor yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {sessions.map((session) => (
        <Card key={session.sessionId ?? session.startedAt} size="sm">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
              <span>Session</span>
              <Badge variant="secondary">
                {session.sessionId ? session.sessionId.slice(0, 8) : "No session id"}
              </Badge>
              {session.city || session.country ? (
                <Badge variant="outline">
                  {[session.city, session.country].filter(Boolean).join(", ")}
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription>
              Started {formatDate(session.startedAt)} · Last active{" "}
              {formatDate(session.lastActiveAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {session.currentPage ? (
              <p className="text-xs text-muted-foreground">
                Page: {session.currentPage}
              </p>
            ) : null}
            <div className="space-y-3">
              {session.messages.map((message, index) => (
                <div key={message.id} className="space-y-2">
                  {index > 0 ? <Separator /> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        message.messageType === "question" ? "default" : "secondary"
                      }
                    >
                      {message.messageType}
                    </Badge>
                    {message.intent ? (
                      <Badge variant="outline">intent: {message.intent}</Badge>
                    ) : null}
                    {message.sentimentSnapshot ? (
                      <Badge variant="outline">{message.sentimentSnapshot}</Badge>
                    ) : null}
                    <span className="text-xs text-muted-foreground">
                      {formatDate(message.createdAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                  {message.messageType === "answer" &&
                  message.retrievedChunks.length > 0 ? (
                    <div className="rounded-md border p-3">
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Retrieved chunks
                        {message.similarity != null
                          ? ` · max similarity ${(message.similarity * 100).toFixed(0)}%`
                          : ""}
                      </p>
                      <ul className="space-y-2">
                        {message.retrievedChunks.map((chunk) => (
                          <li key={chunk.chunkId} className="text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium">
                                {chunk.pageTitle || "Untitled page"}
                              </span>
                              <span className="text-muted-foreground">
                                {(chunk.similarity * 100).toFixed(0)}%
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-3 text-muted-foreground">
                              {chunk.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
