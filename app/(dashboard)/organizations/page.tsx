import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ChevronRight, CircleDollarSign, Users } from "lucide-react";

import { getUserOrganizations } from "@/lib/actions/organization";
import { formatUsd, getSpendByOrganization } from "@/lib/ai-usage/spend";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { NewProjectDialog } from "@/components/organizations/new-project-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Projects",
  description: "Every client chatbot the team runs",
};

const LIVE_WITHIN_MS = 7 * 24 * 60 * 60 * 1000;

/** The latest widget sighting per project, from widget_last_seen. */
async function getLastSeenByOrg(orgIds: string[]): Promise<Map<string, string>> {
  const seen = new Map<string, string>();
  if (orgIds.length === 0) return seen;
  const { data } = await createAdminClient()
    .from("widget_last_seen")
    .select("organization_id, last_seen_at")
    .in("organization_id", orgIds);
  for (const row of data ?? []) {
    const current = seen.get(row.organization_id);
    if (!current || row.last_seen_at > current) seen.set(row.organization_id, row.last_seen_at);
  }
  return seen;
}

function widgetStatus(lastSeenAt: string | undefined): { label: string; live: boolean } {
  if (!lastSeenAt) return { label: "Not installed", live: false };
  const live = Date.now() - new Date(lastSeenAt).getTime() < LIVE_WITHIN_MS;
  return { label: live ? "Live" : "Not seen this week", live };
}

export default async function OrganizationsPage() {
  const organizations = await getUserOrganizations();
  const orgIds = organizations.map((org) => org.id);
  const [spend, lastSeen, { count: staffCount }] = await Promise.all([
    getSpendByOrganization(orgIds),
    getLastSeenByOrg(orgIds),
    createAdminClient()
      .from("staff")
      .select("email", { count: "exact", head: true })
      .is("disabled_at", null),
  ]);
  const trackedUsd = [...spend.values()].reduce((sum, row) => sum + row.trackedUsd, 0);
  const liveCount = orgIds.filter((id) => widgetStatus(lastSeen.get(id)).live).length;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Projects"
        description="Every client chatbot the team runs"
        actions={<NewProjectDialog />}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Projects"
          value={organizations.length}
          description={`${liveCount} with the widget live`}
          icon={Building2}
        />
        <StatCard
          label="Team members"
          value={staffCount ?? 0}
          description="Active on the team list"
          icon={Users}
        />
        <StatCard
          label="AI spend tracked"
          value={formatUsd(trackedUsd)}
          description="All projects, tracked periods only"
          icon={CircleDollarSign}
        />
      </div>

      {organizations.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Create your first project"
          description="A project is one client chatbot: its knowledge, assistant, widget and spend."
          action={<NewProjectDialog />}
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Project</TableHead>
                  <TableHead>Widget</TableHead>
                  <TableHead>Analytics</TableHead>
                  <TableHead>Spend tracking</TableHead>
                  <TableHead className="text-right">Current period</TableHead>
                  <TableHead className="text-right">Total tracked</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {organizations.map((org) => {
                  const row = spend.get(org.id);
                  const running = Boolean(row?.runningSince);
                  const widget = widgetStatus(lastSeen.get(org.id));
                  return (
                    <TableRow key={org.id} className="group">
                      <TableCell className="pl-4">
                        <Link
                          href={`/organizations/${org.id}`}
                          className="font-medium hover:underline"
                        >
                          {org.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">/{org.slug}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={widget.live ? "secondary" : "outline"}>
                          {widget.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {org.analytics_enabled ? "On" : "Off"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {running ? "Tracking" : "Not tracking"}
                      </TableCell>
                      <TableCell className="text-right">
                        {running ? formatUsd(row?.currentWindowUsd ?? 0) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link href={`/organizations/${org.id}/spend`} className="hover:underline">
                          {formatUsd(row?.trackedUsd ?? 0)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/organizations/${org.id}`}
                          aria-label={`Open ${org.name}`}
                          className="text-muted-foreground group-hover:text-foreground"
                        >
                          <ChevronRight className="size-4" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </FadeIn>
  );
}
