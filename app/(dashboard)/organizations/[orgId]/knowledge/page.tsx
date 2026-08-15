import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { getOrganizationById } from "@/lib/actions/organization";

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
    title: organization
      ? `Knowledge Base — ${organization.name}`
      : "Knowledge Base",
    description: "Search and manage imported website pages",
  };
}

export default async function OrgKnowledgePage({
  params,
  searchParams,
}: OrgKnowledgePageProps) {
  const { orgId } = await params;
  const { query } = await searchParams;

  redirect(orgKnowledgeHref(orgId, query));
}
