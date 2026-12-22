import Link from "next/link";
import { AlertTriangle, FileWarning, Lightbulb } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { KbInsights } from "@/lib/analytics/kb-insights";

type Props = {
  insights: KbInsights;
};

export function KbAnalyticsView({ insights }: Props) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Most used pages</CardTitle>
            <CardDescription>Pages ranked by retrieval count</CardDescription>
          </CardHeader>
          <CardContent>
            {insights.mostUsedPages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No retrievals logged yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Page</TableHead>
                    <TableHead className="text-right">Retrievals</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {insights.mostUsedPages.map((page) => (
                    <TableRow key={page.pageId}>
                      <TableCell className="max-w-70 truncate">
                        <Link
                          href={page.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {page.title}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">{page.retrievals}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileWarning className="size-4" />
              Unused pages
            </CardTitle>
            <CardDescription>
              No retrievals in the last {insights.unusedDaysWindow} days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {insights.unusedPages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {insights.mostUsedPages.length === 0
                  ? "No retrievals logged yet."
                  : "Every page has been retrieved recently."}
              </p>
            ) : (
              <div className="space-y-2">
                {insights.unusedPages.map((page) => (
                  <div
                    key={page.pageId}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                  >
                    <Link
                      href={page.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-sm hover:underline"
                    >
                      {page.title}
                    </Link>
                    <Badge variant="outline" className="shrink-0">
                      Unused
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Most retrieved chunks</CardTitle>
          <CardDescription>
            Highest-signal content passages driving answers
          </CardDescription>
        </CardHeader>
        <CardContent>
          {insights.mostRetrievedChunks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No chunk retrievals yet.</p>
          ) : (
            <div className="space-y-3">
              {insights.mostRetrievedChunks.map((chunk) => (
                <div key={chunk.chunkId} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{chunk.pageTitle}</span>
                    <Badge variant="outline">{chunk.retrievals} retrievals</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {chunk.contentPreview}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle className="size-4" />
              Failed answers
            </CardTitle>
            <CardDescription>
              Questions the bot could not answer ({insights.failedAnswers.count} total)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {insights.failedAnswers.recentQuestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No unanswered questions recorded.
              </p>
            ) : (
              <ul className="space-y-2">
                {insights.failedAnswers.recentQuestions.map((question, index) => (
                  <li
                    key={`${question}-${index}`}
                    className="rounded-lg border px-3 py-2 text-sm text-muted-foreground"
                  >
                    {question}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Top missing questions</CardTitle>
            <CardDescription>
              Clustered by normalized text — the biggest knowledge gaps
            </CardDescription>
          </CardHeader>
          <CardContent>
            {insights.topMissingQuestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No knowledge gaps detected.</p>
            ) : (
              <div className="space-y-2">
                {insights.topMissingQuestions.map((cluster) => (
                  <div
                    key={cluster.question}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                  >
                    <span className="truncate text-sm">{cluster.question}</span>
                    <Badge variant="outline" className="shrink-0">
                      {cluster.count}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Lightbulb className="size-4" />
            Missing documentation suggestions
          </CardTitle>
          <CardDescription>
            Suggested docs to write, derived from the top knowledge gaps above
          </CardDescription>
        </CardHeader>
        <CardContent>
          {insights.missingDocumentationSuggestions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No suggestions yet. They appear once unanswered questions are logged.
            </p>
          ) : (
            <ul className="space-y-2">
              {insights.missingDocumentationSuggestions.map((suggestion, index) => (
                <li
                  key={index}
                  className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span>{suggestion}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
