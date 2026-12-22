import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Globe2, MapPin, Navigation } from "lucide-react";

import { getOrganizationById } from "@/lib/actions/organization";
import { GeoAnalyticsTables } from "@/components/analytics/geo-analytics-tables";
import { AnalyticsOffNotice } from "@/components/analytics/analytics-off-notice";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { getGeoAnalytics } from "@/lib/visitor-sessions/geo-analytics";
import { isWidgetVisitorSessionsEnabled } from "@/lib/visitor-sessions/feature-flag";
import { isWidgetGeoIpEnabled } from "@/lib/visitor-sessions/geoip/feature-flag";

type AnalyticsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: AnalyticsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization
      ? `Analytics — ${organization.name}`
      : "Visitor analytics",
    description: "Visitor geo analytics",
  };
}

export default async function OrganizationAnalyticsPage({
  params,
}: AnalyticsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const enabled =
    isWidgetVisitorSessionsEnabled() && isWidgetGeoIpEnabled();
  const now = new Date();
  const analytics = enabled
    ? await getGeoAnalytics(orgId)
    : {
        topCountries: [],
        topCities: [],
        heatmap: [],
        from: new Date(
          now.getTime() - 30 * 24 * 60 * 60 * 1000
        ).toISOString(),
        to: now.toISOString(),
      };

  const countryTotal = analytics.topCountries.reduce(
    (sum, row) => sum + row.count,
    0
  );

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Visitor analytics"
        description="Geo insights from widget visitors and sessions"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Analytics" },
        ]}
      />
      {organization.analytics_enabled === false && <AnalyticsOffNotice orgId={orgId} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Countries"
          value={analytics.topCountries.length}
          icon={Globe2}
        />
        <StatCard
          label="Cities"
          value={analytics.topCities.length}
          icon={MapPin}
        />
        <StatCard
          label="Heatmap points"
          value={analytics.heatmap.length}
          description={`${countryTotal} geo-tagged sessions`}
          icon={Navigation}
        />
      </div>

      {!enabled ? (
        <p className="text-sm text-muted-foreground">
          Visitor geo analytics is currently disabled.
        </p>
      ) : (
        <GeoAnalyticsTables
          topCountries={analytics.topCountries}
          topCities={analytics.topCities}
          heatmap={analytics.heatmap}
        />
      )}
    </FadeIn>
  );
}
