"use client";

import {
  StaggerChildren,
  StaggerItem,
} from "@/components/motion/fade-in";
import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EMBED_FEATURE,
  FEATURE_GROUPS,
  getWidgetEmbedSnippet,
  type FeatureGroup,
  type FeatureItem,
} from "@/lib/marketing/landing-content";
import { cn } from "@/lib/utils";

function FeatureCard({
  feature,
  highlighted,
}: {
  feature: FeatureItem;
  highlighted?: boolean;
}) {
  const Icon = feature.icon;

  return (
    <Card
      className={cn(
        "card-interactive h-full border-border/80 bg-card/80 backdrop-blur-sm",
        highlighted && "ring-1 ring-primary/20"
      )}
    >
      <CardHeader>
        <div className="mb-2 flex size-10 items-center justify-center rounded-xl bg-primary/10">
          <Icon className="size-5 text-primary" />
        </div>
        <CardTitle className="text-base">{feature.title}</CardTitle>
        <CardDescription>{feature.description}</CardDescription>
      </CardHeader>
    </Card>
  );
}

function EmbedHighlightCard({ appUrl }: { appUrl: string }) {
  const Icon = EMBED_FEATURE.icon;
  const snippet = getWidgetEmbedSnippet(appUrl);

  return (
    <Card className="card-interactive border-border/80 bg-card/80 backdrop-blur-sm">
      <CardHeader className="gap-4">
        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Icon className="size-5 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base">{EMBED_FEATURE.title}</CardTitle>
            <CardDescription className="mt-1.5">
              {EMBED_FEATURE.description}
            </CardDescription>
          </div>
        </div>
        <pre className="max-w-full overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed text-muted-foreground">
          {snippet}
        </pre>
      </CardHeader>
    </Card>
  );
}

function FeatureGroupSection({
  group,
  appUrl,
}: {
  group: FeatureGroup;
  appUrl: string;
}) {
  const isDeployGroup = group.id === "deploy";

  return (
    <ScrollRevealSection className="mb-14 last:mb-0">
      <div className="mb-6">
        <h3 className="text-lg font-semibold tracking-tight sm:text-xl">
          {group.title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{group.subtitle}</p>
      </div>

      <StaggerChildren className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {group.features.map((feature) => (
          <StaggerItem key={feature.title} className="h-full">
            <FeatureCard
              feature={feature}
              highlighted={feature.highlighted}
            />
          </StaggerItem>
        ))}
      </StaggerChildren>

      {isDeployGroup && (
        <div className="mt-4">
          <EmbedHighlightCard appUrl={appUrl} />
        </div>
      )}
    </ScrollRevealSection>
  );
}

export function LandingFeatures() {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return (
    <section
      id="features"
      className="scroll-mt-20 border-t bg-muted/20 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Everything you need to{" "}
              <span className="gradient-text">automate support</span>
            </h2>
            <p className="mt-3 text-muted-foreground">
              Knowledge import, RAG chat, FAQs, widget embed, team management,
              and Agency API — all in one place.
            </p>
          </div>
        </ScrollRevealSection>

        {FEATURE_GROUPS.map((group) => (
          <FeatureGroupSection key={group.id} group={group} appUrl={appUrl} />
        ))}
      </div>
    </section>
  );
}
