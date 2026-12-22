import { createAdminClient } from "@/lib/supabase/admin";

/** The widget shows the first 3 FAQs of the newest published set as chips. */
const CHIP_COUNT = 3;

/**
 * The stored answer for a suggested-FAQ chip the visitor clicked, or null when
 * the question isn't one of the org's current chips (then it's answered like
 * any typed question). Reads with the service role after the widget's own
 * key, origin and session checks.
 */
export async function getSuggestedFaqAnswer(
  orgId: string,
  question: string
): Promise<string | null> {
  try {
    return await findSuggestedFaqAnswer(orgId, question);
  } catch (error) {
    // Never fail the chat: without the stored answer it's answered normally.
    console.warn("[faq-chip] Lookup failed:", error);
    return null;
  }
}

async function findSuggestedFaqAnswer(orgId: string, question: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data: faqSet } = await admin
    .from("faq_sets")
    .select("id")
    .eq("organization_id", orgId)
    .eq("status", "published")
    .eq("generation_status", "completed")
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!faqSet) return null;

  const { data: faqs } = await admin
    .from("faqs")
    .select("question, answer")
    .eq("faq_set_id", faqSet.id)
    .order("sort_order", { ascending: true })
    .limit(CHIP_COUNT);

  const wanted = question.trim();
  return faqs?.find((faq) => faq.question.trim() === wanted)?.answer ?? null;
}
