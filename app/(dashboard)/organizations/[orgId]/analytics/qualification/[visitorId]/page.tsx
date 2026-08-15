import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { FadeIn } from "@/components/motion/fade-in";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getOrganizationById } from "@/lib/actions/organization";
import { getQualificationVisitorDetail } from "@/lib/qualification/queries";

type PageProps = {
  params: Promise<{ orgId: string; visitorId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { orgId } = await params;
  const organization = await getOrganizationById(orgId);
  return {
    title: organization ? `Visitor lead detail - ${organization.name}` : "Visitor lead detail",
  };
}

export default async function QualificationVisitorPage({ params }: PageProps) {
  const { orgId, visitorId } = await params;
  const organization = await getOrganizationById(orgId);
  if (!organization) notFound();

  const detail = await getQualificationVisitorDetail(orgId, visitorId);
  if (!detail.profile && !detail.lead && detail.turns.length === 0) notFound();

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        title="Visitor lead detail"
        description={visitorId}
        backHref={`/organizations/${orgId}/analytics/qualification`}
        breadcrumbs={[
          { label: "Organizations", href: "/organizations" },
          { label: organization.name, href: `/organizations/${orgId}` },
          { label: "Lead intelligence", href: `/organizations/${orgId}/analytics/qualification` },
          { label: "Visitor detail" },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Lead score" value={detail.lead?.score ?? 0} />
        <StatCard label="Category" value={detail.lead?.lead_category ?? "Unscored"} />
        <StatCard
          label="Profile completeness"
          value={detail.profile?.profile_completeness ?? 0}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Incrementally extracted visitor profile fields</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {[
              ["Email", detail.profile?.email],
              ["Phone", detail.profile?.phone],
              ["Company", detail.profile?.company],
              ["Country", detail.profile?.country],
              ["Team size", detail.profile?.team_size],
              ["Budget", detail.profile?.budget],
              ["Timeline", detail.profile?.timeline],
              ["Current solution", detail.profile?.current_solution],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">{label}</span>
                <span>{value || "—"}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lead reasoning</CardTitle>
            <CardDescription>Latest score explanation and missing data</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">{detail.lead?.reason ?? "No score computed yet."}</p>
            <div className="flex flex-wrap gap-2">
              {((detail.lead?.positive_signals as string[] | null) ?? []).map((signal) => (
                <Badge key={signal} variant="outline">
                  {signal}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {((detail.lead?.missing_qualification_data as string[] | null) ?? []).map(
                (item) => (
                  <Badge key={item} variant="secondary">
                    Missing: {item}
                  </Badge>
                )
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Qualification turns</CardTitle>
          <CardDescription>Latest qualification snapshots for this visitor</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {detail.turns.length === 0 ? (
            <p className="text-sm text-muted-foreground">No qualification turns found.</p>
          ) : (
            detail.turns.map((turn) => (
              <div key={turn.id} className="rounded-xl border p-4">
                <div className="mb-2 flex flex-wrap gap-2">
                  {turn.intent && <Badge variant="outline">{turn.intent}</Badge>}
                  {turn.sentiment && <Badge variant="outline">{turn.sentiment}</Badge>}
                  {turn.buying_stage && <Badge variant="outline">{turn.buying_stage}</Badge>}
                  {turn.interest_level && <Badge variant="outline">{turn.interest_level}</Badge>}
                </div>
                <p className="text-sm font-medium">Q: {turn.question_text}</p>
                <p className="mt-2 text-sm text-muted-foreground">A: {turn.answer_text}</p>
                {turn.recommended_next_question && (
                  <p className="mt-3 text-sm">Next question: {turn.recommended_next_question}</p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </FadeIn>
  );
}
