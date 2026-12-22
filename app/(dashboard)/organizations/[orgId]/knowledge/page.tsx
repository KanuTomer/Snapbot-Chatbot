import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getOrganizationById } from "@/lib/actions/organization";
import { OrgKnowledgeView } from "@/components/knowledge/org-knowledge-view";
import { FadeIn } from "@/components/motion/fade-in";

type OrgKnowledgePageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ query?: string }>;
};

export async function generateMetadata({
  params,
}: OrgKnowledgePageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  return {
    title: organization ? `Pages — ${organization.name}` : "Pages",
    description: "Search and manage imported website pages",
  };
}

/** Knowledge → Pages: this project's imported pages, inside the project layout. */
export default async function OrgKnowledgePage({
  params,
  searchParams,
}: OrgKnowledgePageProps) {
  const { orgId } = await params;
  const { query } = await searchParams;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  return (
    <FadeIn className="space-y-6">
      <OrgKnowledgeView organization={organization} query={query} />
    </FadeIn>
  );
}
