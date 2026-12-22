import type { Metadata } from "next";

import { loadPlatformSettings } from "@/lib/admin/platform-settings";
import { emailIsConfigured } from "@/lib/email/send-email";
import { getAlertRecipients } from "@/lib/notifications/admin-alerts";
import { SystemSettingsForm } from "@/components/admin/system-settings-form";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Platform",
  description: "Maintenance mode, support email and email alerts",
};

export default async function AdminPlatformPage() {
  const [platform, recipients] = await Promise.all([
    loadPlatformSettings(),
    getAlertRecipients(),
  ]);
  const emailReady = emailIsConfigured();

  return (
    <FadeIn className="space-y-6">
      <PageHeader title="Platform" description="Switches that affect every project" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Maintenance mode</CardTitle>
            <CardDescription>Pauses every chatbot, import, indexing run and FAQ generation at once. Turn it off to resume.</CardDescription>
          </CardHeader>
          <CardContent>
            <SystemSettingsForm
              sections={["maintenance"]}
              maintenanceMode={platform.maintenanceMode}
              supportEmail={platform.supportEmail}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Support email</CardTitle>
            <CardDescription>The team&apos;s support inbox. It gets a copy of every admin alert email.</CardDescription>
          </CardHeader>
          <CardContent>
            <SystemSettingsForm
              sections={["email"]}
              maintenanceMode={platform.maintenanceMode}
              supportEmail={platform.supportEmail}
            />
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Email alerts</CardTitle>
            <CardDescription>
              Admins and the support email get an email when a provider key fails (at most one per problem every 30 minutes),
              when maintenance mode or the default model changes, when a key is replaced or turned
              off, and when someone joins or leaves the team.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Status: </span>
              {emailReady ? "Sending" : "Not sending: the email service isn't set up on the server yet"}
            </p>
            <p>
              <span className="text-muted-foreground">Recipients: </span>
              {recipients.length > 0 ? recipients.join(", ") : "No active admins or support email"}
            </p>
          </CardContent>
        </Card>
      </div>
    </FadeIn>
  );
}
