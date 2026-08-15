import Link from "next/link";
import { BookOpen, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { KnowledgePage } from "@/types";

type DashboardKnowledgeSectionProps = {
  pages: KnowledgePage[];
  totalPages: number;
};

export function DashboardKnowledgeSection({
  pages,
  totalPages,
}: DashboardKnowledgeSectionProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Knowledge base</h2>
          <p className="text-sm text-muted-foreground">
            {totalPages} imported page{totalPages !== 1 ? "s" : ""} across your
            organizations
          </p>
        </div>
        <Button variant="outline" render={<Link href="/knowledge" />}>
          <BookOpen className="size-4" />
          View all
        </Button>
      </div>

      {pages.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <BookOpen className="mb-4 size-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-medium">No pages yet</h3>
            <p className="mb-4 max-w-sm text-sm text-muted-foreground">
              Import a website from an organization to start building your
              knowledge base.
            </p>
            <Button render={<Link href="/organizations" />}>
              Go to organizations
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {pages.map((page) => (
            <Card key={page.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="size-4 text-muted-foreground" />
                  <Link
                    href={`/organizations/${page.organization_id}/knowledge/${page.id}`}
                    className="truncate hover:underline"
                  >
                    {page.title ?? "Untitled page"}
                  </Link>
                </CardTitle>
                <CardDescription className="truncate">
                  {page.organization_name} · {page.url}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
