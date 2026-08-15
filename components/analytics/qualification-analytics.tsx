"use client";

import Link from "next/link";

import { LeadStatusSelect } from "@/components/analytics/lead-status-select";
import { WhatsAppConnectButton } from "@/components/analytics/whatsapp-connect-button";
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
import {
  LEAD_STATUS_BADGE_VARIANT,
  LEAD_STATUS_LABELS,
} from "@/lib/qualification/lead-status";
import type {
  ChatHeatmapCell,
  QualificationAnalytics,
} from "@/lib/qualification/queries";
import type { LeadsInboxResult } from "@/lib/qualification/leads-inbox";

type Props = {
  orgId: string;
  analytics: QualificationAnalytics;
  inbox: LeadsInboxResult;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function SimpleList({
  title,
  description,
  items,
}: {
  title: string;
  description: string;
  items: Array<{ label: string; count: number }>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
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
                className="flex items-center justify-between rounded-lg border px-3 py-2"
              >
                <span className="text-sm">{item.label}</span>
                <Badge variant="outline">{item.count}</Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ChatHeatmapTable({ cells }: { cells: ChatHeatmapCell[] }) {
  const countByKey = new Map(
    cells.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count])
  );
  const max = cells.reduce((acc, cell) => Math.max(acc, cell.count), 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chat activity heatmap</CardTitle>
        <CardDescription>
          Message density by weekday and hour (UTC)
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {cells.length === 0 ? (
          <p className="text-sm text-muted-foreground">No chat activity yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                {Array.from({ length: 24 }, (_, hour) => (
                  <TableHead key={hour} className="px-1 text-center text-[10px]">
                    {hour}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {WEEKDAYS.map((label, weekday) => (
                <TableRow key={label}>
                  <TableCell className="whitespace-nowrap text-xs font-medium">
                    {label}
                  </TableCell>
                  {Array.from({ length: 24 }, (_, hour) => {
                    const count = countByKey.get(`${weekday}-${hour}`) ?? 0;
                    const intensity = max > 0 ? count / max : 0;
                    return (
                      <TableCell
                        key={`${weekday}-${hour}`}
                        className="px-1 text-center text-[10px]"
                        title={`${label} ${hour}:00 — ${count} messages`}
                        style={{
                          backgroundColor:
                            count > 0
                              ? `rgba(99, 102, 241, ${0.15 + intensity * 0.7})`
                              : undefined,
                        }}
                      >
                        {count || ""}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function scoringBadgeLabel(badge: LeadsInboxResult["leads"][number]["scoringBadge"]) {
  switch (badge) {
    case "scoring_pending":
      return "Scoring pending";
    case "not_trackable":
      return "Not trackable for scoring";
    default:
      return null;
  }
}

export function QualificationAnalyticsView({ orgId, analytics, inbox }: Props) {
  const leads = inbox.leads;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Contacts captured</CardDescription>
            <CardTitle className="text-2xl">{inbox.totals.contactsCaptured}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Scored leads</CardDescription>
            <CardTitle className="text-2xl">{inbox.totals.scoredLeads}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unique visitors</CardDescription>
            <CardTitle className="text-2xl">{inbox.totals.uniqueVisitors}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Scoring pending</CardDescription>
            <CardTitle className="text-2xl">{inbox.totals.scoringPending}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Leads inbox</CardTitle>
          <CardDescription>
            Widget contacts with email/phone. Scores join when available —
            dashboard/API test chats are excluded by default.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {leads.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No widget contacts yet. When visitors share email or phone on the
              live widget, they appear here even before scoring finishes.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Visitor</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Scoring</TableHead>
                  <TableHead>Lead status</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Intent</TableHead>
                  <TableHead>Stage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((lead) => {
                  const statusLabel = scoringBadgeLabel(lead.scoringBadge);
                  return (
                    <TableRow key={lead.visitorId}>
                      <TableCell>
                        <Link
                          href={`/organizations/${orgId}/analytics/qualification/${lead.visitorId}`}
                          className="font-mono text-xs text-primary hover:underline"
                        >
                          {lead.visitorId.slice(0, 8)}...
                        </Link>
                        {lead.actionable && (
                          <Badge variant="secondary" className="ml-2">
                            Actionable
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>{lead.name ?? "—"}</TableCell>
                      <TableCell className="max-w-35 truncate">
                        {lead.email ?? "—"}
                      </TableCell>
                      <TableCell>{lead.phone ?? "—"}</TableCell>
                      <TableCell>{lead.country ?? "—"}</TableCell>
                      <TableCell>{lead.leadCategory ?? "—"}</TableCell>
                      <TableCell>
                        {lead.score != null ? lead.score : "—"}
                      </TableCell>
                      <TableCell>
                        {statusLabel ? (
                          <Badge
                            variant={
                              lead.scoringBadge === "scoring_pending"
                                ? "outline"
                                : "secondary"
                            }
                          >
                            {statusLabel}
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Scored</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={LEAD_STATUS_BADGE_VARIANT[lead.leadStatus]}>
                            {LEAD_STATUS_LABELS[lead.leadStatus]}
                          </Badge>
                          <LeadStatusSelect
                            orgId={orgId}
                            visitorId={lead.visitorId}
                            value={lead.leadStatus}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <WhatsAppConnectButton
                          orgId={orgId}
                          visitorId={lead.visitorId}
                          phoneE164={lead.phoneE164}
                          visitorName={lead.name}
                        />
                      </TableCell>
                      <TableCell>{lead.intent ?? "—"}</TableCell>
                      <TableCell>{lead.buyingStage ?? "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ChatHeatmapTable cells={analytics.chatHeatmap ?? []} />

      <div className="grid gap-4 lg:grid-cols-2">
        <SimpleList
          title="Top questions"
          description="Most frequent qualification-driving questions"
          items={analytics.topQuestions}
        />
        <SimpleList
          title="Top keywords"
          description="Most frequent extracted keywords"
          items={analytics.topKeywords}
        />
        <SimpleList
          title="Intent analytics"
          description="Detected intents from recent qualified turns"
          items={analytics.intents}
        />
        <SimpleList
          title="Sentiment analytics"
          description="Visitor sentiment distribution"
          items={analytics.sentiments}
        />
        <SimpleList
          title="Buying stage funnel"
          description="Recent buying stage breakdown"
          items={analytics.buyingStages}
        />
        <SimpleList
          title="Lead categories"
          description="Cold, Warm, Hot, and Very Hot leads"
          items={analytics.leadCategories}
        />
      </div>
    </div>
  );
}
