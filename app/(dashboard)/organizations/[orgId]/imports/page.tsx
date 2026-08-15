import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Globe } from "lucide-react";

import { getImportJobs } from "@/lib/actions/import";
import { getOrganizationById } from "@/lib/actions/organization";
import { ImportJobList } from "@/components/import/import-job-list";
import { ImportSourceTabs } from "@/components/import/import-source-tabs";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { FadeIn } from "@/components/motion/fade-in";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { createClient } from "@/lib/supabase/server";

type ImportsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: ImportsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization
      ? `Import knowledge — ${organization.name}`
      : "Import knowledge",
    description: "Import website or document content into your organization",
  };
}

export default async function ImportsPage({ params }: ImportsPageProps) {
  const { orgId } = await params;

  const organization = await getOrganizationById(orgId);

  if (!organization) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect(
        `/login?redirectTo=${encodeURIComponent(`/organizations/${orgId}/imports`)}`
      );
    }
    notFound();
  }

  const jobs = await getImportJobs(orgId);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Import knowledge"
        description={`Crawl a website or upload a document for ${organization.name}`}
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Imports" },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Import history">
            {jobs.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="No imports yet"
                description="Import a website or upload a document to build your knowledge base."
                action={
                  <p className="text-sm text-muted-foreground">
                    Use the form on the right to get started.
                  </p>
                }
              />
            ) : (
              <ImportJobList orgId={orgId} initialJobs={jobs} />
            )}
          </Section>
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">New import</CardTitle>
              <CardDescription>
                Crawl a website or upload a PDF, DOCX, or TXT file
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4">
              <ImportSourceTabs orgId={orgId} />
            </CardContent>
          </Card>
        </div>
      </div>
    </FadeIn>
  );
}
