import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpen, Gauge, MessageSquareWarning, Puzzle } from "lucide-react";

import { KbAnalyticsView } from "@/components/analytics/kb-analytics";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { getOrganizationById } from "@/lib/actions/organization";
import { getKbInsights } from "@/lib/analytics/kb-insights";

type KbAnalyticsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: KbAnalyticsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `KB insights — ${organization.name}` : "KB insights",
    description: "Knowledge base coverage, usage, and gap analysis",
  };
}

export default async function KbAnalyticsPage({ params }: KbAnalyticsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const insights = await getKbInsights(orgId, { unusedDays: 30 });

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="KB insights"
        description="Page and chunk usage, answer coverage, and knowledge gaps"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "KB insights" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Answer coverage"
          value={`${insights.totals.coveragePercentage}%`}
          description={`${insights.totals.totalAnswers} total answers`}
          icon={Gauge}
        />
        <StatCard
          label="Pages with content"
          value={insights.totals.totalPages}
          icon={BookOpen}
        />
        <StatCard
          label="Chunks indexed"
          value={insights.totals.totalChunks}
          description={`${insights.totals.totalRetrievals} total retrievals`}
          icon={Puzzle}
        />
        <StatCard
          label="No-answer responses"
          value={insights.totals.noAnswerCount}
          icon={MessageSquareWarning}
        />
      </div>

      <KbAnalyticsView insights={insights} />
    </FadeIn>
  );
}
