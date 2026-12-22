import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, Users, Waypoints } from "lucide-react";

import { ConversationsTable } from "@/components/conversations/conversations-table";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getOrganizationById } from "@/lib/actions/organization";
import { isChatHistoryEnabled } from "@/lib/chat-history/feature-flag";
import { listConversationVisitors } from "@/lib/chat-history/queries";

type ConversationsPageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
};

export async function generateMetadata({
  params,
}: ConversationsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Conversations — ${organization.name}` : "Conversations",
  };
}

export default async function ConversationsPage({
  params,
  searchParams,
}: ConversationsPageProps) {
  const { orgId } = await params;
  const { q, page: pageParam } = await searchParams;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const page = Math.max(1, Number(pageParam ?? "1") || 1);
  const enabled = isChatHistoryEnabled();
  const result = enabled
    ? await listConversationVisitors(orgId, { q, page, pageSize: 20 })
    : { items: [], total: 0, page: 1, pageSize: 20 };

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const totalSessions = result.items.reduce((sum, item) => sum + item.sessionCount, 0);
  const totalMessages = result.items.reduce((sum, item) => sum + item.messageCount, 0);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Conversations"
        description="Unique visitors and their session-wise chat history"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Conversations" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Unique visitors" value={result.total} icon={Users} />
        <StatCard label="Sessions" value={totalSessions} icon={Waypoints} />
        <StatCard label="Messages" value={totalMessages} icon={MessagesSquare} />
      </div>

      <form className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search visitor messages..."
          className="max-w-md"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {q ? (
          <Button
            variant="ghost"
            render={<Link href={`/organizations/${orgId}/conversations`} />}
          >
            Clear
          </Button>
        ) : null}
      </form>

      {!enabled ? (
        <p className="text-sm text-muted-foreground">
          Chat history is currently disabled.
        </p>
      ) : (
        <>
          <ConversationsTable orgId={orgId} items={result.items} />
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={result.page <= 1}
              render={
                <Link
                  href={`/organizations/${orgId}/conversations?page=${result.page - 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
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
                  href={`/organizations/${orgId}/conversations?page=${result.page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                />
              }
            >
              Next
            </Button>
          </div>
        </>
      )}
    </FadeIn>
  );
}
