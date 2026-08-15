import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";
import { createFaqSchema } from "@/lib/validations/widget-settings";

type RouteContext = {
  params: Promise<{ orgId: string; setId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, setId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createFaqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const { data: faqSet } = await supabase
    .from("faq_sets")
    .select("id, generation_status")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!faqSet) {
    return NextResponse.json({ error: "FAQ set not found" }, { status: 404 });
  }

  if (faqSet.generation_status !== "completed") {
    return NextResponse.json(
      { error: "FAQs are still being generated" },
      { status: 409 }
    );
  }

  const { data: lastFaq } = await supabase
    .from("faqs")
    .select("sort_order")
    .eq("faq_set_id", setId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSortOrder = (lastFaq?.sort_order ?? -1) + 1;

  const { data: faq, error } = await supabase
    .from("faqs")
    .insert({
      faq_set_id: setId,
      organization_id: orgId,
      question: parsed.data.question,
      answer: parsed.data.answer,
      sort_order: nextSortOrder,
    })
    .select("*")
    .single();

  if (error || !faq) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create FAQ" },
      { status: 500 }
    );
  }

  const { count } = await supabase
    .from("faqs")
    .select("*", { count: "exact", head: true })
    .eq("faq_set_id", setId);

  await supabase
    .from("faq_sets")
    .update({ faq_count: count ?? 0 })
    .eq("id", setId);

  return NextResponse.json({ faq }, { status: 201 });
}
