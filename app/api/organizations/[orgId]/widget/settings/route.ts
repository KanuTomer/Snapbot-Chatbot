import { NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import { isWidgetThemeColors } from "@/lib/widget/custom-colors";
import { DEFAULT_WIDGET_SETTINGS, isWidgetOpenAnimation } from "@/lib/widget/constants";
import { createClient } from "@/lib/supabase/server";
import {
  getPublishedSuggestedFaqs,
  getWidgetSettings,
} from "@/lib/widget/config";
import { updateWidgetSettingsSchema } from "@/lib/validations/widget-settings";
import { STALE_SETTINGS_CODE, STALE_SETTINGS_MESSAGE } from "@/lib/utils/stale-save";
import { normalizeApprovedWidgetOrigins } from "@/lib/widget/approved-origins";
import type { Database } from "@/types/database";
import type { WidgetIconPreset, WidgetSettings, WidgetThemeColors, WidgetThemeId } from "@/types";

type WidgetSettingsUpdate =
  Database["public"]["Tables"]["widget_settings"]["Update"];
type WidgetSettingsInsert =
  Database["public"]["Tables"]["widget_settings"]["Insert"];

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

type WidgetSettingsRow = {
  title: string;
  theme: string;
  icon_preset: string;
  icon_url: string | null;
  chat_model: string | null;
  welcome_message: string | null;
  launcher_hint: string | null;
  show_powered_by: boolean;
  powered_by_text: string | null;
  powered_by_url: string | null;
  custom_colors: WidgetThemeColors | null;
  color_mode: string | null;
  dark_colors: WidgetThemeColors | null;
  approved_origins?: string[] | null;
  open_animation?: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(organizationId: string, row: WidgetSettingsRow): WidgetSettings {
  return {
    organizationId,
    title: row.title,
    theme: row.theme as WidgetThemeId,
    iconPreset: row.icon_preset as WidgetIconPreset,
    iconUrl: row.icon_url,
    chatModel: (row.chat_model ?? null) as WidgetSettings["chatModel"],
    welcomeMessage: row.welcome_message,
    launcherHint: row.launcher_hint,
    showPoweredBy: row.show_powered_by,
    poweredByText: row.powered_by_text,
    poweredByUrl: row.powered_by_url,
    customColors: isWidgetThemeColors(row.custom_colors)
      ? row.custom_colors
      : null,
    colorMode: row.color_mode === "auto" ? "auto" : "fixed",
    darkColors: isWidgetThemeColors(row.dark_colors) ? row.dark_colors : null,
    approvedOrigins: Array.isArray(row.approved_origins)
      ? row.approved_origins
      : [],
    openAnimation: isWidgetOpenAnimation(row.open_animation)
      ? row.open_animation
      : DEFAULT_WIDGET_SETTINGS.openAnimation,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await getOrgAccess(orgId);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const settings = await getWidgetSettings(orgId);
  const suggestedFaqs = await getPublishedSuggestedFaqs(orgId);

  return NextResponse.json({ settings, suggestedFaqs });
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await getOrgAccess(orgId);
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateWidgetSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const payload: WidgetSettingsInsert = {
    organization_id: orgId,
    title: parsed.data.title,
    theme: parsed.data.theme,
    icon_preset: parsed.data.iconPreset,
    icon_url: parsed.data.iconUrl ?? null,
    welcome_message: parsed.data.welcomeMessage ?? null,
    launcher_hint: parsed.data.launcherHint?.trim() || null,
    updated_at: new Date().toISOString(),
    custom_colors:
      parsed.data.theme === "custom"
        ? (parsed.data.customColors ?? null)
        : null,
  };
  if (parsed.data.colorMode !== undefined) {
    payload.color_mode = parsed.data.colorMode;
    payload.dark_colors =
      parsed.data.colorMode === "auto" ? (parsed.data.darkColors ?? null) : null;
  }
  if (parsed.data.openAnimation !== undefined) {
    payload.open_animation = parsed.data.openAnimation;
  }
  if (parsed.data.approvedOrigins !== undefined) {
    (payload as WidgetSettingsInsert & { approved_origins: string[] }).approved_origins =
      normalizeApprovedWidgetOrigins(parsed.data.approvedOrigins);
  }

  if (parsed.data.showPoweredBy !== undefined) {
    payload.show_powered_by = parsed.data.showPoweredBy;
  }
  if (parsed.data.poweredByText !== undefined) {
    payload.powered_by_text = parsed.data.poweredByText;
  }
  if (parsed.data.poweredByUrl !== undefined) {
    payload.powered_by_url = parsed.data.poweredByUrl;
  }

  const { data: existing } = await supabase
    .from("widget_settings")
    .select("organization_id")
    .eq("organization_id", orgId)
    .maybeSingle();

  let update = supabase
    .from("widget_settings")
    .update(payload satisfies WidgetSettingsUpdate)
    .eq("organization_id", orgId);
  // Only while the row is still the version the page loaded.
  if (existing && parsed.data.expectedUpdatedAt) {
    update = update.eq("updated_at", parsed.data.expectedUpdatedAt);
  }

  const { data, error } = existing
    ? await update.select("*").maybeSingle()
    : await supabase.from("widget_settings").insert(payload).select("*").single();

  if (existing && !error && !data) {
    return NextResponse.json(
      { error: STALE_SETTINGS_MESSAGE, code: STALE_SETTINGS_CODE },
      { status: 409 }
    );
  }

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to save settings" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    settings: mapRow(orgId, data as WidgetSettingsRow),
  });
}
