"use client";

import { CheckCircle2 } from "lucide-react";

import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { USE_CASES } from "@/lib/marketing/landing-content";

export function LandingUseCases() {
  return (
    <section className="border-t bg-muted/10 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Plans for every{" "}
              <span className="gradient-text">stage of growth</span>
            </h2>
            <p className="mt-3 text-muted-foreground">
              Managed for simplicity, BYOK for control, Agency for scale.
            </p>
          </div>
        </ScrollRevealSection>

        <div className="grid gap-6 md:grid-cols-3">
          {USE_CASES.map((useCase, index) => {
            const Icon = useCase.icon;
            return (
              <ScrollRevealSection key={useCase.title} delay={index * 0.08}>
                <Card className="card-interactive h-full border-border/80 bg-card/80 backdrop-blur-sm">
                  <CardHeader>
                    <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary/10">
                      <Icon className="size-5 text-primary" />
                    </div>
                    <CardTitle>{useCase.title}</CardTitle>
                    <CardDescription className="font-medium text-primary/80">
                      {useCase.subtitle}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      {useCase.description}
                    </p>
                    <ul className="space-y-2">
                      {useCase.highlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                          <CheckCircle2 className="size-4 shrink-0 text-primary" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </ScrollRevealSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
