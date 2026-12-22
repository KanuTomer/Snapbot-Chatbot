import type { Metadata } from "next";
import {
  Brain,
  Building2,
  DollarSign,
  Flame,
  SmilePlus,
  Target,
  UserRoundCheck,
} from "lucide-react";
import { notFound } from "next/navigation";

import { QualificationAnalyticsView } from "@/components/analytics/qualification-analytics";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getOrganizationById } from "@/lib/actions/organization";
import { getLeadsInbox } from "@/lib/qualification/leads-inbox";
import { getQualificationAnalytics } from "@/lib/qualification/queries";

type PageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function pick(
  params: Record<string, string | string[] | undefined>,
  key: string
) {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization
      ? `Lead intelligence - ${organization.name}`
      : "Lead intelligence",
    description: "Qualification analytics and lead scoring",
  };
}

export default async function QualificationAnalyticsPage({
  params,
  searchParams,
}: PageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const query = await searchParams;
  const filters = {
    from: pick(query, "from") ?? null,
    to: pick(query, "to") ?? null,
    country: pick(query, "country") ?? null,
    intent: pick(query, "intent") ?? null,
    sentiment: pick(query, "sentiment") ?? null,
    leadCategory: pick(query, "leadCategory") ?? null,
    buyingStage: pick(query, "buyingStage") ?? null,
    minScore: pick(query, "minScore") ? Number(pick(query, "minScore")) : null,
  };

  const [analytics, inbox] = await Promise.all([
    getQualificationAnalytics(orgId, filters),
    getLeadsInbox(orgId, {
      from: filters.from,
      to: filters.to,
      country: filters.country,
      leadCategory: filters.leadCategory,
      minScore: filters.minScore,
      includeTestSources: pick(query, "includeTests") === "1",
    }),
  ]);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Lead intelligence"
        description="Qualification turns, lead scores, and visitor buying signals"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Lead intelligence" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
        <StatCard
          label="Analyzed turns"
          value={analytics.totals.analyzedTurns}
          icon={Brain}
        />
        <StatCard
          label="Qualified visitors"
          value={analytics.totals.visitors}
          icon={UserRoundCheck}
        />
        <StatCard
          label="Actionable leads"
          value={analytics.totals.actionableLeads}
          icon={Target}
        />
        <StatCard
          label="Demo requests"
          value={analytics.totals.demoRequests}
          icon={Flame}
        />
        <StatCard
          label="Pricing interest"
          value={analytics.totals.pricingInterest}
          icon={DollarSign}
        />
        <StatCard
          label="Enterprise leads"
          value={analytics.totals.enterpriseLeads}
          icon={Building2}
        />
        <StatCard
          label="Returning visitors"
          value={analytics.totals.returningVisitors}
          icon={SmilePlus}
        />
      </div>

      <form className="grid gap-3 rounded-xl border p-4 md:grid-cols-4 xl:grid-cols-9">
        <Input
          type="date"
          name="from"
          defaultValue={pick(query, "from")?.slice(0, 10)}
        />
        <Input
          type="date"
          name="to"
          defaultValue={pick(query, "to")?.slice(0, 10)}
        />
        <Input
          name="country"
          placeholder="Country"
          defaultValue={pick(query, "country")}
        />
        <Input
          name="intent"
          placeholder="Intent"
          defaultValue={pick(query, "intent")}
        />
        <Input
          name="sentiment"
          placeholder="Sentiment"
          defaultValue={pick(query, "sentiment")}
        />
        <Input
          name="leadCategory"
          placeholder="Lead category"
          defaultValue={pick(query, "leadCategory")}
        />
        <Input
          name="buyingStage"
          placeholder="Buying stage"
          defaultValue={pick(query, "buyingStage")}
        />
        <Input
          name="minScore"
          placeholder="Min score"
          defaultValue={pick(query, "minScore")}
        />
        <Button type="submit" variant="outline" size="sm" className="w-full">
          Apply filters
        </Button>
      </form>

      <QualificationAnalyticsView
        orgId={orgId}
        analytics={analytics}
        inbox={inbox}
      />
    </FadeIn>
  );
}
