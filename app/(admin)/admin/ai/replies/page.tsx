import type { Metadata } from "next";

import { getPlatformAssistantSettingsRecord } from "@/lib/assistant/settings-store";
import { AssistantSettingsForm } from "@/components/admin/assistant-settings-form";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Reply defaults",
  description: "How every project's assistant replies unless the project overrides it",
};

export default async function AdminReplyDefaultsPage() {
  const { settings, updatedAt } = await getPlatformAssistantSettingsRecord();

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Reply defaults"
        description="Persona, reply style, wording, contact asks and retrieval for every project. Each project can override these under Assistant; changes apply to the next message."
        breadcrumbs={[{ label: "Admin" }, { label: "AI and keys" }]}
      />
      <Card>
        <CardContent>
          <AssistantSettingsForm initialSettings={settings} initialUpdatedAt={updatedAt} />
        </CardContent>
      </Card>
    </FadeIn>
  );
}
