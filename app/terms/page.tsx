import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Calendar, Clock, ScrollText } from "lucide-react";
import { readFile } from "fs/promises";
import path from "path";

import { LegalDocument } from "@/components/legal/legal-document";
import { MarketingFooter } from "@/components/landing/marketing-footer";
import { MarketingHeader } from "@/components/landing/marketing-header";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Terms of Service | SnapBot",
  description:
    "Terms and conditions for using SnapBot and its AI chatbot platform.",
};

async function getTermsContent(): Promise<string> {
  const filePath = path.join(process.cwd(), "content/legal/terms-of-service.md");
  return readFile(filePath, "utf8");
}

function parseHeadings(markdownContent: string) {
  const headingRegex = /^##\s+(.+)$/gm;
  const headings = [];
  let match;

  while ((match = headingRegex.exec(markdownContent)) !== null) {
    const rawTitle = match[1].trim();

    const title = rawTitle.replace(/\*\*/g, "");

    const id = title
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");

    headings.push({
      title,
      id,
    });
  }

  return headings;
}

export default async function TermsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const content = await getTermsContent();
  const headings = parseHeadings(content);

  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };

  return (
    <div className="flex min-h-screen flex-col bg-background selection:bg-purple-500/10 selection:text-purple-600 dark:selection:text-purple-400">
      <MarketingHeader
        user={Boolean(user)}
        userEmail={user?.email}
        userName={profile?.full_name}
      />

      <main className="flex-1 border-b border-border/40">
        <div className="relative overflow-hidden border-b border-border/50 bg-muted/20 py-12 md:py-16">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-purple-500/5 via-transparent to-transparent" />
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <Link
              href="/"
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className:
                  "mb-6 -ml-2 text-muted-foreground transition-colors hover:text-foreground",
              })}
            >
              <ArrowLeft className="mr-2 size-4" />
              Back to home
            </Link>

            <div className="flex flex-col gap-4">
              <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-600 dark:bg-purple-500/20 dark:text-purple-400">
                <ScrollText className="size-3.5" />
                Legal Framework
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Terms of Service
              </h1>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="size-4 text-muted-foreground/70" />
                  <span>Last updated: June 9, 2026</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="size-4 text-muted-foreground/70" />
                  <span>3 min read</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-[220px_1fr]">
            <aside className="hidden lg:block">
              <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
                <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/70">
                  On this page
                </p>
                <nav className="flex flex-col gap-2 border-l border-border/60">
                  {headings.map((heading) => (
                    <a
                      key={heading.id}
                      href={`#${heading.id}`}
                      className="block -ml-px border-l border-transparent pl-3 text-xs font-medium text-muted-foreground transition-colors hover:border-muted-foreground/40 hover:text-foreground"
                    >
                      {heading.title}
                    </a>
                  ))}
                </nav>
              </div>
            </aside>

            <div className="w-full max-w-3xl">
              <LegalDocument content={content} />
            </div>
          </div>
        </div>
      </main>

      <MarketingFooter
        userEmail={user?.email}
        userName={profile?.full_name}
      />
    </div>
  );
}
