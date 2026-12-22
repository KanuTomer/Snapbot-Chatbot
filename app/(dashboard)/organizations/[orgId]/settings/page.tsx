import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getOrganizationById } from "@/lib/actions/organization";
import { OrganizationSettingsForm } from "@/components/organizations/organization-settings-form";
import { PageHeader } from "@/components/layout/page-header";

type OrganizationSettingsPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: OrganizationSettingsPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Settings — ${organization.name}` : "Project settings",
  };
}

export default async function OrganizationSettingsPage({
  params,
}: OrganizationSettingsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  if (organization.role === "member") {
    redirect(`/organizations/${orgId}`);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Name, analytics and deleting the project"
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Settings" },
        ]}
      />
      <OrganizationSettingsForm
        orgId={orgId}
        name={organization.name}
        slug={organization.slug}
        isOwner={organization.role === "owner"}
        analyticsEnabled={organization.analytics_enabled !== false}
      />
    </div>
  );
}
