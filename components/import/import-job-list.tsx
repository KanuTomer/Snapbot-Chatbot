"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Globe, Trash2 } from "lucide-react";

import { ImportStatusBadge } from "@/components/import/import-status-badge";
import { ReindexButton } from "@/components/rag/reindex-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatStableDateTime } from "@/lib/format/date";
import type { ImportJob, ImportedPage } from "@/types";

type ImportJobListProps = {
  orgId: string;
  initialJobs: ImportJob[];
};

type JobWithPages = ImportJob & {
  pages?: ImportedPage[];
};

export function ImportJobList(props: ImportJobListProps) {
  const resetKey = [
    props.orgId,
    ...props.initialJobs.map(
      (job) =>
        `${job.id}:${job.updated_at}:${job.status}:${job.page_count}`
    ),
  ].join("|");

  return <ImportJobListState key={resetKey} {...props} />;
}

function ImportJobListState({ orgId, initialJobs }: ImportJobListProps) {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobWithPages[]>(initialJobs);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  const hasActiveJobs = jobs.some(
    (job) => job.status === "pending" || job.status === "processing"
  );
  const allSelected = jobs.length > 0 && selectedIds.length === jobs.length;

  useEffect(() => {
    if (!hasActiveJobs) return;

    const interval = setInterval(async () => {
      const response = await fetch(`/api/organizations/${orgId}/imports`);
      if (!response.ok) return;

      const data = await response.json();
      setJobs(data.jobs ?? []);
    }, 4000);

    return () => clearInterval(interval);
  }, [orgId, hasActiveJobs]);

  function toggleSelect(jobId: string) {
    setSelectedIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(jobs.map((job) => job.id));
  }

  async function handleDeleteSelected() {
    if (selectedIds.length === 0) return;

    const confirmed = confirm(
      `Delete ${selectedIds.length} import${selectedIds.length === 1 ? "" : "s"}? This removes the related pages and searchable chunks from your knowledge base.`
    );
    if (!confirmed) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/organizations/${orgId}/imports`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobIds: selectedIds }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        alert(data.error ?? "Failed to delete imports");
        return;
      }

      const removed = new Set(selectedIds);
      setJobs((prev) => prev.filter((job) => !removed.has(job.id)));
      setSelectedIds([]);
      if (expandedJobId && removed.has(expandedJobId)) {
        setExpandedJobId(null);
      }
      router.refresh();
    } catch {
      alert("Something went wrong. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  async function toggleJob(jobId: string) {
    if (expandedJobId === jobId) {
      setExpandedJobId(null);
      return;
    }

    const response = await fetch(
      `/api/organizations/${orgId}/imports/${jobId}`
    );
    if (!response.ok) return;

    const data = await response.json();
    setJobs((prev) =>
      prev.map((job) =>
        job.id === jobId ? { ...job, pages: data.pages ?? [] } : job
      )
    );
    setExpandedJobId(jobId);
  }

  if (jobs.length === 0) {
    return (
      <EmptyState
        icon={Globe}
        title="No imports yet"
        description="Enter a website URL to crawl and import its pages."
        compact
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleSelectAll}
            className="size-4 rounded border"
            aria-label="Select all imports"
          />
          Select all
        </label>
        {selectedIds.length > 0 ? (
          <Button
            variant="destructive"
            size="sm"
            disabled={deleting}
            onClick={handleDeleteSelected}
          >
            <Trash2 className="size-3.5" />
            {deleting
              ? "Deleting…"
              : `Delete selected (${selectedIds.length})`}
          </Button>
        ) : null}
      </div>

      {jobs.map((job) => {
        const selected = selectedIds.includes(job.id);
        return (
          <Card key={job.id} size="sm">
            <CardHeader className="pb-2">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelect(job.id)}
                    onClick={(event) => event.stopPropagation()}
                    className="mt-1 size-4 shrink-0 rounded border"
                    aria-label={`Select ${job.source_url}`}
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-pointer text-left"
                    onClick={() => toggleJob(job.id)}
                  >
                    <CardTitle className="flex items-center gap-2 truncate text-base">
                      {job.source_type === "file" ? (
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <Globe className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">{job.source_url}</span>
                    </CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-2">
                      <span>
                        {formatStableDateTime(job.created_at)} ·{" "}
                        {job.page_count} page{job.page_count !== 1 ? "s" : ""}
                      </span>
                      {job.source_type === "file" && job.file_type && (
                        <Badge variant="outline" className="uppercase">
                          {job.file_type}
                        </Badge>
                      )}
                    </CardDescription>
                  </button>
                </div>
                <ImportStatusBadge status={job.status} />
              </div>
            </CardHeader>

            {job.error_message && (
              <CardContent className="pt-0">
                <p className="text-sm text-destructive">{job.error_message}</p>
              </CardContent>
            )}

            {expandedJobId === job.id && job.pages && job.pages.length > 0 && (
              <>
                <Separator />
                <CardContent className="space-y-3 pt-4">
                  {job.pages.map((page) => (
                    <div
                      key={page.id}
                      className="rounded-lg border p-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 font-medium">
                            <FileText className="size-4 shrink-0 text-muted-foreground" />
                            <span className="truncate">
                              {page.title ?? "Untitled page"}
                            </span>
                          </p>
                          {job.source_type !== "file" && (
                            <p className="mt-1 truncate text-sm text-muted-foreground">
                              {page.url}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <ReindexButton
                            orgId={orgId}
                            importedPageId={page.id}
                            label="Re-index"
                          />
                          {job.source_type !== "file" && (
                            <a
                              href={page.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <ExternalLink className="size-4" />
                            </a>
                          )}
                        </div>
                      </div>
                      {page.markdown_content && (
                        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                          {page.markdown_content.slice(0, 300)}
                          {page.markdown_content.length > 300 ? "..." : ""}
                        </p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </>
            )}

            {expandedJobId === job.id &&
              job.status === "completed" &&
              (!job.pages || job.pages.length === 0) && (
                <>
                  <Separator />
                  <CardContent className="py-4 text-sm text-muted-foreground">
                    {job.source_type === "file"
                      ? "No pages were imported from this document."
                      : "No pages were imported from this website."}
                  </CardContent>
                </>
              )}
          </Card>
        );
      })}
    </div>
  );
}
