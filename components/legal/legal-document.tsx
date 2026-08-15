"use client";

import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";

type LegalDocumentProps = {
  content: string;
  className?: string;
};

export function LegalDocument({ content, className }: LegalDocumentProps) {
  return (
    <article
      className={cn(
        "prose prose-neutral dark:prose-invert max-w-none",
        "prose-headings:scroll-mt-24 prose-headings:font-bold prose-headings:tracking-tight text-foreground",
        "prose-h1:text-3xl prose-h1:mb-2",
        "prose-h2:mt-12 prose-h2:border-b prose-h2:border-border/60 prose-h2:pb-2 prose-h2:text-xl prose-h2:text-foreground",
        "prose-h3:text-lg prose-h3:mt-6",
        "prose-p:text-muted-foreground prose-p:leading-7 prose-p:text-[15px]",
        "prose-li:text-muted-foreground prose-li:text-[15px] prose-li:my-1.5",
        "prose-ul:list-disc prose-ol:list-decimal",
        "prose-a:text-purple-600 dark:prose-a:text-purple-400 prose-a:font-medium prose-a:no-underline hover:prose-a:underline",
        "prose-strong:text-foreground prose-strong:font-semibold",
        className
      )}
    >
      <ReactMarkdown
        components={{
          // Native tables ko fully styled glassmorphic elements me map karna
          table: ({ children }) => (
            <div className="my-6 w-full overflow-y-auto rounded-xl border border-border/80 bg-muted/30 shadow-sm backdrop-blur-sm">
              <table className="w-full text-left text-sm border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-border bg-muted/60 text-xs font-semibold uppercase tracking-wider text-foreground">
              {children}
            </thead>
          ),
          tbody: ({ children }) => <tbody className="divide-y divide-border/40">{children}</tbody>,
          tr: ({ children }) => <tr className="transition-colors hover:bg-muted/40">{children}</tr>,
          th: ({ children }) => <th className="px-4 py-3.5 font-semibold text-foreground">{children}</th>,
          td: ({ children }) => <td className="p-4 align-middle text-muted-foreground leading-relaxed">{children}</td>,
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}