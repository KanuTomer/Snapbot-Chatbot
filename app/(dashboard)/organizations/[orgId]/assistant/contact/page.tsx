import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bot } from "lucide-react";

import { getOrganizationById } from "@/lib/actions/organization";
import {
  getOrgAssistantSettingsRecord,
  getPlatformAssistantSettings,
} from "@/lib/assistant/settings-store";
import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
    title: organization ? `Contact and leads — ${organization.name}` : "Contact and leads",
  };
}

export default async function AssistantContactPage({ params }: AssistantPageProps) {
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
        title="Contact and leads"
        description="When the assistant asks visitors for their details, and which contacts it gives"
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Assistant" },
        ]}
        actions={<Bot className="size-5 text-muted-foreground" aria-hidden />}
      />

      {!organization.analytics_enabled && (
        <Alert>
          <AlertDescription>
            Analytics is off for this project, so the assistant never asks visitors for their
            details. The contacts below are still given when it can&apos;t answer. Turn analytics on
            in{" "}
            <Link href={`/organizations/${orgId}/settings`} className="font-medium underline">
              Settings
            </Link>{" "}
            to use contact asks.
          </AlertDescription>
        </Alert>
      )}

      <OrgAssistantSettingsForm
        orgId={orgId}
        initialSettings={settings}
        initialUpdatedAt={updatedAt}
        platform={platform}
        canManage={canManage}
        section="contact"
      />
    </FadeIn>
  );
}
