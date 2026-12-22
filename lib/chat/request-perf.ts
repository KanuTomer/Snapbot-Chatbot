export type ChatRequestSurface =
  | "widget_json"
  | "widget_stream"
  | "dashboard_stream"
  | "dashboard_json"
  | "api_json";

/**
 * What each surface's route timer covers. Every timer starts at route entry
 * on the server; nothing before the request reached the route is included.
 */
const EXCLUDED_STAGES: Record<ChatRequestSurface, string[]> = {
  widget_json: ["client_readiness", "network"],
  widget_stream: ["client_readiness", "network"],
  dashboard_stream: ["client", "middleware", "network"],
  dashboard_json: ["client", "middleware", "network", "auth"],
  api_json: ["client", "middleware", "network", "auth"],
};

export type ChatRequestPerf = {
  requestId: string;
  surface: ChatRequestSurface;
  orgId: string;
  startedAt: number;
  firstDeltaAt?: number;
  spans: Record<string, number>;
};

export function createChatRequestPerf(
  requestId: string,
  surface: ChatRequestSurface,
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
    /** Records the first visible text sent to the client. */
    firstToken() {
      state.firstDeltaAt ??= performance.now();
    },
    snapshot(extra: Record<string, unknown> = {}) {
      const total = Math.round(performance.now() - state.startedAt);
      return {
        type: "chat_request_perf",
        requestId,
        surface,
        orgId,
        timingOrigin: "route_entry",
        excludes: EXCLUDED_STAGES[surface],
        totalMs: total,
        // Route entry to the first answer text the route sent.
        firstDeltaMs: state.firstDeltaAt
          ? Math.round(state.firstDeltaAt - state.startedAt)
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
