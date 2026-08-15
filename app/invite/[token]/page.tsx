import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getInviteByToken } from "@/lib/actions/team";
import { InviteAcceptCard } from "@/components/team/invite-accept-card";
import { createClient } from "@/lib/supabase/server";

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

export const metadata: Metadata = {
  title: "Team Invitation",
};

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;
  const invite = await getInviteByToken(token);

  if (!invite || invite.status !== "pending") {
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const expired = new Date(invite.expiresAt) < new Date();

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <InviteAcceptCard
        token={token}
        orgName={invite.orgName}
        email={invite.email}
        role={invite.role}
        expired={expired}
        isLoggedIn={Boolean(user)}
        userEmail={user?.email}
      />
    </div>
  );
}
