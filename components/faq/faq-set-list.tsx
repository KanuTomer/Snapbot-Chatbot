import Link from "next/link";
import { ChevronRight, HelpCircle } from "lucide-react";

import { FaqStatusBadge } from "@/components/faq/faq-status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { FaqSet } from "@/types";
import { formatStableDate } from "@/lib/format/date";

type FaqSetListProps = {
  orgId: string;
  faqSets: FaqSet[];
};

export function FaqSetList({ orgId, faqSets }: FaqSetListProps) {
  if (faqSets.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <HelpCircle className="mb-4 size-12 text-muted-foreground" />
          <p className="text-muted-foreground">
            No FAQ sets yet. Generate FAQs from your imported website content.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {faqSets.map((faqSet) => (
        <Link key={faqSet.id} href={`/organizations/${orgId}/faqs/${faqSet.id}`}>
          <Card className="transition-colors hover:bg-muted/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate text-base">{faqSet.title}</CardTitle>
                <CardDescription>
                  {faqSet.faq_count} FAQ{faqSet.faq_count !== 1 ? "s" : ""} ·{" "}
                  {formatStableDate(faqSet.created_at)}
                </CardDescription>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <FaqStatusBadge
                  status={faqSet.status}
                  generationStatus={faqSet.generation_status}
                />
                <ChevronRight className="size-5 text-muted-foreground" />
              </div>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
