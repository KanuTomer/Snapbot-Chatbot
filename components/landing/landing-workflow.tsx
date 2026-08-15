"use client";

import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import { WORKFLOW_STEPS } from "@/lib/marketing/landing-content";
import { cn } from "@/lib/utils";

export function LandingWorkflow() {
  return (
    <section id="workflow" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              From signup to{" "}
              <span className="gradient-text">live chatbot</span>
            </h2>
            <p className="mt-3 text-muted-foreground">
              Seven steps. No DevOps. Your entire workflow in one platform.
            </p>
          </div>
        </ScrollRevealSection>

        <div className="relative">
          <div
            className="absolute left-4 top-0 hidden h-full w-px bg-border md:left-1/2 md:block md:-translate-x-px"
            aria-hidden
          />
          <div className="space-y-6 md:space-y-0">
            {WORKFLOW_STEPS.map((item, index) => (
              <ScrollRevealSection key={item.step} delay={index * 0.05}>
                <div
                  className={cn(
                    "relative md:grid md:grid-cols-2 md:gap-8",
                    index % 2 === 1 && "md:direction-rtl"
                  )}
                >
                  <div
                    className={cn(
                      "md:py-4",
                      index % 2 === 0 ? "md:pr-12 md:text-right" : "md:col-start-2 md:pl-12"
                    )}
                  >
                    <div
                      className={cn(
                        "flex gap-4 md:gap-0",
                        index % 2 === 0 ? "md:flex-row-reverse md:items-start" : "md:items-start"
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground md:absolute md:left-1/2 md:-translate-x-1/2">
                        {item.step}
                      </span>
                      <div className={cn("min-w-0 flex-1", index % 2 === 0 && "md:mr-10")}>
                        <h3 className="font-semibold">{item.title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="hidden md:block" />
                </div>
              </ScrollRevealSection>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
