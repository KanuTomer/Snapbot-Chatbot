import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HelpCircle } from "lucide-react";

import { getFaqSets } from "@/lib/actions/faq";
import { getOrganizationById } from "@/lib/actions/organization";
import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { FaqSetList } from "@/components/faq/faq-set-list";
import { GenerateFaqsButton } from "@/components/faq/generate-faqs-button";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/section";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type FaqsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: FaqsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization ? `FAQs — ${organization.name}` : "FAQs",
    description: "Generate and manage FAQs from imported content",
  };
}

export default async function FaqsPage({ params }: FaqsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const faqSets = await getFaqSets(orgId);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="FAQs"
        description={`Generate and edit FAQs for ${organization.name}`}
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "FAQs" },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="FAQ sets">
            <FaqSetList orgId={orgId} faqSets={faqSets} />
          </Section>
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <HelpCircle className="size-4" />
                Generate FAQs
              </CardTitle>
              <CardDescription>
                Use Gemini Flash to generate 50 FAQs from your imported website
                content. Review and edit before publishing.
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-4 pt-4">
              <GenerateFaqsButton orgId={orgId} />
              <p className="text-xs text-muted-foreground">
                Requires imported pages in your knowledge base. Import a website
                first if you haven&apos;t already.
              </p>
              <Button
                variant="outline"
                className="w-full"
                size="sm"
                render={<Link href={orgKnowledgeHref(orgId)} />}
              >
                View knowledge base
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </FadeIn>
  );
}
