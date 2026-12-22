import { NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

const MAX_ICON_SIZE = 500 * 1024;
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/svg+xml",
  "image/svg",
]);

export async function POST(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await getOrgAccess(orgId);
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Only PNG and SVG files are allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_ICON_SIZE) {
    return NextResponse.json(
      { error: "File must be 500KB or smaller" },
      { status: 400 }
    );
  }

  const ext = file.type.includes("svg") ? "svg" : "png";
  const filePath = `${orgId}/icon-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  // The request is authorized above. Keep storage mutations server-only so
  // authenticated browser clients cannot list or write arbitrary icon paths.
  const supabase = createAdminClient();

  const { error: uploadError } = await supabase.storage
    .from("widget-icons")
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("widget-icons").getPublicUrl(filePath);

  const { data: existing } = await supabase
    .from("widget_settings")
    .select("organization_id")
    .eq("organization_id", orgId)
    .maybeSingle();

  const updatePayload = {
    icon_url: publicUrl,
    updated_at: new Date().toISOString(),
  };

  // The page keeps the new `updated_at` so its next save isn't seen as stale.
  const { data: saved } = existing
    ? await supabase
        .from("widget_settings")
        .update(updatePayload)
        .eq("organization_id", orgId)
        .select("updated_at")
        .maybeSingle()
    : await supabase
        .from("widget_settings")
        .insert({
          organization_id: orgId,
          ...updatePayload,
        })
        .select("updated_at")
        .maybeSingle();

  return NextResponse.json({ iconUrl: publicUrl, updatedAt: saved?.updated_at ?? null });
}
