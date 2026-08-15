"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import { buttonVariants } from "@/components/ui/button";

type LandingCtaProps = {
  isLoggedIn: boolean;
};

export function LandingCta({ isLoggedIn }: LandingCtaProps) {
  return (
    <section className="relative overflow-hidden bg-primary py-16 text-primary-foreground sm:py-20">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-transparent"
        aria-hidden
      />
      <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
            Stop answering the same questions repeatedly
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-primary-foreground/85 sm:text-xl">
            Let AI handle support, lead qualification, and instant website
            queries 24/7. Train from your site and deploy in minutes.
          </p>
          <div className="mt-8">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className={buttonVariants({
                  variant: "secondary",
                  size: "lg",
                  className: "h-12 px-8 text-base font-bold shadow-lg",
                })}
              >
                Go to dashboard
                <ArrowRight className="ml-2 size-4" />
              </Link>
            ) : (
              <Link
                href="/register"
                className={buttonVariants({
                  variant: "secondary",
                  size: "lg",
                  className: "h-12 px-8 text-base font-bold shadow-lg",
                })}
              >
                Start for free
                <ArrowRight className="ml-2 size-4" />
              </Link>
            )}
          </div>
        </ScrollRevealSection>
      </div>
    </section>
  );
}
