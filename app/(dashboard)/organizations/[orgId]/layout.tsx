import { OrgDashboardShell } from "@/components/layout/org-dashboard-shell";

type OrgLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ orgId: string }>;
};

export default async function OrganizationLayout({
  children,
  params,
}: OrgLayoutProps) {
  const { orgId } = await params;
  return <OrgDashboardShell orgId={orgId}>{children}</OrgDashboardShell>;
}
