import { NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import { leadStatusUpdateSchema } from "@/lib/qualification/lead-status";
import { toE164 } from "@/lib/qualification/phone";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = {
  params: Promise<{ orgId: string; visitorId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, visitorId } = await context.params;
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

  const parsed = leadStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();

  const { data: existingProfile } = await admin
    .from("visitor_profiles")
    .select("id, phone, phone_e164")
    .eq("organization_id", orgId)
    .eq("visitor_id", visitorId)
    .maybeSingle();

  if (!existingProfile) {
    return NextResponse.json(
      { error: "Visitor profile not found" },
      { status: 404 }
    );
  }

  if (parsed.data.leadStatus === "whatsapp_sent") {
    const phoneE164 =
      existingProfile.phone_e164 ??
      (existingProfile.phone ? toE164(existingProfile.phone) : null);
    if (!phoneE164) {
      return NextResponse.json(
        { error: "This visitor has no valid phone number" },
        { status: 400 }
      );
    }
  }

  const { error: updateError } = await admin
    .from("visitor_profiles")
    .update({
      lead_status: parsed.data.leadStatus,
      lead_status_updated_at: now,
      ...(parsed.data.leadNotes !== undefined
        ? { lead_notes: parsed.data.leadNotes }
        : {}),
      updated_at: now,
    })
    .eq("organization_id", orgId)
    .eq("visitor_id", visitorId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  if (parsed.data.leadStatus === "whatsapp_sent") {
    await admin.from("notification_logs").insert({
      organization_id: orgId,
      visitor_id: visitorId,
      channel: "whatsapp",
      status: "sent",
      payload: { source: "leads_inbox_quick_connect" },
      created_by: user.id,
    });
  }

  return NextResponse.json({
    leadStatus: parsed.data.leadStatus,
    leadStatusUpdatedAt: now,
  });
}
