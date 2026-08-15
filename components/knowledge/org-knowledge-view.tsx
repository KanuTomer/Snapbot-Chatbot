import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";

import {
  getImportSources,
  getKnowledgePages,
} from "@/lib/actions/knowledge";
import type { OrganizationWithRole } from "@/types";
import { ImportSourcesList } from "@/components/knowledge/import-sources-list";
import { KnowledgePageList } from "@/components/knowledge/knowledge-page-list";
import { KnowledgeSearchForm } from "@/components/knowledge/knowledge-search-form";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type OrgKnowledgeViewProps = {
  organization: OrganizationWithRole;
  query?: string;
};

export async function OrgKnowledgeView({
  organization,
  query,
}: OrgKnowledgeViewProps) {
  const orgId = organization.id;

  const [pages, sources] = await Promise.all([
    getKnowledgePages(orgId, query),
    getImportSources(orgId),
  ]);

  const activeImports = sources.filter(
    (source) => source.status === "pending" || source.status === "processing"
  );
  const failedImports = sources.filter((source) => source.status === "failed");

  return (
    <>
      <PageHeader
        title="Knowledge Base"
        description={`${organization.name} · ${pages.length} page${pages.length !== 1 ? "s" : ""}${query ? ` matching "${query}"` : ""}`}
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Knowledge" },
        ]}
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/organizations/${orgId}/faqs`} />}
            >
              Generate FAQs
            </Button>
            <Button
              size="sm"
              render={<Link href={`/organizations/${orgId}/imports`} />}
            >
              Import website
            </Button>
          </div>
        }
      />

      {activeImports.length > 0 && (
        <Alert>
          <AlertCircle className="size-4" />
          <AlertTitle>Import in progress</AlertTitle>
          <AlertDescription>
            {activeImports.length === 1
              ? "A website re-sync is running. Pages may be temporarily empty until the crawl finishes."
              : `${activeImports.length} website imports are running. Pages may be temporarily empty until they finish.`}{" "}
            Check status on the{" "}
            <Link
              href={`/organizations/${orgId}/imports`}
              className="font-medium underline"
            >
              imports page
            </Link>
            .
          </AlertDescription>
        </Alert>
      )}

      {pages.length === 0 && failedImports.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Import failed</AlertTitle>
          <AlertDescription>
            The latest re-sync did not return any pages
            {failedImports[0]?.error_message
              ? `: ${failedImports[0].error_message}`
              : "."}{" "}
            Your previous pages were removed during re-sync. Try re-syncing again
            from Import sources below, or start a new import.
          </AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border p-4">
        <p className="mb-3 text-sm font-medium">Search pages</p>
        <Suspense>
          <KnowledgeSearchForm
            orgId={orgId}
            initialQuery={query}
          />
        </Suspense>
      </div>

      <Section title="Pages" withSeparator>
        <KnowledgePageList orgId={orgId} pages={pages} />
      </Section>

      <Section
        title="Import sources"
        description="Re-sync a website to refresh its pages in the knowledge base"
        withSeparator
      >
        <ImportSourcesList orgId={orgId} sources={sources} />
      </Section>
    </>
  );
}
