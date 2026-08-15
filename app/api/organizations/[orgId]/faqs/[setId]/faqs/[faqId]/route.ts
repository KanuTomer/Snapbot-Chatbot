import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";
import { updateFaqSchema } from "@/lib/validations/faq";

type RouteContext = {
  params: Promise<{ orgId: string; setId: string; faqId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, setId, faqId } = await context.params;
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

  const parsed = updateFaqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const { data: faqSet } = await supabase
    .from("faq_sets")
    .select("id, status")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!faqSet) {
    return NextResponse.json({ error: "FAQ set not found" }, { status: 404 });
  }

  const { data: targetFaq } = await supabase
    .from("faqs")
    .select("sort_order")
    .eq("id", faqId)
    .eq("faq_set_id", setId)
    .maybeSingle();

  if (!targetFaq) {
    return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
  }

  if (
    targetFaq.sort_order < 3 &&
    parsed.data.question.length > 120
  ) {
    return NextResponse.json(
      { error: "Widget FAQ questions must be 120 characters or less" },
      { status: 400 }
    );
  }

  const { data: faq, error } = await supabase
    .from("faqs")
    .update({
      question: parsed.data.question,
      answer: parsed.data.answer,
    })
    .eq("id", faqId)
    .eq("faq_set_id", setId)
    .eq("organization_id", orgId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!faq) {
    return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
  }

  return NextResponse.json({ faq });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, setId, faqId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();

  const { data: faqSet } = await supabase
    .from("faq_sets")
    .select("id, status")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!faqSet) {
    return NextResponse.json({ error: "FAQ set not found" }, { status: 404 });
  }

  const { error: deleteError } = await supabase
    .from("faqs")
    .delete()
    .eq("id", faqId)
    .eq("faq_set_id", setId)
    .eq("organization_id", orgId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  const { count } = await supabase
    .from("faqs")
    .select("*", { count: "exact", head: true })
    .eq("faq_set_id", setId);

  await supabase
    .from("faq_sets")
    .update({ faq_count: count ?? 0 })
    .eq("id", setId);

  return NextResponse.json({ success: true });
}
