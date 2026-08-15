import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { getKnowledgePageById } from "@/lib/actions/knowledge";
import { getOrganizationById } from "@/lib/actions/organization";
import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { DeletePageButton } from "@/components/knowledge/delete-page-button";
import { MarkdownContent } from "@/components/knowledge/markdown-content";
import { ReindexButton } from "@/components/rag/reindex-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type KnowledgeDetailPageProps = {
  params: Promise<{ orgId: string; pageId: string }>;
};

export async function generateMetadata({
  params,
}: KnowledgeDetailPageProps): Promise<Metadata> {
  const { orgId, pageId } = await params;
  const page = await getKnowledgePageById(orgId, pageId);

  return {
    title: page?.title ?? "Page",
    description: page?.url ?? "Knowledge base page",
  };
}

export default async function KnowledgeDetailPage({
  params,
}: KnowledgeDetailPageProps) {
  const { orgId, pageId } = await params;
  const [organization, page] = await Promise.all([
    getOrganizationById(orgId),
    getKnowledgePageById(orgId, pageId),
  ]);

  if (!organization || !page) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <Button
            variant="outline"
            size="icon"
            render={<Link href={orgKnowledgeHref(orgId)} />}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {page.title ?? "Untitled page"}
            </h1>
            <p className="mt-1 truncate text-muted-foreground">{page.url}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Source: {page.source_url}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" render={<a href={page.url} target="_blank" rel="noopener noreferrer" />}>
            <ExternalLink className="size-4" />
            Open original
          </Button>
          <ReindexButton orgId={orgId} importedPageId={page.id} label="Re-index" />
          <DeletePageButton orgId={orgId} pageId={page.id} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Content</CardTitle>
          <CardDescription>
            Imported on{" "}
            {new Date(page.created_at).toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-6">
          {page.markdown_content ? (
            <MarkdownContent content={page.markdown_content} />
          ) : (
            <p className="text-muted-foreground">No content available.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
