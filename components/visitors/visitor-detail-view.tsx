import { MessageCircleQuestion } from "lucide-react";

import { ConversationThread } from "@/components/conversations/conversation-thread";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { VisitorDetail } from "@/lib/visitors/queries";

type VisitorDetailViewProps = {
  detail: VisitorDetail;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function ProfileField({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-sm">{value}</p>
    </div>
  );
}

function ProfileCard({ profile }: { profile: VisitorDetail["profile"] }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">Visitor profile</CardTitle>
        <CardDescription>
          Contact and firmographic details captured from conversations
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {!profile ? (
          <p className="text-sm text-muted-foreground sm:col-span-3">
            No profile captured yet.
          </p>
        ) : (
          <>
            <ProfileField label="Name" value={profile.name} />
            <ProfileField label="Email" value={profile.email} />
            <ProfileField label="Phone" value={profile.phoneE164 ?? profile.phone} />
            <ProfileField label="Company" value={profile.company} />
            <ProfileField label="Country" value={profile.country} />
            <ProfileField label="Team size" value={profile.teamSize} />
            <ProfileField label="Budget" value={profile.budget} />
            <ProfileField label="Timeline" value={profile.timeline} />
            <ProfileField label="Industry" value={profile.industry} />
            <ProfileField label="Use case" value={profile.useCase} />
            <ProfileField label="Current solution" value={profile.currentSolution} />
            <ProfileField label="Decision maker" value={profile.decisionMaker} />
            <ProfileField label="Demo preference" value={profile.demoPreference} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LeadScoreCard({ leadScore }: { leadScore: VisitorDetail["leadScore"] }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">Lead score</CardTitle>
        <CardDescription>Latest AI qualification result</CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="space-y-3 pt-4">
        {!leadScore ? (
          <p className="text-sm text-muted-foreground">
            No score computed yet — scoring runs after enough qualification signal.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <p className="text-3xl font-semibold tracking-tight">{leadScore.score}</p>
              <Badge variant="secondary">{leadScore.leadCategory}</Badge>
              <span className="text-xs text-muted-foreground">
                {Math.round(leadScore.confidence * 100)}% confidence
              </span>
            </div>
            {leadScore.reason ? (
              <p className="text-sm text-muted-foreground">{leadScore.reason}</p>
            ) : null}
            {leadScore.positiveSignals.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {leadScore.positiveSignals.map((signal) => (
                  <Badge key={signal} variant="outline">
                    {signal}
                  </Badge>
                ))}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Computed {formatDate(leadScore.computedAt)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function QualificationTimeline({
  turns,
}: {
  turns: VisitorDetail["qualificationTurns"];
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <MessageCircleQuestion className="size-4" />
          Qualification timeline
        </CardTitle>
        <CardDescription>
          Extracted intent, sentiment, and buying signals per turn
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="space-y-3 pt-4">
        {turns.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No qualification turns analyzed yet.
          </p>
        ) : (
          turns.map((turn, index) => (
            <div key={turn.id} className="space-y-1.5">
              {index > 0 ? <Separator /> : null}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {turn.intent ? <Badge variant="outline">{turn.intent}</Badge> : null}
                {turn.sentiment ? <Badge variant="outline">{turn.sentiment}</Badge> : null}
                {turn.buyingStage ? <Badge variant="outline">{turn.buyingStage}</Badge> : null}
                {turn.demoInterest ? <Badge variant="secondary">Demo interest</Badge> : null}
                {turn.pricingInterest ? (
                  <Badge variant="secondary">Pricing interest</Badge>
                ) : null}
                <span className="text-xs text-muted-foreground">
                  {formatDate(turn.createdAt)}
                </span>
              </div>
              <p className="text-sm font-medium">{turn.questionText}</p>
              <p className="text-sm text-muted-foreground">{turn.answerText}</p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function VisitorDetailView({ detail }: VisitorDetailViewProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ProfileCard profile={detail.profile} />
        <LeadScoreCard leadScore={detail.leadScore} />
      </div>

      <QualificationTimeline turns={detail.qualificationTurns} />

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Session history</CardTitle>
          <CardDescription>All sessions and messages for this visitor</CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <ConversationThread sessions={detail.sessions} />
        </CardContent>
      </Card>
    </div>
  );
}
