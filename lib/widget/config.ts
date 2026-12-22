import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDefaultChatModel, resolveChatModelId } from "@/lib/system/default-ai-model";
import { isWidgetThemeColors } from "@/lib/widget/custom-colors";
import {
  DEFAULT_WELCOME_MESSAGE,
  DEFAULT_WIDGET_SETTINGS,
  isWidgetOpenAnimation,
} from "@/lib/widget/constants";
import { toWidgetPublicConfig } from "@/lib/widget/public-config";
import type { WidgetIconPreset } from "@/lib/widget/icons";
import type { WidgetThemeId } from "@/lib/widget/themes";
import type {
  WidgetBranding,
  WidgetOpenAnimation,
  WidgetPublicConfig,
  WidgetSettings,
  WidgetSuggestedFaq,
  WidgetThemeColors,
} from "@/types";

export { DEFAULT_WELCOME_MESSAGE, DEFAULT_WIDGET_SETTINGS };

type RpcConfigRow = {
  title: string;
  theme: string;
  iconPreset: string;
  iconUrl: string | null;
  welcomeMessage: string | null;
  showPoweredBy?: boolean;
  poweredByText?: string | null;
  poweredByUrl?: string | null;
  suggestedFaqs: WidgetSuggestedFaq[];
};

type WidgetSettingsRow = {
  title: string;
  theme: string;
  icon_preset: string;
  icon_url: string | null;
  chat_model: string | null;
  welcome_message: string | null;
  launcher_hint?: string | null;
  show_powered_by?: boolean;
  powered_by_text?: string | null;
  powered_by_url?: string | null;
  custom_colors?: WidgetThemeColors | null;
  color_mode?: string | null;
  dark_colors?: WidgetThemeColors | null;
  approved_origins?: string[] | null;
  open_animation?: string | null;
  created_at: string;
  updated_at: string;
};

function parseCustomColors(value: unknown): WidgetThemeColors | null {
  if (isWidgetThemeColors(value)) return value;
  return null;
}

function mapSettingsRow(
  organizationId: string,
  row: WidgetSettingsRow
): WidgetSettings {
  return {
    organizationId,
    title: row.title,
    theme: row.theme as WidgetThemeId,
    iconPreset: row.icon_preset as WidgetIconPreset,
    iconUrl: row.icon_url,
    chatModel: (row.chat_model ?? null) as WidgetSettings["chatModel"],
    welcomeMessage: row.welcome_message,
    launcherHint: row.launcher_hint ?? null,
    showPoweredBy: row.show_powered_by ?? false,
    poweredByText: row.powered_by_text ?? null,
    poweredByUrl: row.powered_by_url ?? null,
    customColors: parseCustomColors(row.custom_colors),
    colorMode: row.color_mode === "auto" ? "auto" : "fixed",
    darkColors: parseCustomColors(row.dark_colors),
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

// Every organization may set its own powered-by footer (no plan gate).
function resolvePublicBranding(
  raw: Pick<RpcConfigRow, "showPoweredBy" | "poweredByText" | "poweredByUrl">
): WidgetBranding {
  return {
    showPoweredBy: Boolean(raw.showPoweredBy),
    poweredByText: raw.poweredByText ?? null,
    poweredByUrl: raw.poweredByUrl ?? null,
  };
}

export async function getWidgetSettings(
  orgId: string
): Promise<WidgetSettings> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("widget_settings")
    .select("*")
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!data) {
    const now = new Date().toISOString();
    return {
      organizationId: orgId,
      ...DEFAULT_WIDGET_SETTINGS,
      customColors: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  return mapSettingsRow(orgId, data as WidgetSettingsRow);
}

export async function getOrCreateWidgetSettings(
  orgId: string
): Promise<WidgetSettings> {
  const existing = await getWidgetSettings(orgId);
  const supabase = await createClient();

  const { data: row } = await supabase
    .from("widget_settings")
    .select("organization_id")
    .eq("organization_id", orgId)
    .maybeSingle();

  if (row) return existing;

  // No chat_model: the project follows the platform default.
  const { data: created, error } = await supabase
    .from("widget_settings")
    .insert({
      organization_id: orgId,
      title: DEFAULT_WIDGET_SETTINGS.title,
      theme: DEFAULT_WIDGET_SETTINGS.theme,
      icon_preset: DEFAULT_WIDGET_SETTINGS.iconPreset,
    })
    .select("*")
    .single();

  if (error || !created) {
    return existing;
  }

  return mapSettingsRow(orgId, created as WidgetSettingsRow);
}

/** The org's chat model, else the platform default (same rule as chat preparation). */
export async function getOrgChatModel(orgId: string): Promise<string> {
  const { data } = await createAdminClient()
    .from("widget_settings")
    .select("chat_model")
    .eq("organization_id", orgId)
    .maybeSingle();
  return data?.chat_model ? resolveChatModelId(data.chat_model) : getDefaultChatModel();
}

export async function buildPublicWidgetConfig(
  orgId: string,
  widgetKey: string,
  prefersDark = false
): Promise<WidgetPublicConfig | null> {
  // Kept for existing callers; theme colours don't depend on it.
  void prefersDark;
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("get_widget_public_config", {
    p_organization_id: orgId,
    p_widget_key: widgetKey,
  });

  if (error || !data) {
    return null;
  }

  const raw = data as RpcConfigRow;
  // The RPC has validated the org and key. Read the display fields it doesn't
  // return with the admin client: widget visitors are anonymous, so the
  // members-only RLS on widget_settings would hide the row and fall back to
  // defaults (no launcher hint, default colours).
  const { data: row } = await supabase
    .from("widget_settings")
    .select("theme, icon_preset, launcher_hint, custom_colors, color_mode, dark_colors, open_animation")
    .eq("organization_id", orgId)
    .maybeSingle();
  const branding = resolvePublicBranding(raw);

  return toWidgetPublicConfig(
    {
      title: raw.title,
      theme: (raw.theme || row?.theme || DEFAULT_WIDGET_SETTINGS.theme) as WidgetThemeId,
      customColors: parseCustomColors(row?.custom_colors),
      colorMode: row?.color_mode === "auto" ? "auto" : "fixed",
      darkColors: parseCustomColors(row?.dark_colors),
      iconPreset: (raw.iconPreset || row?.icon_preset || DEFAULT_WIDGET_SETTINGS.iconPreset) as WidgetIconPreset,
      iconUrl: raw.iconUrl,
      welcomeMessage: raw.welcomeMessage,
      launcherHint: row?.launcher_hint ?? null,
      openAnimation: (row?.open_animation ?? DEFAULT_WIDGET_SETTINGS.openAnimation) as WidgetOpenAnimation,
    },
    {
      suggestedFaqs: Array.isArray(raw.suggestedFaqs) ? raw.suggestedFaqs : [],
      branding,
    }
  );
}

export async function getPublishedSuggestedFaqs(
  orgId: string
): Promise<WidgetSuggestedFaq[]> {
  const supabase = await createClient();

  const { data: faqSet } = await supabase
    .from("faq_sets")
    .select("id")
    .eq("organization_id", orgId)
    .eq("status", "published")
    .eq("generation_status", "completed")
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!faqSet) return [];

  const { data: faqs } = await supabase
    .from("faqs")
    .select("question, answer")
    .eq("faq_set_id", faqSet.id)
    .order("sort_order", { ascending: true })
    .limit(3);

  return (faqs ?? []).map((f) => ({
    question: f.question,
    answer: f.answer,
  }));
}
