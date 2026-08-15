import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Building2,
  CreditCard,
  Globe,
  Plus,
  Upload,
} from "lucide-react";

import {
  getKnowledgeStats,
  getRecentKnowledgePages,
} from "@/lib/actions/knowledge";
import { getImportJobs } from "@/lib/actions/import";
import { getUserOrganizations } from "@/lib/actions/organization";
import { createClient } from "@/lib/supabase/server";
import { getSubscription } from "@/lib/billing/usage";
import { DashboardKnowledgeSection } from "@/components/knowledge/dashboard-knowledge-section";
import { DashboardOrgGrid } from "@/components/dashboard/dashboard-org-grid";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { ImportStatusBadge } from "@/components/import/import-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ImportJob } from "@/types";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your dashboard overview",
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [organizations, knowledgeStats, recentPages, subscription] =
    await Promise.all([
      getUserOrganizations(),
      getKnowledgeStats(),
      getRecentKnowledgePages(6),
      user ? getSubscription(user.id) : Promise.resolve(null),
    ]);

  const recentJobs: (ImportJob & { orgName: string })[] = [];
  if (organizations.length > 0) {
    const jobBatches = await Promise.all(
      organizations.slice(0, 5).map(async (org) => {
        const jobs = await getImportJobs(org.id);
        return jobs.map((job) => ({ ...job, orgName: org.name }));
      })
    );
    recentJobs.push(
      ...jobBatches
        .flat()
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        .slice(0, 5)
    );
  }

  const ownedCount = organizations.filter((org) => org.role === "owner").length;
  const plan = subscription?.plan;
  const creditsMax = plan?.credits_monthly ?? 0;
  const creditsRemaining = Number(subscription?.credits_remaining ?? 0);
  const creditsPct =
    creditsMax > 0 ? (creditsRemaining / creditsMax) * 100 : 0;
  const firstOrgId = organizations[0]?.id;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Manage your organizations and workspace"
        actions={
          <Button render={<Link href="/organizations" />}>
            <Plus className="size-4" />
            New organization
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Organizations"
          value={organizations.length}
          description="Total organizations you belong to"
          icon={Building2}
        />
        <StatCard
          label="Owned"
          value={ownedCount}
          description="Organizations you own"
          icon={BarChart3}
        />
        <StatCard
          label="Knowledge pages"
          value={knowledgeStats.totalPages}
          description="Imported website content"
          icon={BookOpen}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" render={<Link href="/organizations" />}>
          <Plus className="size-3.5" />
          New org
        </Button>
        {firstOrgId && (
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/organizations/${firstOrgId}/imports`} />}
          >
            <Upload className="size-3.5" />
            Import site
          </Button>
        )}
        <Button variant="outline" size="sm" render={<Link href="/billing" />}>
          <CreditCard className="size-3.5" />
          Billing
        </Button>
      </div>

      {subscription && plan && (
        <Card size="sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Billing snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-lg font-semibold">{plan.name}</p>
              <p className="text-sm text-muted-foreground">
                {creditsRemaining.toFixed(0)} of {creditsMax} credits remaining
              </p>
            </div>
            <div className="w-full sm:max-w-xs">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, creditsPct)}%` }}
                />
              </div>
              <Link
                href="/billing"
                className="mt-1 inline-block text-xs text-primary hover:underline"
              >
                View billing →
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {recentJobs.length > 0 && (
        <Section title="Recent imports" description="Latest website import jobs">
          <div className="divide-y rounded-lg border">
            {recentJobs.map((job) => (
              <Link
                key={job.id}
                href={`/organizations/${job.organization_id}/imports`}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm transition-colors hover:bg-muted/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Globe className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{job.source_url}</p>
                    <p className="text-xs text-muted-foreground">{job.orgName}</p>
                  </div>
                </div>
                <ImportStatusBadge status={job.status} />
              </Link>
            ))}
          </div>
        </Section>
      )}

      <DashboardKnowledgeSection
        pages={recentPages}
        totalPages={knowledgeStats.totalPages}
      />

      <Section
        title="Your organizations"
        action={
          <Link
            href="/organizations"
            className="text-sm text-primary hover:underline"
          >
            View all
          </Link>
        }
      >
        {organizations.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No organizations yet"
            description="Create your first organization to start collaborating with your team."
            action={
              <Button render={<Link href="/organizations" />}>
                <Plus className="size-4" />
                Create organization
              </Button>
            }
          />
        ) : (
          <DashboardOrgGrid organizations={organizations.slice(0, 6)} />
        )}
      </Section>
    </FadeIn>
  );
}
