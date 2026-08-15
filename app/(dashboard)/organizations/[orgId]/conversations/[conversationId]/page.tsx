import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, Smile, Target } from "lucide-react";

import { ConversationThread } from "@/components/conversations/conversation-thread";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getOrganizationById } from "@/lib/actions/organization";
import { isChatHistoryEnabled } from "@/lib/chat-history/feature-flag";
import { getConversationVisitorDetail } from "@/lib/chat-history/queries";

const SESSION_PAGE_SIZE = 10;

type VisitorConversationDetailPageProps = {
  params: Promise<{ orgId: string; conversationId: string }>;
  searchParams: Promise<{ page?: string }>;
};

export async function generateMetadata({
  params,
}: VisitorConversationDetailPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Visitor Conversations — ${organization.name}` : "Visitor Conversations",
  };
}

export default async function ConversationDetailPage({
  params,
  searchParams,
}: VisitorConversationDetailPageProps) {
  const { orgId, conversationId } = await params;
  const { page: pageParam } = await searchParams;
  const organization = await getOrganizationById(orgId);
  if (!organization || !isChatHistoryEnabled()) notFound();

  const detail = await getConversationVisitorDetail(orgId, conversationId);
  if (!detail) notFound();

  const totalSessions = detail.sessions.length;
  const totalPages = Math.max(1, Math.ceil(totalSessions / SESSION_PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam ?? "1") || 1));
  const pagedSessions = detail.sessions.slice(
    (page - 1) * SESSION_PAGE_SIZE,
    page * SESSION_PAGE_SIZE
  );

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Visitor conversation detail"
        description={detail.visitor.anonymousCookie}
        backHref={`/organizations/${orgId}/conversations`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Conversations", href: `/organizations/${orgId}/conversations` },
          { label: "Visitor detail" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {detail.visitor.city || detail.visitor.country ? (
              <Badge variant="secondary">
                {[detail.visitor.city, detail.visitor.country].filter(Boolean).join(", ")}
              </Badge>
            ) : null}
            {detail.visitor.isReturning ? (
              <Badge variant="outline">Returning visitor</Badge>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Messages" value={detail.summary.messageCount} icon={MessagesSquare} />
        <StatCard
          label="Sentiment"
          value={detail.summary.sentimentSnapshot ?? "—"}
          icon={Smile}
        />
        <StatCard
          label="Lead score"
          value={
            detail.summary.leadScoreSnapshot != null
              ? Math.round(Number(detail.summary.leadScoreSnapshot))
              : "—"
          }
          icon={Target}
        />
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>Visitor ID: {detail.visitor.visitorId}</span>
        <span>Visits: {detail.visitor.visitCount}</span>
        <span>Sessions: {detail.summary.sessionCount}</span>
        <span>Conversations: {detail.summary.conversationCount}</span>
      </div>

      <ConversationThread sessions={pagedSessions} />

      {totalSessions > 0 ? (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            render={
              <Link
                href={`/organizations/${orgId}/conversations/${conversationId}?page=${page - 1}`}
              />
            }
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Showing {pagedSessions.length} of {totalSessions}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            render={
              <Link
                href={`/organizations/${orgId}/conversations/${conversationId}?page=${page + 1}`}
              />
            }
          >
            Next
          </Button>
        </div>
      ) : null}
    </FadeIn>
  );
}
