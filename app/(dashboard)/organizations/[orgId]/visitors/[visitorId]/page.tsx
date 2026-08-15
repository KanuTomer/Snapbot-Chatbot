import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MessagesSquare, Target, Waypoints } from "lucide-react";

import { VisitorDetailView } from "@/components/visitors/visitor-detail-view";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Badge } from "@/components/ui/badge";
import { getOrganizationById } from "@/lib/actions/organization";
import { getVisitorDetail } from "@/lib/visitors/queries";

type VisitorDetailPageProps = {
  params: Promise<{ orgId: string; visitorId: string }>;
};

export async function generateMetadata({
  params,
}: VisitorDetailPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Visitor 360 — ${organization.name}` : "Visitor 360",
  };
}

export default async function VisitorDetailPage({ params }: VisitorDetailPageProps) {
  const { orgId, visitorId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const detail = await getVisitorDetail(orgId, visitorId);
  if (!detail) notFound();

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Visitor 360"
        description={detail.visitor.anonymousCookie}
        backHref={`/organizations/${orgId}/visitors`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Visitors", href: `/organizations/${orgId}/visitors` },
          { label: "Visitor 360" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {detail.visitor.city || detail.visitor.country ? (
              <Badge variant="secondary">
                {[detail.visitor.city, detail.visitor.country].filter(Boolean).join(", ")}
              </Badge>
            ) : null}
            {detail.visitor.isReturning ? (
              <Badge variant="outline">returning visitor</Badge>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Sessions" value={detail.summary.sessionCount} icon={Waypoints} />
        <StatCard label="Messages" value={detail.summary.messageCount} icon={MessagesSquare} />
        <StatCard
          label="Lead score"
          value={detail.leadScore ? detail.leadScore.score : "—"}
          description={detail.leadScore?.leadCategory ?? undefined}
          icon={Target}
        />
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>Visitor ID: {detail.visitor.visitorId}</span>
        <span>Visits: {detail.visitor.visitCount}</span>
        <span>Conversations: {detail.summary.conversationCount}</span>
      </div>

      <VisitorDetailView detail={detail} />
    </FadeIn>
  );
}
