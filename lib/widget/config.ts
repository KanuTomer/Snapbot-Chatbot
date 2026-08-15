import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { planAllowsWhiteLabel } from "@/lib/billing/plan-features";
import { getBillingUserForOrg, getSubscription } from "@/lib/billing/usage";
import { getDefaultChatModel } from "@/lib/system/default-ai-model";
import { resolveChatModelForBillingUser } from "@/lib/system/resolve-chat-model";
import { isWidgetThemeColors } from "@/lib/widget/custom-colors";
import {
  DEFAULT_WELCOME_MESSAGE,
  DEFAULT_WIDGET_SETTINGS,
} from "@/lib/widget/constants";
import type { WidgetIconPreset } from "@/lib/widget/icons";
import { resolveThemeColors, type WidgetThemeId } from "@/lib/widget/themes";
import type {
  WidgetBranding,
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
  chat_model: string;
  welcome_message: string | null;
  launcher_hint?: string | null;
  show_powered_by?: boolean;
  powered_by_text?: string | null;
  powered_by_url?: string | null;
  custom_colors?: WidgetThemeColors | null;
  approved_origins?: string[] | null;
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
    chatModel: row.chat_model as WidgetSettings["chatModel"],
    welcomeMessage: row.welcome_message,
    launcherHint: row.launcher_hint ?? null,
    showPoweredBy: row.show_powered_by ?? false,
    poweredByText: row.powered_by_text ?? null,
    poweredByUrl: row.powered_by_url ?? null,
    customColors: parseCustomColors(row.custom_colors),
    approvedOrigins: Array.isArray(row.approved_origins)
      ? row.approved_origins
      : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolvePublicBranding(
  orgId: string,
  raw: Pick<RpcConfigRow, "showPoweredBy" | "poweredByText" | "poweredByUrl">
): Promise<WidgetBranding | undefined> {
  try {
    const billingUserId = await getBillingUserForOrg(orgId);
    const sub = await getSubscription(billingUserId);
    if (!sub || !planAllowsWhiteLabel(sub.plan)) {
      return undefined;
    }

    return {
      showPoweredBy: Boolean(raw.showPoweredBy),
      poweredByText: raw.poweredByText ?? null,
      poweredByUrl: raw.poweredByUrl ?? null,
    };
  } catch {
    return undefined;
  }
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
    const defaultModel = await getDefaultChatModel();
    return {
      organizationId: orgId,
      ...DEFAULT_WIDGET_SETTINGS,
      chatModel: defaultModel as WidgetSettings["chatModel"],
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

  const defaultModel = await getDefaultChatModel();

  const { data: created, error } = await supabase
    .from("widget_settings")
    .insert({
      organization_id: orgId,
      title: DEFAULT_WIDGET_SETTINGS.title,
      theme: DEFAULT_WIDGET_SETTINGS.theme,
      icon_preset: DEFAULT_WIDGET_SETTINGS.iconPreset,
      chat_model: defaultModel,
    })
    .select("*")
    .single();

  if (error || !created) {
    return existing;
  }

  return mapSettingsRow(orgId, created as WidgetSettingsRow);
}

export async function getOrgChatModel(orgId: string): Promise<string> {
  const billingUserId = await getBillingUserForOrg(orgId);
  return resolveChatModelForBillingUser(billingUserId);
}

export async function buildPublicWidgetConfig(
  orgId: string,
  widgetKey: string,
  prefersDark = false
): Promise<WidgetPublicConfig | null> {
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("get_widget_public_config", {
    p_organization_id: orgId,
    p_widget_key: widgetKey,
  });

  if (error || !data) {
    return null;
  }

  const raw = data as RpcConfigRow;
  const settings = await getWidgetSettings(orgId);
  const theme = (raw.theme || settings.theme || "light") as WidgetThemeId;
  const colors = resolveThemeColors(theme, prefersDark, settings.customColors);
  const branding = await resolvePublicBranding(orgId, raw);

  return {
    title: raw.title || DEFAULT_WIDGET_SETTINGS.title,
    theme,
    colors,
    icon: raw.iconUrl
      ? { type: "custom", url: raw.iconUrl }
      : {
          type: "preset",
          preset: (raw.iconPreset || settings.iconPreset || "robot") as WidgetIconPreset,
        },
    welcomeMessage: raw.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
    launcherHint: settings.launcherHint?.trim() || null,
    suggestedFaqs: Array.isArray(raw.suggestedFaqs) ? raw.suggestedFaqs : [],
    branding,
  };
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
