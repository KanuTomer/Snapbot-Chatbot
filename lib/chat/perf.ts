export type ChatPerfTimings = {
  t_total?: number;
  t_state_load?: number;
  t_extract?: number;
  t_embed?: number;
  t_search?: number;
  t_llm?: number;
  t_first_token?: number;
  t_compose?: number;
  t_cache_lookup?: number;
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
  llm_calls?: number;
  need_rag?: boolean;
};

export type ChatPerfLog = ChatPerfTimings &
  ChatPerfFlags & {
    orgId: string;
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
