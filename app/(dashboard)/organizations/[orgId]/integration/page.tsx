import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";

import { getWidgetLastSeen } from "@/lib/actions/integration";
import { getOrganizationById } from "@/lib/actions/organization";
import { getOrganizationWidgetKey } from "@/lib/actions/widget";
import { getWidgetSettings } from "@/lib/widget/config";
import { ApprovedOriginsForm } from "@/components/integration/approved-origins-form";
import { InstallCheckPanel } from "@/components/integration/install-check-panel";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { WidgetEmbedCard } from "@/components/widget/widget-embed-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type IntegrationPageProps = {
  params: Promise<{ orgId: string }>;
};

const istDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatIst(value: string): string {
  return `${istDateTime.format(new Date(value))} IST`;
}

export async function generateMetadata({ params }: IntegrationPageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Integration — ${organization.name}` : "Integration",
    description: "Install the chat widget on a website",
  };
}

function Step({ number, title, description, children }: {
  number: number;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
            {number}
          </span>
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default async function IntegrationPage({ params }: IntegrationPageProps) {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const [widgetKey, settings, lastSeen] = await Promise.all([
    getOrganizationWidgetKey(orgId),
    getWidgetSettings(orgId),
    getWidgetLastSeen(orgId),
  ]);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const canManage = ["owner", "admin"].includes(organization.role);

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Integration"
        description="Install the chat widget on your website"
        backHref={`/organizations/${orgId}`}
        breadcrumbs={[
          { label: "Projects", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Integration" },
        ]}
      />

      <Step
        number={1}
        title="Add the website address"
        description="The widget only loads on these addresses, so a copied Site ID is useless anywhere else."
      >
        <ApprovedOriginsForm
          orgId={orgId}
          approvedOrigins={settings.approvedOrigins}
          canManage={canManage}
        />
      </Step>

      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
            2
          </span>
          Copy the install code
        </h2>
        <WidgetEmbedCard
          orgId={orgId}
          widgetKey={widgetKey}
          appUrl={appUrl}
          canManage={canManage}
          canRotate={organization.role === "owner"}
          approvedOrigins={settings.approvedOrigins}
          showGuideLink={false}
        />
      </div>

      <Step
        number={3}
        title="Verify"
        description="Open the site in a browser once after installing. Each approved site the widget loads on shows up here (updated at most every 5 minutes)."
      >
        <div className="space-y-4">
          {lastSeen.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Not seen on any site yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {lastSeen.map((row) => (
                <li
                  key={row.origin}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm"
                >
                  <code className="text-xs">{row.origin}</code>
                  <span className="text-xs text-muted-foreground">
                    Last seen {formatIst(row.lastSeenAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <InstallCheckPanel orgId={orgId} />
        </div>
      </Step>

      <Card>
        <CardHeader>
          <CardTitle>Dark mode</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          With Dark mode set to Follow the site under Widget, the chat matches the page: a{" "}
          <code>dark</code> class or a <code>data-theme</code>, <code>data-mode</code> or{" "}
          <code>data-bs-theme</code> attribute on <code>html</code> or <code>body</code>, then the
          page&apos;s colours. To force it, add <code>data-theme=&quot;dark&quot;</code> to the
          script tag, or call <code>SnapBot.setTheme(&quot;dark&quot;)</code> from your own toggle.
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5" />
            What is safe to put in the site&apos;s code
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm md:grid-cols-2">
          <div className="space-y-2">
            <p className="font-medium">Safe to commit and ship to browsers</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>The organization ID and the Site ID in the install code.</li>
              <li>
                They are public by design: the widget refuses to run on any address not in step
                1, and rotating the Site ID cuts off every old copy.
              </li>
            </ul>
          </div>
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 font-medium">
              <KeyRound className="size-4" />
              Never in the site&apos;s code
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>AI provider keys and Google Cloud credentials.</li>
              <li>SnapBot&apos;s Supabase service-role key and CRON_SECRET.</li>
              <li>
                These stay on the SnapBot server. Your website only needs the install code.
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  );
}
