import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getOrganizationById } from "@/lib/actions/organization";
import { TurnOnAnalyticsButton } from "@/components/insights/turn-on-analytics-button";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type InsightsPageProps = {
  params: Promise<{ orgId: string }>;
};

export const metadata: Metadata = {
  title: "Insights",
  description: "Conversations, visitors, leads and knowledge gaps",
};

const WHAT_TURNS_ON = [
  "Conversation history for every chat",
  "Visitor profiles, locations and visits",
  "AI lead scoring and lead insights",
  "Contact asks in the chat (set them under Assistant → Contact and leads)",
  "Knowledge gaps: questions the assistant couldn't answer",
];

/** Insights when the project's analytics switch is off; otherwise straight to conversations. */
export default async function InsightsPage({ params }: InsightsPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();
  if (organization.analytics_enabled) redirect(`/organizations/${orgId}/conversations`);

  const canTurnOn = organization.role === "owner";

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Insights"
        description="Analytics is off for this project"
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Insights" },
        ]}
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>The chatbot only answers questions right now</CardTitle>
          <CardDescription>
            With analytics off, nothing about visitors or chats is saved and no AI lead analysis
            runs, which also keeps AI spend lower. Turning it on adds:
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {WHAT_TURNS_ON.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {canTurnOn ? (
            <TurnOnAnalyticsButton orgId={orgId} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Ask a SnapBot admin to turn analytics on for this project.
            </p>
          )}
        </CardContent>
      </Card>
    </FadeIn>
  );
}
