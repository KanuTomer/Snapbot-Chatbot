import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{ orgId: string; setId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, setId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();

  const { data: faqSet, error: setError } = await supabase
    .from("faq_sets")
    .select("id, generation_status, faq_count")
    .eq("id", setId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (setError) {
    return NextResponse.json({ error: setError.message }, { status: 500 });
  }

  if (!faqSet) {
    return NextResponse.json({ error: "FAQ set not found" }, { status: 404 });
  }

  if (faqSet.generation_status !== "completed") {
    return NextResponse.json(
      { error: "FAQs are still being generated" },
      { status: 409 }
    );
  }

  if (faqSet.faq_count === 0) {
    return NextResponse.json(
      { error: "No FAQs to publish" },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("faq_sets")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
    })
    .eq("id", setId)
    .select("*")
    .single();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: updateError?.message ?? "Failed to publish FAQs" },
      { status: 500 }
    );
  }

  return NextResponse.json({ faqSet: updated });
}
