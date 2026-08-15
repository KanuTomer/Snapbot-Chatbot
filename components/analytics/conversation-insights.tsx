import Link from "next/link";
import { Globe2 } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ConversationInsights, CountRow } from "@/lib/analytics/insights";

type Props = {
  orgId: string;
  insights: ConversationInsights;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function CountList({
  title,
  description,
  items,
}: {
  title: string;
  description: string;
  items: CountRow[];
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
              >
                <span className="truncate text-sm">{item.label}</span>
                <Badge variant="outline" className="shrink-0">
                  {item.count}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ConversationInsightsView({ orgId, insights }: Props) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <CountList
          title="Top questions"
          description="Most frequently asked questions across all visitors"
          items={insights.topQuestions}
        />
        <CountList
          title="Top keywords"
          description="Extracted keywords from qualification analysis"
          items={insights.topKeywords}
        />
        <CountList
          title="Intent distribution"
          description="Detected visitor intents"
          items={insights.intents}
        />
        <CountList
          title="Sentiment distribution"
          description="Visitor sentiment across conversations"
          items={insights.sentiments}
        />
        <CountList
          title="Buying stage funnel"
          description="Where visitors sit in the buying journey"
          items={insights.buyingStages}
        />
        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-sm">Top locations</CardTitle>
              <CardDescription>Country breakdown, compact view</CardDescription>
            </div>
            <Link
              href={`/organizations/${orgId}/analytics`}
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              <Globe2 className="size-3.5" />
              Full geo analytics
            </Link>
          </CardHeader>
          <CardContent>
            {insights.topCountries.length === 0 ? (
              <p className="text-sm text-muted-foreground">No geo data yet.</p>
            ) : (
              <div className="space-y-2">
                {insights.topCountries.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span>{row.label}</span>
                      <span className="text-muted-foreground">
                        {row.count} ({row.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, row.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Campaign performance</CardTitle>
          <CardDescription>
            UTM source × campaign, joined with lead scores and captured contacts
          </CardDescription>
        </CardHeader>
        <CardContent>
          {insights.campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No UTM-tagged sessions yet. Add utm_source/utm_campaign to your links to
              track campaign performance.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Sessions</TableHead>
                  <TableHead>Visitors</TableHead>
                  <TableHead>Contacts</TableHead>
                  <TableHead>Scored leads</TableHead>
                  <TableHead>Avg score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {insights.campaigns.map((row) => (
                  <TableRow key={`${row.utmSource}-${row.utmCampaign}`}>
                    <TableCell className="font-medium">{row.utmSource}</TableCell>
                    <TableCell>{row.utmCampaign}</TableCell>
                    <TableCell>{row.sessions}</TableCell>
                    <TableCell>{row.visitors}</TableCell>
                    <TableCell>{row.contacts}</TableCell>
                    <TableCell>{row.scoredLeads}</TableCell>
                    <TableCell>{row.avgScore ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Returning visitors</CardTitle>
          <CardDescription>Visitors who came back for another session</CardDescription>
        </CardHeader>
        <CardContent>
          {insights.returningVisitors.length === 0 ? (
            <p className="text-sm text-muted-foreground">No returning visitors yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Visitor</TableHead>
                  <TableHead>Visits</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Last visit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {insights.returningVisitors.map((row) => (
                  <TableRow key={row.visitorId}>
                    <TableCell>
                      <Link
                        href={`/organizations/${orgId}/visitors/${row.visitorId}`}
                        className="font-medium hover:underline"
                      >
                        {row.anonymousCookie}
                      </Link>
                    </TableCell>
                    <TableCell>{row.visitCount}</TableCell>
                    <TableCell>{row.country ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(row.lastVisitAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
