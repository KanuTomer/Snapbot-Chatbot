import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bot } from "lucide-react";

import { getOrganizationById } from "@/lib/actions/organization";
import {
  getOrgAssistantSettingsRecord,
  getPlatformAssistantSettings,
} from "@/lib/assistant/settings-store";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { OrgAssistantSettingsForm } from "@/components/assistant/assistant-settings-form";

type AssistantPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: AssistantPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Assistant behaviour — ${organization.name}` : "Assistant behaviour",
  };
}

export default async function AssistantSettingsPage({ params }: AssistantPageProps) {
  const { orgId } = await params;
  // Returns null unless the signed-in user is on the staff list.
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const [{ settings, updatedAt }, platform] = await Promise.all([
    getOrgAssistantSettingsRecord(orgId),
    getPlatformAssistantSettings(),
  ]);
  const canManage =
    organization.role === "owner" || organization.role === "admin";

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Behaviour"
        description="What the assistant knows about the business, how it replies, and in which languages"
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Assistant" },
        ]}
        actions={<Bot className="size-5 text-muted-foreground" aria-hidden />}
      />

      <OrgAssistantSettingsForm
        orgId={orgId}
        initialSettings={settings}
        initialUpdatedAt={updatedAt}
        platform={platform}
        canManage={canManage}
        section="behaviour"
      />
    </FadeIn>
  );
}
