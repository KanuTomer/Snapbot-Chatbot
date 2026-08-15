import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Palette } from "lucide-react";

import { getOrganizationById } from "@/lib/actions/organization";
import { planAllowsWhiteLabel } from "@/lib/billing/plan-features";
import { getBillingUserForOrg, getSubscription } from "@/lib/billing/usage";
import {
  getPublishedSuggestedFaqs,
  getWidgetSettings,
} from "@/lib/widget/config";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { WidgetSettingsPageClient } from "@/components/widget/widget-settings-page";

type WidgetSettingsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: WidgetSettingsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization
      ? `Widget settings — ${organization.name}`
      : "Widget settings",
  };
}

export default async function WidgetSettingsPage({
  params,
}: WidgetSettingsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const settings = await getWidgetSettings(orgId);
  const suggestedFaqs = await getPublishedSuggestedFaqs(orgId);
  const canManage =
    organization.role === "owner" || organization.role === "admin";

  let canWhiteLabel = false;
  try {
    const billingUserId = await getBillingUserForOrg(orgId);
    const sub = await getSubscription(billingUserId);
    canWhiteLabel = Boolean(sub && planAllowsWhiteLabel(sub.plan));
  } catch {
    canWhiteLabel = false;
  }

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Widget settings"
        description={organization.name}
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Widget" },
        ]}
        actions={
          <Palette className="size-5 text-muted-foreground" aria-hidden />
        }
      />

      <WidgetSettingsPageClient
        orgId={orgId}
        initialSettings={settings}
        initialSuggestedFaqs={suggestedFaqs}
        canManage={canManage}
        canWhiteLabel={canWhiteLabel}
      />
    </FadeIn>
  );
}
