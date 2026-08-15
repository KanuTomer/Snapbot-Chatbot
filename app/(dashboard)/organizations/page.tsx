import type { Metadata } from "next";

import { getUserOrganizations } from "@/lib/actions/organization";
import { CreateOrganizationForm } from "@/components/organizations/create-organization-form";
import { OrganizationCard } from "@/components/organizations/organization-card";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Building2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = {
  title: "Organizations",
  description: "Manage your organizations",
};

export default async function OrganizationsPage() {
  const organizations = await getUserOrganizations();
  const ownedCount = organizations.filter((org) => org.role === "owner").length;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Organizations"
        description="Create and manage your organizations"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Total organizations"
          value={organizations.length}
          icon={Building2}
        />
        <StatCard
          label="Owned"
          value={ownedCount}
          description="Organizations you own"
          icon={Building2}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {organizations.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No organizations yet"
              description="Create your first organization to start importing websites and building chatbots."
              action={
                <p className="text-sm text-muted-foreground">
                  Use the form on the right to get started.
                </p>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {organizations.map((org) => (
                <OrganizationCard key={org.id} organization={org} />
              ))}
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Create organization</CardTitle>
              <CardDescription>
                Set up a new organization for your team
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4">
              <CreateOrganizationForm />
            </CardContent>
          </Card>
        </div>
      </div>
    </FadeIn>
  );
}
