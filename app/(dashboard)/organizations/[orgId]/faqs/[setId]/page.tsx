import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { getFaqSetById } from "@/lib/actions/faq";
import { getOrganizationById } from "@/lib/actions/organization";
import { FaqEditor } from "@/components/faq/faq-editor";
import { Button } from "@/components/ui/button";

type FaqEditorPageProps = {
  params: Promise<{ orgId: string; setId: string }>;
};

export async function generateMetadata({
  params,
}: FaqEditorPageProps): Promise<Metadata> {
  const { orgId, setId } = await params;
  const faqSet = await getFaqSetById(orgId, setId);

  return {
    title: faqSet?.title ?? "FAQ Editor",
    description: "Edit and publish generated FAQs",
  };
}

export default async function FaqEditorPage({ params }: FaqEditorPageProps) {
  const { orgId, setId } = await params;
  const [organization, faqSet] = await Promise.all([
    getOrganizationById(orgId),
    getFaqSetById(orgId, setId),
  ]);

  if (!organization || !faqSet) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <Button
          variant="outline"
          size="icon"
          render={<Link href={`/organizations/${orgId}/faqs`} />}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {faqSet.title}
          </h1>
          <p className="text-muted-foreground">
            {faqSet.status === "published"
              ? "Published FAQs"
              : "Review and edit before publishing"}
          </p>
        </div>
      </div>

      <FaqEditor orgId={orgId} faqSet={faqSet} initialFaqs={faqSet.faqs} />
    </div>
  );
}
