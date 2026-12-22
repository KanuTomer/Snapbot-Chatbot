import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

export type AiUsageKind =
  | "chat"
  | "chat_fallback"
  | "query_embedding"
  | "index_embedding"
  | "qualification"
  | "faq";

/** widget: client traffic. tester: staff in the dashboard, not counted as spend. system: background work. */
export type AiUsageSource = "widget" | "tester" | "system";

/** Who an AI call is for, passed down from callers that know the organization. */
export type AiUsageTag = {
  orgId: string;
  kind: AiUsageKind;
  /** Defaults to system for indexing and FAQ generation, otherwise widget. */
  source?: AiUsageSource;
};

/** Chats sent from the dashboard (the Chat tester) don't count as client spend. */
export function usageSourceForChat(history?: { source?: string }): AiUsageSource {
  return history?.source === "dashboard" ? "tester" : "widget";
}

export type AiTokenUsage = {
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  /** True when the provider gave no count and the numbers were estimated. */
  estimated?: boolean;
};

/** Rough token estimate for text when the provider returns no count. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function tokenCount(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
}

/**
 * Reads token counts from a Gemini response's `usageMetadata`. Thinking
 * tokens are billed at the output rate, so they are kept separately.
 */
export function readGeminiUsage(
  model: string,
  response: unknown
): AiTokenUsage {
  const usage =
    (response as { usageMetadata?: Record<string, unknown> } | undefined)
      ?.usageMetadata ?? {};
  const count = (key: string) =>
    typeof usage[key] === "number" ? (usage[key] as number) : undefined;
  return {
    model,
    inputTokens: count("promptTokenCount"),
    outputTokens: count("candidatesTokenCount"),
    thinkingTokens: count("thoughtsTokenCount"),
  };
}

async function insertAiUsage(row: {
  organization_id: string;
  kind: AiUsageKind;
  source: AiUsageSource;
  model: string;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  tokens_estimated: boolean;
}): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("ai_usage_events")
      .insert(row);
    if (error) {
      console.warn("[ai-usage] record failed", error.message);
    }
  } catch (error) {
    console.warn(
      "[ai-usage] record failed",
      error instanceof Error ? error.message : error
    );
  }
}

/**
 * Records one AI call for spend tracking. The database prices it from
 * `ai_model_prices` on insert. This never throws and never delays a reply:
 * the insert runs after the response, or in the background outside a request.
 */
export function recordAiUsage(
  tag: AiUsageTag | undefined,
  usage: AiTokenUsage
): void {
  if (!tag) return;

  const row = {
    organization_id: tag.orgId,
    kind: tag.kind,
    source:
      tag.source ??
      (tag.kind === "index_embedding" || tag.kind === "faq" ? "system" : "widget"),
    model: usage.model,
    input_tokens: tokenCount(usage.inputTokens),
    output_tokens: tokenCount(usage.outputTokens),
    thinking_tokens: tokenCount(usage.thinkingTokens),
    tokens_estimated: usage.estimated === true,
  };

  try {
    after(() => insertAiUsage(row));
  } catch {
    // after() is only available inside a request; workers and scripts
    // record in the background instead.
    void insertAiUsage(row);
  }
}
