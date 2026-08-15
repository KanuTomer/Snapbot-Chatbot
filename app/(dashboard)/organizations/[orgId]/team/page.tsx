import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getOrganizationById } from "@/lib/actions/organization";
import { getOrgTeam } from "@/lib/actions/team";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { TeamInviteForm } from "@/components/team/team-invite-form";
import {
  PendingInviteRow,
  TeamMemberRow,
} from "@/components/team/team-member-list";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type TeamPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: TeamPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return { title: organization ? `${organization.name} Team` : "Team" };
}

export default async function TeamPage({ params }: TeamPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  if (organization.role === "member") {
    redirect(`/organizations/${orgId}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { members, invites } = await getOrgTeam(orgId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={`Manage members of ${organization.name}`}
        backHref={`/organizations/${orgId}`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
            <CardDescription>
              {members.length} member{members.length !== 1 ? "s" : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {members.map((member) => (
              <TeamMemberRow
                key={member.id}
                orgId={orgId}
                memberId={member.id}
                fullName={member.fullName}
                userId={member.userId}
                role={member.role}
                isOwner={organization.role === "owner"}
                currentUserId={user?.id ?? ""}
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invite member</CardTitle>
            <CardDescription>
              Send an email invitation to join this organization
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TeamInviteForm
              orgId={orgId}
              canInviteAdmin={organization.role === "owner"}
            />
          </CardContent>
        </Card>
      </div>

      {invites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending invites</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.map((invite) => (
              <PendingInviteRow
                key={invite.id}
                orgId={orgId}
                inviteId={invite.id}
                email={invite.email}
                role={invite.role}
              />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
