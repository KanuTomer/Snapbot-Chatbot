import Link from "next/link";
import { ExternalLink, FileText } from "lucide-react";

import { DeletePageButton } from "@/components/knowledge/delete-page-button";
import { EmptyState } from "@/components/layout/empty-state";
import type { KnowledgePage } from "@/types";
import { formatStableDate } from "@/lib/format/date";

type KnowledgePageListProps = {
  orgId: string;
  pages: KnowledgePage[];
  showOrganization?: boolean;
};

export function KnowledgePageList({
  pages,
  showOrganization = false,
}: KnowledgePageListProps) {
  if (pages.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No pages found"
        description="Import a website to build your knowledge base."
        compact
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="hidden grid-cols-[1fr_auto_auto] gap-4 border-b bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
        <span>Page</span>
        <span>Date</span>
        <span className="text-right">Actions</span>
      </div>
      <div className="divide-y">
        {pages.map((page) => (
          <div
            key={page.id}
            className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/30 md:grid md:grid-cols-[1fr_auto_auto] md:items-center md:gap-4"
          >
            <div className="min-w-0">
              <Link
                href={`/organizations/${page.organization_id}/knowledge/${page.id}`}
                className="flex items-center gap-2 text-sm font-medium hover:underline"
              >
                <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{page.title ?? "Untitled page"}</span>
              </Link>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {page.url}
              </p>
              {showOrganization && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {page.organization_name}
                </p>
              )}
            </div>
            <span className="text-xs text-muted-foreground md:text-right">
              {formatStableDate(page.created_at)}
            </span>
            <div className="flex items-center gap-1 md:justify-end">
              <a
                href={page.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="size-3.5" />
              </a>
              <DeletePageButton orgId={page.organization_id} pageId={page.id} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
