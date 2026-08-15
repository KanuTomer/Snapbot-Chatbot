import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{ orgId: string; pageId: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, pageId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();

  const { data: page, error: pageError } = await supabase
    .from("imported_pages")
    .select("id, import_job_id")
    .eq("id", pageId)
    .maybeSingle();

  if (pageError) {
    return NextResponse.json({ error: pageError.message }, { status: 500 });
  }

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .select("id")
    .eq("id", page.import_job_id)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (jobError) {
    return NextResponse.json({ error: jobError.message }, { status: 500 });
  }

  if (!job) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const { error: deleteError } = await supabase
    .from("imported_pages")
    .delete()
    .eq("id", pageId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  const { count } = await supabase
    .from("imported_pages")
    .select("*", { count: "exact", head: true })
    .eq("import_job_id", page.import_job_id);

  await supabase
    .from("import_jobs")
    .update({ page_count: count ?? 0 })
    .eq("id", page.import_job_id);

  return NextResponse.json({ success: true });
}
