export type ChatRequestPerf = {
  requestId: string;
  surface: "widget_json" | "widget_stream" | "dashboard_stream";
  orgId: string;
  startedAt: number;
  firstTokenAt?: number;
  spans: Record<string, number>;
};

export function createChatRequestPerf(
  requestId: string,
  surface: ChatRequestPerf["surface"],
  orgId: string
) {
  const state: ChatRequestPerf = {
    requestId,
    surface,
    orgId,
    startedAt: performance.now(),
    spans: {},
  };

  return {
    measure<T>(name: string, operation: () => Promise<T>): Promise<T> {
      const start = performance.now();
      return operation().finally(() => {
        state.spans[name] = Math.round(performance.now() - start);
      });
    },
    firstToken() {
      state.firstTokenAt ??= performance.now();
    },
    snapshot(extra: Record<string, unknown> = {}) {
      const total = Math.round(performance.now() - state.startedAt);
      return {
        type: "chat_request_perf",
        requestId,
        surface,
        orgId,
        totalMs: total,
        firstTokenMs: state.firstTokenAt
          ? Math.round(state.firstTokenAt - state.startedAt)
          : undefined,
        spans: state.spans,
        ...extra,
      };
    },
    log(extra: Record<string, unknown> = {}) {
      console.info(JSON.stringify(this.snapshot(extra)));
    },
  };
}
