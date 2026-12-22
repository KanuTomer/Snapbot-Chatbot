import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  CircleDollarSign,
  MessagesSquare,
} from "lucide-react";

import { getWidgetLastSeen } from "@/lib/actions/integration";
import { getOrganizationById } from "@/lib/actions/organization";
import { getOrganizationWidgetKey } from "@/lib/actions/widget";
import { formatUsd, getOrgSpendSummary } from "@/lib/ai-usage/spend";
import { getOrgAssistantSettings } from "@/lib/assistant/settings-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWidgetSettings } from "@/lib/widget/config";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { RagStatsCard } from "@/components/rag/rag-stats-card";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type OrganizationPageProps = {
  params: Promise<{ orgId: string }>;
};

const LIVE_WITHIN_MS = 7 * 24 * 60 * 60 * 1000;

const istDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export async function generateMetadata({ params }: OrganizationPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization?.name ?? "Project",
    description: organization ? `Overview of ${organization.name}` : "Project overview",
  };
}

/** Widget chats and knowledge size, counted with the service role after the access check. */
async function getCounts(orgId: string) {
  const admin = createAdminClient();
  const since = new Date(Date.now() - LIVE_WITHIN_MS).toISOString();
  const [chats, jobs] = await Promise.all([
    admin
      .from("chat_request_reservations")
      .select("request_id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("surface", "widget")
      .eq("status", "completed")
      .gte("created_at", since),
    admin.from("import_jobs").select("id").eq("organization_id", orgId),
  ]);
  const jobIds = (jobs.data ?? []).map((job) => job.id);
  const pages = jobIds.length
    ? await admin
        .from("imported_pages")
        .select("id", { count: "exact", head: true })
        .in("import_job_id", jobIds)
    : { count: 0 };
  return { chats7d: chats.count ?? 0, pages: pages.count ?? 0 };
}

/** Whether the widget loaded on an approved site within the last week. */
function seenRecently(iso: string): boolean {
  return Date.now() - new Date(iso).getTime() < LIVE_WITHIN_MS;
}

type Step = { done: boolean; label: string; detail: string; href: string };

export default async function OrganizationPage({ params }: OrganizationPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const base = `/organizations/${orgId}`;
  const [counts, widgetKey, widgetSettings, lastSeen, assistant, spend] = await Promise.all([
    getCounts(orgId),
    getOrganizationWidgetKey(orgId),
    getWidgetSettings(orgId),
    getWidgetLastSeen(orgId),
    getOrgAssistantSettings(orgId),
    getOrgSpendSummary(orgId),
  ]);

  const latestSeen = lastSeen[0] ?? null;
  const live = latestSeen !== null && seenRecently(latestSeen.lastSeenAt);
  const addresses = widgetSettings.approvedOrigins.length;
  const tracking = spend.runningSince !== null;

  const steps: Step[] = [
    {
      done: counts.pages > 0,
      label: "Add knowledge",
      detail: counts.pages > 0 ? `${counts.pages} pages imported` : "Import your website or files",
      href: `${base}/imports`,
    },
    {
      done: Boolean(assistant.businessDescription?.trim()),
      label: "Describe the business",
      detail: assistant.businessDescription?.trim()
        ? "Business details set"
        : "Tell the assistant what the business does",
      href: `${base}/assistant`,
    },
    {
      done: Boolean(widgetKey) && addresses > 0,
      label: "Add the website address",
      detail: addresses === 0
        ? "The widget only loads on approved addresses"
        : !widgetKey
          ? "Create the Site ID on the Install page"
          : `${addresses} address${addresses === 1 ? "" : "es"} approved`,
      href: `${base}/integration`,
    },
    {
      done: latestSeen !== null,
      label: "Install and verify",
      detail: latestSeen
        ? `Last seen ${istDateTime.format(new Date(latestSeen.lastSeenAt))} IST`
        : "Add the install code to the site, then open it once",
      href: `${base}/integration`,
    },
    {
      done: spend.windowCount > 0,
      label: "Start AI spend tracking",
      detail: tracking ? "Tracking" : spend.windowCount > 0 ? "Paused" : "Start when billing for this client begins",
      href: `${base}/spend`,
    },
  ];
  const remaining = steps.filter((step) => !step.done).length;

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title={organization.name}
        description="Overview"
        breadcrumbs={[{ label: "Projects", href: "/organizations" }, { label: organization.name }]}
        actions={
          live ? (
            <Badge variant="secondary">Widget live</Badge>
          ) : (
            <Badge variant="outline">{latestSeen ? "Widget not seen this week" : "Widget not installed"}</Badge>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Widget chats"
          value={counts.chats7d}
          description="Last 7 days"
          icon={MessagesSquare}
        />
        <StatCard
          label="Knowledge"
          value={`${counts.pages} pages`}
          description="Imported and searchable"
          icon={BookOpen}
        />
        <StatCard
          label="AI spend"
          value={tracking ? formatUsd(spend.currentWindowUsd) : "Not tracking"}
          description={tracking ? "Current tracking period" : `${formatUsd(spend.trackedUsd)} tracked in total`}
          icon={CircleDollarSign}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Setup</CardTitle>
          <CardDescription>
            {remaining === 0
              ? "Everything is set up."
              : `${remaining} step${remaining === 1 ? "" : "s"} left before this chatbot is fully live.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {steps.map((step) => (
            <Link
              key={step.label}
              href={step.href}
              className="flex items-center gap-3 py-2.5 text-sm transition-colors first:pt-0 last:pb-0 hover:text-foreground"
            >
              {step.done ? (
                <CheckCircle2 className="size-4 shrink-0 text-green-600 dark:text-green-500" />
              ) : (
                <CircleDashed className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="flex-1 font-medium">{step.label}</span>
              <span className="hidden text-muted-foreground sm:inline">{step.detail}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </CardContent>
      </Card>

      <RagStatsCard orgId={orgId} />
    </FadeIn>
  );
}
