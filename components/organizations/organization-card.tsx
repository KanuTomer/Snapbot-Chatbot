import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";

import type { OrganizationWithRole } from "@/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type OrganizationCardProps = {
  organization: OrganizationWithRole;
};

const roleLabels: Record<OrganizationWithRole["role"], string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export function OrganizationCard({ organization }: OrganizationCardProps) {
  return (
    <Link href={`/organizations/${organization.id}`}>
      <Card className="transition-colors hover:bg-muted/50">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
              <Building2 className="size-5 text-primary" />
            </div>
            <div>
              <CardTitle>{organization.name}</CardTitle>
              <CardDescription>/{organization.slug}</CardDescription>
            </div>
          </div>
          <ChevronRight className="size-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
            {roleLabels[organization.role]}
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}
