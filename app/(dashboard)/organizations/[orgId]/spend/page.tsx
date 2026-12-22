import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleDollarSign, Clock, FlaskConical, History, Wallet } from "lucide-react";

import { getOrganizationById } from "@/lib/actions/organization";
import type { AiUsageKind } from "@/lib/ai-usage/record";
import { formatUsd, getOrgSpendSummary } from "@/lib/ai-usage/spend";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { SpendCycleControl } from "@/components/spend/spend-cycle-control";
import { SpendTrackingControl } from "@/components/spend/spend-tracking-control";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

type SpendPageProps = {
  params: Promise<{ orgId: string }>;
};

const KIND_LABELS: Record<AiUsageKind, string> = {
  chat: "Chat answers",
  chat_fallback: "Chat answers (retry)",
  query_embedding: "Question search",
  index_embedding: "Knowledge indexing",
  qualification: "Lead analysis",
  faq: "FAQ generation",
};

const istDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const istDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
});

function formatIst(value: string): string {
  return `${istDateTime.format(new Date(value))} IST`;
}

const tokens = new Intl.NumberFormat("en-IN");

export async function generateMetadata({
  params,
}: SpendPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization ? `AI spend — ${organization.name}` : "AI spend",
    description: "AI cost for this organization",
  };
}

export default async function OrganizationSpendPage({ params }: SpendPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const summary = await getOrgSpendSummary(orgId);
  const running = summary.runningSince !== null;
  const started = summary.windowCount > 0;
  const canManage = ["owner", "admin"].includes(organization.role);
  const cycleLabel = summary.cycleStartedAt
    ? `Since ${formatIst(summary.cycleStartedAt)}`
    : "Since tracking first started";

  const status = running
    ? `Tracking since ${formatIst(summary.runningSince!)}`
    : summary.lastPausedAt
      ? `Paused since ${formatIst(summary.lastPausedAt)}`
      : "Not started";

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="AI spend"
        description="Vertex AI cost in USD. Only usage while tracking is running counts, and Chat tester messages never do."
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "AI spend" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>{status}</CardTitle>
          <CardDescription>
            Start tracking when billing for this client begins. Pause stops counting; resume
            starts a new period. Usage is always recorded, but only tracked periods count.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SpendTrackingControl
            orgId={orgId}
            running={running}
            started={started}
            canManage={canManage}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cycles</CardTitle>
          <CardDescription>
            A cycle is the period you report on. Monthly cycles restart on the chosen day (IST);
            Clear ends the current one early. Usage records are always kept.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SpendCycleControl
            orgId={orgId}
            mode={summary.cycleMode}
            day={summary.cycleDay}
            canManage={canManage}
            canClear={organization.role === "owner"}
          />
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="This cycle"
          value={formatUsd(summary.cycleUsd)}
          description={cycleLabel}
          icon={Clock}
        />
        <StatCard
          label="Total tracked"
          value={formatUsd(summary.trackedUsd)}
          description={`Across ${summary.windowCount} tracked period${summary.windowCount === 1 ? "" : "s"}`}
          icon={Wallet}
        />
        <StatCard
          label="Not tracked"
          value={formatUsd(summary.untrackedUsd)}
          description="Used while paused or before tracking started"
          icon={History}
        />
        <StatCard
          label="Chat tester"
          value={formatUsd(summary.testerUsd)}
          description="This cycle, not counted as spend"
          icon={FlaskConical}
        />
      </div>

      {(summary.unpricedEvents > 0 || summary.estimatedEvents > 0) && (
        <Alert>
          <AlertDescription>
            {summary.unpricedEvents > 0 &&
              `${summary.unpricedEvents} tracked call${summary.unpricedEvents === 1 ? " uses a model" : "s use models"} with no price set, so they are counted as $0. `}
            {summary.estimatedEvents > 0 &&
              `${summary.estimatedEvents} tracked call${summary.estimatedEvents === 1 ? " has" : "s have"} estimated token counts.`}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>By type</CardTitle>
            <CardDescription>This cycle&apos;s spend split by what the AI was used for</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.byKind.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tracked usage yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Calls</TableHead>
                    <TableHead className="text-right">Tokens in / out</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.byKind.map((row) => (
                    <TableRow key={row.kind}>
                      <TableCell>{KIND_LABELS[row.kind] ?? row.kind}</TableCell>
                      <TableCell className="text-right">{tokens.format(row.events)}</TableCell>
                      <TableCell className="text-right">
                        {tokens.format(row.inputTokens)} / {tokens.format(row.outputTokens)}
                      </TableCell>
                      <TableCell className="text-right">{formatUsd(row.usd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Daily</CardTitle>
            <CardDescription>This cycle&apos;s spend per day (IST), last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.daily.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tracked usage in the last 30 days.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead className="text-right">Calls</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.daily.map((row) => (
                    <TableRow key={row.day}>
                      <TableCell>{istDay.format(new Date(`${row.day}T12:00:00+05:30`))}</TableCell>
                      <TableCell className="text-right">{tokens.format(row.events)}</TableCell>
                      <TableCell className="text-right">{formatUsd(row.usd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {summary.pastCycles.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Past cycles</CardTitle>
            <CardDescription>Tracked spend in each finished cycle (IST)</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Ended</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.pastCycles.map((cycle) => (
                  <TableRow key={cycle.startedAt}>
                    <TableCell>{formatIst(cycle.startedAt)}</TableCell>
                    <TableCell>{formatIst(cycle.endedAt)}</TableCell>
                    <TableCell className="text-right">{tokens.format(cycle.events)}</TableCell>
                    <TableCell className="text-right">{formatUsd(cycle.usd)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CircleDollarSign className="size-3.5" />
        Costs use Vertex AI standard rates per model. Thinking tokens are billed at the output
        rate.
      </p>
    </FadeIn>
  );
}
