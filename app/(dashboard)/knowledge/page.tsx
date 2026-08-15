import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookOpen } from "lucide-react";

import {
  getKnowledgeStats,
  searchKnowledgeGlobal,
} from "@/lib/actions/knowledge";
import { getOrganizationById, getUserOrganizations } from "@/lib/actions/organization";
import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { KnowledgePageList } from "@/components/knowledge/knowledge-page-list";
import { KnowledgeSearchForm } from "@/components/knowledge/knowledge-search-form";
import { OrgKnowledgeView } from "@/components/knowledge/org-knowledge-view";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Knowledge Base",
  description: "Browse and search imported website pages",
};

type KnowledgePageProps = {
  searchParams: Promise<{ query?: string; orgId?: string }>;
};

export default async function KnowledgePage({ searchParams }: KnowledgePageProps) {
  const { query, orgId } = await searchParams;

  if (orgId) {
    const organization = await getOrganizationById(orgId);

    if (!organization) {
      notFound();
    }

    return (
      <FadeIn className="space-y-6">
        <OrgKnowledgeView organization={organization} query={query} />
      </FadeIn>
    );
  }

  const [stats, pages, organizations] = await Promise.all([
    getKnowledgeStats(),
    searchKnowledgeGlobal(query ?? "", 50),
    getUserOrganizations(),
  ]);

  const pagesByOrg = new Map<string, typeof pages>();
  for (const page of pages) {
    const existing = pagesByOrg.get(page.organization_id) ?? [];
    existing.push(page);
    pagesByOrg.set(page.organization_id, existing);
  }

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Knowledge Base"
        description="Search and manage imported pages across your organizations"
      />

      <Suspense>
        <KnowledgeSearchForm initialQuery={query} />
      </Suspense>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total pages"
          value={stats.totalPages}
          description="Imported content pages"
          icon={BookOpen}
        />
        <StatCard
          label="Sources"
          value={stats.totalSources}
          description="Websites crawled"
        />
        <StatCard
          label="Organizations"
          value={stats.organizationCount}
          description="With knowledge base access"
        />
      </div>

      {query && (
        <p className="text-sm text-muted-foreground">
          {pages.length} result{pages.length !== 1 ? "s" : ""} for &ldquo;{query}&rdquo;
        </p>
      )}

      {organizations.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No organizations yet"
          description="Create an organization and import a website to build your knowledge base."
          action={
            <Button render={<Link href="/organizations" />}>
              Go to organizations
            </Button>
          }
        />
      ) : query ? (
        pages.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No matching pages"
            description="Try a different search term or import more content."
            compact
          />
        ) : (
          <KnowledgePageList
            orgId={pages[0].organization_id}
            pages={pages}
            showOrganization
          />
        )
      ) : (
        <div className="space-y-6">
          {organizations.map((org) => {
            const orgPages = pagesByOrg.get(org.id) ?? [];

            return (
              <Section
                key={org.id}
                title={org.name}
                action={
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{orgPages.length} pages</Badge>
                    <Link
                      href={orgKnowledgeHref(org.id)}
                      className="text-sm text-primary hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                }
              >
                {orgPages.length === 0 ? (
                  <EmptyState
                    icon={BookOpen}
                    title="No pages imported"
                    description="Import a website to start building this organization's knowledge base."
                    compact
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        render={
                          <Link href={`/organizations/${org.id}/imports`} />
                        }
                      >
                        Import website
                      </Button>
                    }
                  />
                ) : (
                  <KnowledgePageList orgId={org.id} pages={orgPages} />
                )}
              </Section>
            );
          })}
        </div>
      )}
    </FadeIn>
  );
}
