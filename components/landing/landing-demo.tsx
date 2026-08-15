"use client";

import Link from "next/link";
import { CheckCircle2, Quote } from "lucide-react";

import { ScrollRevealSection } from "@/components/motion/scroll-reveal-section";
import { buttonVariants } from "@/components/ui/button";
import { getWidgetEmbedSnippet } from "@/lib/marketing/landing-content";
import { cn } from "@/lib/utils";

type LandingDemoProps = {
  appUrl: string;
};

export function LandingDemo({ appUrl }: LandingDemoProps) {
  const embedSnippet = getWidgetEmbedSnippet(appUrl);

  return (
    <section id="demo" className="scroll-mt-20 py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollRevealSection>
          <div className="mb-6 inline-flex items-center rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium text-muted-foreground">
            Example workflow — sample chat preview
          </div>
        </ScrollRevealSection>

        <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-2 lg:gap-14">
          <ScrollRevealSection delay={0.1}>
            <div className="min-w-0 space-y-6">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                Grounded answers with{" "}
                <span className="gradient-text">source citations</span>
              </h2>
              <p className="text-base text-muted-foreground sm:text-lg">
                RAG retrieves relevant chunks from your knowledge base. Gemini
                answers only from that context — with links back to your pages.
              </p>

              <div className="min-w-0 rounded-xl border bg-card/80 p-4 backdrop-blur-sm">
                <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                  Embed snippet
                </p>
                <pre className="max-w-full overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
                  {embedSnippet}
                </pre>
              </div>

              <div className="rounded-xl border bg-card/80 p-4 backdrop-blur-sm sm:p-5">
                <h4 className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-5" />
                  Chatbot ready
                </h4>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                    Pages indexed with vector embeddings
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                    Up to 50 AI-generated FAQs
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                    English, Hindi & Hinglish support
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                    Contact fallback when no answer found
                  </li>
                </ul>
              </div>

              <Link
                href="/register"
                className={cn(buttonVariants(), "w-full sm:w-auto")}
              >
                Try it free
              </Link>
            </div>
          </ScrollRevealSection>

          <ScrollRevealSection delay={0.2}>
            <div className="flex h-[min(320px,52vh)] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-primary/5 sm:h-[min(400px,60vh)] lg:h-[min(480px,70vh)]">
              <div className="flex items-center justify-between gap-2 bg-primary p-3 text-primary-foreground sm:p-4">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="size-2 shrink-0 rounded-full bg-emerald-400" />
                  <span className="truncate text-sm font-semibold">
                    SnapBot Assistant
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs">
                  Sample
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-4 overflow-y-auto bg-muted/20 p-3 text-sm sm:p-4">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-none bg-muted p-3">
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">
                    Visitor
                  </p>
                  What is your refund policy?
                </div>
                <div className="mr-auto max-w-[85%] rounded-2xl rounded-tl-none border bg-card p-3">
                  <p className="mb-1 text-xs font-bold text-primary">SnapBot</p>
                  You can request a full refund within 30 days of purchase if
                  you are not satisfied.
                  <div className="mt-2 flex items-start gap-1 border-t pt-2 text-xs text-muted-foreground break-words">
                    <Quote className="mt-0.5 size-3 shrink-0" />
                    <span>Source: yourcompany.com/refund-policy</span>
                  </div>
                </div>
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-none bg-muted p-3">
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">
                    Visitor
                  </p>
                  क्या आप हिंदी में बात कर सकते हो?
                </div>
                <div className="mr-auto max-w-[85%] rounded-2xl rounded-tl-none border bg-card p-3">
                  <p className="mb-1 text-xs font-bold text-primary">SnapBot</p>
                  हाँ, मैं आपकी वेबसाइट की जानकारी के आधार पर हिंदी और Hinglish
                  दोनों में जवाब दे सकता हूँ।
                </div>
              </div>
            </div>
          </ScrollRevealSection>
        </div>
      </div>
    </section>
  );
}
