import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getImportJobs } from "@/lib/actions/import";
import { getOrganizationById } from "@/lib/actions/organization";
import {
  getPublishedSuggestedFaqs,
  getWidgetSettings,
} from "@/lib/widget/config";
import { OrgChatTester } from "@/components/chat/org-chat-tester";
import { PageHeader } from "@/components/layout/page-header";

type ChatPageProps = {
  params: Promise<{ orgId: string }>;
};

export async function generateMetadata({
  params,
}: ChatPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return { title: organization ? `${organization.name} Chat` : "Chat" };
}

export default async function OrgChatPage({ params }: ChatPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);

  if (!organization) {
    notFound();
  }

  const [jobs, settings, suggestedFaqs] = await Promise.all([
    getImportJobs(orgId),
    getWidgetSettings(orgId),
    getPublishedSuggestedFaqs(orgId),
  ]);

  const completedJobs = jobs
    .filter((j) => j.status === "completed")
    .map((j) => ({ id: j.id, source_url: j.source_url }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chat tester"
        description="Test AI answers using your organization's indexed knowledge — matches the live embed widget"
        backHref={`/organizations/${orgId}`}
      />
      <OrgChatTester
        orgId={orgId}
        importJobs={completedJobs}
        widgetAppearance={{
          title: settings.title,
          theme: settings.theme,
          customColors: settings.customColors,
          welcomeMessage: settings.welcomeMessage,
          suggestedFaqs,
          branding: settings.showPoweredBy
            ? {
                showPoweredBy: true,
                poweredByText: settings.poweredByText,
                poweredByUrl: settings.poweredByUrl,
              }
            : undefined,
        }}
      />
    </div>
  );
}
