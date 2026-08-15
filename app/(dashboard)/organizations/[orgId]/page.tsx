import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  BookOpen,
  Building2,
  Calendar,
  Globe,
  HelpCircle,
  MapPin,
  MessageSquare,
  MessagesSquare,
  Palette,
  Sparkles,
} from "lucide-react";

import { getFaqSets } from "@/lib/actions/faq";
import { getImportJobs } from "@/lib/actions/import";
import { getKnowledgePages } from "@/lib/actions/knowledge";
import { getOrganizationById } from "@/lib/actions/organization";
import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { getOrganizationWidgetKey } from "@/lib/actions/widget";
import { FeatureTile } from "@/components/layout/feature-tile";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { WidgetEmbedCard } from "@/components/widget/widget-embed-card";
import { RagStatsCard } from "@/components/rag/rag-stats-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { createClient } from "@/lib/supabase/server";

type OrganizationPageProps = {
  params: Promise<{ orgId: string }>;
};

const roleLabels = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
} as const;

export async function generateMetadata({
  params,
}: OrganizationPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization?.name ?? "Organization",
    description: organization
      ? `Manage ${organization.name}`
      : "Organization details",
  };
}

export default async function OrganizationPage({ params }: OrganizationPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect(
        `/login?redirectTo=${encodeURIComponent(`/organizations/${orgId}`)}`
      );
    }
    notFound();
  }

  const [widgetKey, pages, jobs, faqSets] = await Promise.all([
    getOrganizationWidgetKey(orgId),
    getKnowledgePages(orgId),
    getImportJobs(orgId),
    getFaqSets(orgId),
  ]);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const canManageWidget =
    organization.role === "owner" || organization.role === "admin";
  const publishedFaqs = faqSets.filter((set) => set.status === "published").length;
  const totalPages = pages.length;
  const completedImports = jobs.filter((j) => j.status === "completed").length;

  const createdDate = new Date(organization.created_at).toLocaleDateString(
    "en-US",
    { year: "numeric", month: "long", day: "numeric" }
  );

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title={organization.name}
        description={`/${organization.slug}`}
        backHref="/organizations"
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {canManageWidget && (
              <div className="flex items-center gap-2">
                <Link
                  href={`/organizations/${orgId}/team`}
                  className="inline-flex items-center rounded-lg border px-4 py-2 text-sm font-medium transition-all hover:bg-muted hover:shadow-sm"
                >
                  👥 Manage Team
                </Link>

                <Link
                  href={`/organizations/${orgId}/settings`}
                  className="inline-flex items-center rounded-lg border px-4 py-2 text-sm font-medium transition-all hover:bg-muted hover:shadow-sm"
                >
                  ⚙️ Settings
                </Link>
              </div>
              )}
            </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pages" value={totalPages} icon={BookOpen} />
        <StatCard label="Imports" value={completedImports} icon={Globe} />
        <StatCard label="FAQ sets" value={faqSets.length} icon={HelpCircle} />
        <StatCard
          label="Published FAQs"
          value={publishedFaqs}
          description={widgetKey ? "Widget active" : "No widget key"}
          icon={Palette}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FeatureTile
          href={`/organizations/${orgId}/imports`}
          icon={Globe}
          title="Website imports"
          description="Import content by entering a website URL or uploading files."
          metric={`${jobs.length} job${jobs.length !== 1 ? "s" : ""}`}
          ctaLabel="Import"
        />
        <FeatureTile
          href={orgKnowledgeHref(orgId)}
          icon={BookOpen}
          title="Knowledge base"
          description="Search, browse, and manage imported pages"
          metric={`${totalPages} page${totalPages !== 1 ? "s" : ""}`}
          ctaLabel="Browse"
        />
        <FeatureTile
          href={`/organizations/${orgId}/faqs`}
          icon={HelpCircle}
          title="FAQs"
          description="Generate and publish FAQs from imported content"
          metric={`${faqSets.length} set${faqSets.length !== 1 ? "s" : ""}`}
          ctaLabel="Manage"
        />
        <FeatureTile
          href={`/organizations/${orgId}/widget`}
          icon={Palette}
          title="Widget settings"
          description="Theme, icon, chat model, and live preview"
          metric={widgetKey ? "Configured" : "Not set"}
          ctaLabel="Customize"
        />
        <FeatureTile
          href={`/organizations/${orgId}/chat`}
          icon={MessageSquare}
          title="Chat tester"
          description="Test RAG answers before embedding the widget"
          metric="Live API"
          ctaLabel="Try chat"
        />
        <FeatureTile
          href={`/organizations/${orgId}/analytics`}
          icon={MapPin}
          title="Visitor analytics"
          description="Top countries, cities, and geo heatmap data"
          metric="Geo insights"
          ctaLabel="View"
        />
        <FeatureTile
          href={`/organizations/${orgId}/conversations`}
          icon={MessagesSquare}
          title="Conversations"
          description="Search and review visitor's conversations instantly."
          metric="Chat history"
          ctaLabel="Open"
        />
        <FeatureTile
          href={`/organizations/${orgId}/analytics/qualification`}
          icon={Sparkles}
          title="Lead intelligence"
          description="Intent, sentiment, score, and qualification analytics"
          metric="AI insights"
          ctaLabel="Explore"
        />
      </div>

      <RagStatsCard orgId={orgId} />

      <WidgetEmbedCard
        orgId={orgId}
        widgetKey={widgetKey}
        appUrl={appUrl}
        canManage={canManageWidget}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Building2 className="size-4" />
              Organization details
            </CardTitle>
            <CardDescription>Basic information about this organization</CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-3 pt-4 text-sm">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Name</p>
              <p>{organization.name}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Slug</p>
              <p className="font-mono">{organization.slug}</p>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="size-3.5" />
              <span className="text-xs">Created {createdDate}</span>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Your access</CardTitle>
            <CardDescription>
              Your role and permissions in this organization
            </CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="pt-4">
            <p className="text-2xl font-semibold">{roleLabels[organization.role]}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {organization.role === "owner" &&
                "You have full control. Manage team, settings, and all features."}
              {organization.role === "admin" &&
                "You can manage team members and organization settings."}
              {organization.role === "member" &&
                "You have standard access to this organization."}
            </p>
          </CardContent>
        </Card>
      </div>
    </FadeIn>
  );
}
