import { OrgSidebar, buildOrgNavGroups } from "@/components/layout/org-sidebar";
import { isOrgGroupedNavEnabled } from "@/lib/layout/org-nav-flag";

type OrgDashboardShellProps = {
  orgId: string;
  children: React.ReactNode;
};

/**
 * Optional grouped org navigation (ENABLE_ORG_GROUPED_NAV).
 * URLs unchanged — presentation only.
 */
export function OrgDashboardShell({ orgId, children }: OrgDashboardShellProps) {
  if (!isOrgGroupedNavEnabled()) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row">
      <OrgSidebar orgId={orgId} groups={buildOrgNavGroups(orgId)} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
