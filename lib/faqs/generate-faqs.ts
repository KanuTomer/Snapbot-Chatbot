import {
  buildContentFromPages,
  generateFaqsFromContent,
} from "@/lib/gemini/client";
import { resolveChatModelForBillingUser } from "@/lib/system/resolve-chat-model";
import { recordUsageAndCredits } from "@/lib/billing/enforcement";
import { getBillingUserForOrg } from "@/lib/billing/usage";
import { resolveApiKey } from "@/lib/providers/resolver";
import { isProviderError } from "@/lib/providers/provider-error";
import { reportProviderErrorAwait } from "@/lib/providers/report-provider-error";
import { createClient } from "@/lib/supabase/server";

const FAQ_COUNT = 50;

export async function processFaqGeneration(faqSetId: string): Promise<void> {
  const supabase = await createClient();

  const { data: faqSet, error: fetchError } = await supabase
    .from("faq_sets")
    .select("id, organization_id, import_job_id, generation_status")
    .eq("id", faqSetId)
    .single();

  if (fetchError || !faqSet) {
    throw new Error("FAQ set not found");
  }

  if (faqSet.generation_status !== "pending") {
    return;
  }

  await supabase
    .from("faq_sets")
    .update({ generation_status: "generating" })
    .eq("id", faqSetId);

  try {
    let pagesQuery = supabase
      .from("imported_pages")
      .select("title, url, markdown_content, import_job_id");

    if (faqSet.import_job_id) {
      pagesQuery = pagesQuery.eq("import_job_id", faqSet.import_job_id);
    } else {
      const { data: jobs } = await supabase
        .from("import_jobs")
        .select("id")
        .eq("organization_id", faqSet.organization_id);

      const jobIds = jobs?.map((job) => job.id) ?? [];
      if (jobIds.length === 0) {
        throw new Error("No imported content found. Import a website first.");
      }

      pagesQuery = pagesQuery.in("import_job_id", jobIds);
    }

    const { data: pages, error: pagesError } = await pagesQuery;

    if (pagesError || !pages?.length) {
      throw new Error("No imported content found. Import a website first.");
    }

    const content = buildContentFromPages(pages);
    const billingUserId = await getBillingUserForOrg(faqSet.organization_id);
    const geminiKey = await resolveApiKey(billingUserId, "gemini");
    const chatModel = await resolveChatModelForBillingUser(billingUserId);
    const generatedFaqs = await generateFaqsFromContent(
      content,
      FAQ_COUNT,
      geminiKey,
      chatModel
    );

    const faqRecords = generatedFaqs.map((faq, index) => ({
      faq_set_id: faqSetId,
      organization_id: faqSet.organization_id,
      question: faq.question,
      answer: faq.answer,
      sort_order: index + 1,
    }));

    const { error: insertError } = await supabase.from("faqs").insert(faqRecords);

    if (insertError) {
      throw new Error(insertError.message);
    }

    await supabase
      .from("faq_sets")
      .update({
        generation_status: "completed",
        faq_count: faqRecords.length,
      })
      .eq("id", faqSetId);

    await recordUsageAndCredits(billingUserId, "generate_faq", {
      orgId: faqSet.organization_id,
    });
  } catch (error) {
    if (isProviderError(error)) {
      const billingUserId = await getBillingUserForOrg(faqSet.organization_id).catch(
        () => null
      );
      await reportProviderErrorAwait({
        provider: error.provider,
        operation: error.operation,
        error,
        userId: billingUserId,
        orgId: faqSet.organization_id,
      });
    }

    const message =
      error instanceof Error ? error.message : "Unknown error during FAQ generation";

    await supabase
      .from("faq_sets")
      .update({
        generation_status: "failed",
        error_message: message,
      })
      .eq("id", faqSetId);
  }
}
