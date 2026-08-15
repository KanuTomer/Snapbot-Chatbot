"use client";

import { Quote } from "lucide-react";

import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import { SOCIAL_PROOF } from "@/lib/marketing/landing-content";

export function LandingSocialProof() {
  return (
    <section className="border-y bg-muted/10 py-10 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground/80">
            Built for modern teams
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-muted-foreground/70">
            {SOCIAL_PROOF.audiences.map((type) => (
              <span
                key={type}
                className="transition-colors hover:text-foreground"
              >
                {type}
              </span>
            ))}
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {SOCIAL_PROOF.testimonials.map((t) => (
              <blockquote
                key={t.author}
                className="card-interactive rounded-xl border bg-card/60 p-4 text-left backdrop-blur-sm"
              >
                <Quote className="mb-2 size-4 text-primary/70" />
                <p className="text-sm text-muted-foreground">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <footer className="mt-2 text-xs font-medium">
                  — {t.author}
                </footer>
              </blockquote>
            ))}
          </div>
        </ScrollRevealSection>
      </div>
    </section>
  );
}
