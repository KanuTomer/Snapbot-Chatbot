export type ChatPerfTimings = {
  t_total?: number;
  t_state_load?: number;
  t_extract?: number;
  t_embed?: number;
  t_search?: number;
  t_llm?: number;
  /** Gemini request start to its first streamed chunk (provider wait). */
  t_llm_first_chunk?: number;
  /** Answer-pipeline start to the first visible text, on every path. */
  t_first_token?: number;
  t_compose?: number;
  t_cache_lookup?: number;
  /** No-answer contact lookup (0 when it came from the per-revision cache). */
  t_contact?: number;
  t_prepare?: number;
  t_authorization?: number;
  t_rate_limit?: number;
  t_billing?: number;
  t_provider_key?: number;
  t_settlement?: number;
  t_deferred_enqueue?: number;
};

export type ChatPerfFlags = {
  skipped_rag?: boolean;
  cache_hit?: boolean;
  classification?: string;
  /** Embedding requests sent, including failed ones. */
  embed_calls?: number;
  /** Generation requests sent, including failures and the JSON fallback. */
  llm_calls?: number;
  llm_fallback?: string;
  /** Retrieval started with the cache lookup and dropped on a hit. */
  embed_discarded?: boolean;
  /** Imported pages read by the contact lookup (0 on a cached result). */
  /** "configured_only" skips the imported-page scan. */
  contact_source?: string;
  contact_pages?: number;
  contact_cached?: boolean;
  need_rag?: boolean;
  llm_chunks?: number;
  llm_prompt_tokens?: number;
  llm_output_tokens?: number;
  llm_thought_tokens?: number;
  llm_finish_reason?: string;
  llm_no_answer_body_chars?: number;
  contact_ask?: boolean;
};

export type ChatPerfLog = ChatPerfTimings &
  ChatPerfFlags & {
    orgId: string;
    /** Same ID as the route's `chat_request_perf` line and response header. */
    requestId?: string;
    outcome?: "ok" | "error" | "cancelled";
    at: string;
  };

export function createPerfTimer() {
  const start = performance.now();
  const marks = new Map<string, number>();

  return {
    mark(name: string) {
      marks.set(name, performance.now());
    },
    duration(name: string, from = start): number {
      const end = marks.get(name) ?? performance.now();
      return Math.round(end - from);
    },
    since(name: string): number {
      const from = marks.get(name) ?? start;
      return Math.round(performance.now() - from);
    },
    total(): number {
      return Math.round(performance.now() - start);
    },
    start,
  };
}

export function logChatPerf(payload: ChatPerfLog): void {
  console.info(
    JSON.stringify({
      type: "chat_perf",
      ...payload,
    })
  );
}
