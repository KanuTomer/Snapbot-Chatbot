import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, UserCheck, Users, Waypoints } from "lucide-react";

import { VisitorsTable } from "@/components/visitors/visitors-table";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getOrganizationById } from "@/lib/actions/organization";
import { listVisitors } from "@/lib/visitors/queries";

type VisitorsPageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
};

export async function generateMetadata({
  params,
}: VisitorsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Visitors — ${organization.name}` : "Visitors",
  };
}

export default async function VisitorsPage({
  params,
  searchParams,
}: VisitorsPageProps) {
  const { orgId } = await params;
  const { q, page: pageParam } = await searchParams;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const page = Math.max(1, Number(pageParam ?? "1") || 1);
  const result = await listVisitors(orgId, { q, page, pageSize: 20 });

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const totalSessions = result.items.reduce((sum, item) => sum + item.sessionCount, 0);
  const totalMessages = result.items.reduce((sum, item) => sum + item.messageCount, 0);
  const contactsOnPage = result.items.filter((item) => item.hasContact).length;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Visitors"
        description="Every widget visitor with sessions, messages, and lead signal in one view"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Visitors" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Visitors" value={result.total} icon={Users} />
        <StatCard label="Sessions (page)" value={totalSessions} icon={Waypoints} />
        <StatCard label="Messages (page)" value={totalMessages} icon={MessagesSquare} />
        <StatCard label="With contact (page)" value={contactsOnPage} icon={UserCheck} />
      </div>

      <form className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search by cookie, email, phone, or name..."
          className="max-w-md"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {q ? (
          <Button
            variant="ghost"
            render={<Link href={`/organizations/${orgId}/visitors`} />}
          >
            Clear
          </Button>
        ) : null}
      </form>

      <VisitorsTable orgId={orgId} items={result.items} />

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={result.page <= 1}
          render={
            <Link
              href={`/organizations/${orgId}/visitors?page=${result.page - 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            />
          }
        >
          Previous
        </Button>
        <span className="text-xs text-muted-foreground">
          Showing {result.items.length} of {result.total}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={result.page >= totalPages}
          render={
            <Link
              href={`/organizations/${orgId}/visitors?page=${result.page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            />
          }
        >
          Next
        </Button>
      </div>
    </FadeIn>
  );
}
