import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";
import { reorderFaqsSchema } from "@/lib/validations/widget-settings";

type RouteContext = {
  params: Promise<{ orgId: string; setId: string }>;
};

const WIDGET_SLOT_LIMIT = 3;
const WIDGET_QUESTION_MAX = 120;

export async function PUT(request: Request, context: RouteContext) {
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

  const parsed = reorderFaqsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const { data: faqSet } = await supabase
    .from("faq_sets")
    .select("id")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!faqSet) {
    return NextResponse.json({ error: "FAQ set not found" }, { status: 404 });
  }

  const { data: existingFaqs } = await supabase
    .from("faqs")
    .select("id, question")
    .eq("faq_set_id", setId);

  if (!existingFaqs) {
    return NextResponse.json({ error: "Failed to load FAQs" }, { status: 500 });
  }

  const existingIds = new Set(existingFaqs.map((f) => f.id));
  if (
    parsed.data.orderedIds.length !== existingFaqs.length ||
    !parsed.data.orderedIds.every((id) => existingIds.has(id))
  ) {
    return NextResponse.json(
      { error: "Ordered IDs must match all FAQs in the set" },
      { status: 400 }
    );
  }

  const faqById = new Map(existingFaqs.map((f) => [f.id, f]));
  for (let i = 0; i < WIDGET_SLOT_LIMIT; i++) {
    const id = parsed.data.orderedIds[i];
    if (!id) continue;
    const faq = faqById.get(id);
    if (faq && faq.question.length > WIDGET_QUESTION_MAX) {
      return NextResponse.json(
        {
          error: `Widget FAQ ${i + 1} question must be ${WIDGET_QUESTION_MAX} characters or less`,
        },
        { status: 400 }
      );
    }
  }

  const updates = parsed.data.orderedIds.map((id, index) =>
    supabase
      .from("faqs")
      .update({ sort_order: index })
      .eq("id", id)
      .eq("faq_set_id", setId)
  );

  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    return NextResponse.json({ error: failed.error.message }, { status: 500 });
  }

  const { data: faqs } = await supabase
    .from("faqs")
    .select("*")
    .eq("faq_set_id", setId)
    .order("sort_order", { ascending: true });

  return NextResponse.json({ faqs: faqs ?? [] });
}
