"use client";

import type { OrganizationWithRole } from "@/types";

import { OrganizationCard } from "@/components/organizations/organization-card";
import { StaggerChildren, StaggerItem } from "@/components/motion/fade-in";

type DashboardOrgGridProps = {
  organizations: OrganizationWithRole[];
};

export function DashboardOrgGrid({ organizations }: DashboardOrgGridProps) {
  return (
    <StaggerChildren className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {organizations.map((org) => (
        <StaggerItem key={org.id}>
          <OrganizationCard organization={org} />
        </StaggerItem>
      ))}
    </StaggerChildren>
  );
}
