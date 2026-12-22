import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpCircle, Megaphone, RotateCcw, SmilePlus } from "lucide-react";

import { ConversationInsightsView } from "@/components/analytics/conversation-insights";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { getOrganizationById } from "@/lib/actions/organization";
import { getConversationInsights } from "@/lib/analytics/insights";

type InsightsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: InsightsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Conversation insights — ${organization.name}` : "Conversation insights",
    description: "Top questions, keywords, intent, sentiment, and campaign performance",
  };
}

export default async function ConversationInsightsPage({ params }: InsightsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const insights = await getConversationInsights(orgId);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Conversation insights"
        description="Aggregated questions, intent, sentiment, and campaign signal across all visitors"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Insights" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Questions asked"
          value={insights.totals.totalQuestions}
          icon={HelpCircle}
        />
        <StatCard
          label="Unique questions"
          value={insights.totals.uniqueQuestions}
          icon={SmilePlus}
        />
        <StatCard
          label="Returning visitors"
          value={insights.totals.returningVisitors}
          icon={RotateCcw}
        />
        <StatCard
          label="Campaigns tracked"
          value={insights.totals.campaignsTracked}
          icon={Megaphone}
        />
      </div>

      <ConversationInsightsView orgId={orgId} insights={insights} />
    </FadeIn>
  );
}
