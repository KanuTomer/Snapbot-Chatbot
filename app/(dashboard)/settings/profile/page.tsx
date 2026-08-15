import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getProfile } from "@/lib/actions/profile";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form";

export const metadata: Metadata = {
  title: "Profile Settings",
  description: "Manage your profile and password",
};

export default async function ProfileSettingsPage() {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile settings"
        description="Manage your account details and password"
      />
      <ProfileSettingsForm email={profile.email} fullName={profile.fullName} />
    </div>
  );
}
