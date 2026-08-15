"use server";

import { createClient } from "@/lib/supabase/server";
import type { Faq, FaqSet, FaqSetWithFaqs } from "@/types";

export async function getFaqSets(orgId: string): Promise<FaqSet[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("faq_sets")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data;
}

export async function getFaqSetById(
  orgId: string,
  setId: string
): Promise<FaqSetWithFaqs | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: faqSet, error: setError } = await supabase
    .from("faq_sets")
    .select("*")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (setError || !faqSet) return null;

  const { data: faqs, error: faqsError } = await supabase
    .from("faqs")
    .select("*")
    .eq("faq_set_id", setId)
    .order("sort_order", { ascending: true });

  if (faqsError) return null;

  return {
    ...faqSet,
    faqs: (faqs ?? []) as Faq[],
  };
}
