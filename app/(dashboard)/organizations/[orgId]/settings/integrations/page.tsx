import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getOrganizationById } from "@/lib/actions/organization";
import { getTelegramIntegrationStatus } from "@/lib/actions/telegram";
import { TelegramIntegrationCard } from "@/components/integrations/telegram-integration-card";
import { PageHeader } from "@/components/layout/page-header";

type IntegrationsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: IntegrationsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `${organization.name} Integrations` : "Integrations",
  };
}

export default async function IntegrationsPage({ params }: IntegrationsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  if (organization.role === "member") {
    redirect(`/organizations/${orgId}`);
  }

  const telegramStatus = await getTelegramIntegrationStatus(orgId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        description={`Connect ${organization.name} to third-party alert channels`}
        backHref={`/organizations/${orgId}/settings`}
      />
      <div className="max-w-4xl space-y-6">
        <TelegramIntegrationCard orgId={orgId} status={telegramStatus} />
      </div>
    </div>
  );
}
