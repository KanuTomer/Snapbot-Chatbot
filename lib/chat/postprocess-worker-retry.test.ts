import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const processStage = vi.hoisted(() => vi.fn());
const callAdminRpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/chat/postprocess", () => ({
  CHAT_POSTPROCESS_STAGES: ["history", "cache", "retrieval", "qualification"],
  isChatPostprocessPayload: () => true,
  postprocessAnalyticsEnabled: async () => true,
  processChatPostprocessStage: processStage,
}));

vi.mock("@/lib/supabase/admin-rpc", () => ({ callAdminRpc }));

import {
  getQualificationQueuePerMinute,
  isProviderRateLimited,
  processQueuedChatPostprocess,
  providerRetryAfterSeconds,
} from "@/lib/chat/postprocess-worker";

describe("durable chat post-processing retries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    processStage.mockReset();
    callAdminRpc.mockReset();
    callAdminRpc.mockImplementation(async (name: string) => {
      if (name === "claim_chat_postprocess") {
        return {
          data: {
            msgId: 42,
            requestId: "10000000-0000-4000-8000-000000000001",
            payload: { version: 1 },
            postprocessState: {},
            readCount: 0,
          },
          error: null,
        };
      }
      return { data: {}, error: null };
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reserves at least 80% of the configured Gemini RPM for interactive chat", () => {
    vi.stubEnv("GEMINI_GENERATION_RPM", "15");
    vi.stubEnv("QUALIFICATION_QUEUE_PER_MIN", "10");
    expect(getQualificationQueuePerMinute()).toBe(3);

    vi.stubEnv("GEMINI_GENERATION_RPM", "60");
    vi.stubEnv("QUALIFICATION_QUEUE_PER_MIN", "20");
    expect(getQualificationQueuePerMinute()).toBe(12);

    vi.stubEnv("QUALIFICATION_QUEUE_PER_MIN", "2");
    expect(getQualificationQueuePerMinute()).toBe(2);
  });

  it("defers locally rate-limited qualification without spending a failure attempt or draining more work", async () => {
    callAdminRpc.mockImplementation(async (name: string) => {
      if (name === "claim_chat_postprocess") {
        return {
          data: {
            msgId: 42,
            requestId: "10000000-0000-4000-8000-000000000001",
            payload: { version: 1 },
            postprocessState: {},
            readCount: 0,
          },
          error: null,
        };
      }
      if (name === "increment_rate_limit_bucket") {
        return { data: { allowed: false, retry_after_seconds: 5 }, error: null };
      }
      if (name === "defer_chat_postprocess") {
        return { data: { deferred: true, deadLettered: false }, error: null };
      }
      return { data: {}, error: null };
    });

    await expect(processQueuedChatPostprocess(10)).resolves.toEqual({
      claimed: 1,
      completed: 0,
      deadLettered: 0,
    });

    expect(callAdminRpc).toHaveBeenCalledWith("defer_chat_postprocess", {
      p_msg_id: 42,
      p_reason: "qualification_rate_limited",
      p_retry_delay_seconds: 60,
    });
    expect(
      callAdminRpc.mock.calls.filter(([name]) => name === "claim_chat_postprocess")
    ).toHaveLength(1);
    expect(callAdminRpc).not.toHaveBeenCalledWith(
      "fail_chat_postprocess",
      expect.anything(),
    );
  });

  it("defers Gemini quota failures using the provider retry hint", async () => {
    const quotaError = new Error("429 RESOURCE_EXHAUSTED Retry in 75 seconds");
    processStage
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(quotaError);
    callAdminRpc.mockImplementation(async (name: string) => {
      if (name === "claim_chat_postprocess") {
        return {
          data: {
            msgId: 42,
            requestId: "10000000-0000-4000-8000-000000000001",
            payload: { version: 1 },
            postprocessState: {},
            readCount: 0,
          },
          error: null,
        };
      }
      if (name === "increment_rate_limit_bucket") {
        return { data: { allowed: true }, error: null };
      }
      if (name === "defer_chat_postprocess") {
        return { data: { deferred: true, deadLettered: false }, error: null };
      }
      return { data: {}, error: null };
    });

    await expect(processQueuedChatPostprocess(10)).resolves.toEqual({
      claimed: 1,
      completed: 0,
      deadLettered: 0,
    });

    expect(isProviderRateLimited(quotaError)).toBe(true);
    expect(providerRetryAfterSeconds(quotaError)).toBe(75);
    expect(providerRetryAfterSeconds(new Error("retry in 0.5 seconds"))).toBe(60);
    expect(providerRetryAfterSeconds(new Error("Retry in 4200 seconds"))).toBe(3600);
    expect(callAdminRpc).toHaveBeenCalledWith("mark_chat_postprocess_stage", {
      p_request_id: "10000000-0000-4000-8000-000000000001",
      p_stage: "qualification",
      p_success: false,
      p_error_class: "provider_rate_limited",
    });
    expect(callAdminRpc).toHaveBeenCalledWith("defer_chat_postprocess", {
      p_msg_id: 42,
      p_reason: "provider_rate_limited",
      p_retry_delay_seconds: 75,
    });
    expect(callAdminRpc).not.toHaveBeenCalledWith(
      "fail_chat_postprocess",
      expect.anything(),
    );
  });

  it("marks a failed stage as failed, schedules retry, and never acknowledges it", async () => {
    processStage.mockRejectedValueOnce(new Error("history database write failed"));

    await expect(processQueuedChatPostprocess(1)).resolves.toEqual({
      claimed: 1,
      completed: 0,
      deadLettered: 0,
    });

    expect(callAdminRpc).toHaveBeenCalledWith("mark_chat_postprocess_stage", {
      p_request_id: "10000000-0000-4000-8000-000000000001",
      p_stage: "history",
      p_success: false,
      p_error_class: "error",
    });
    expect(callAdminRpc).toHaveBeenCalledWith("fail_chat_postprocess", {
      p_msg_id: 42,
      p_error_class: "error",
      p_retry_delay_seconds: 60,
    });
    expect(callAdminRpc).not.toHaveBeenCalledWith(
      "mark_chat_postprocess_stage",
      expect.objectContaining({ p_success: true }),
    );
    expect(callAdminRpc).not.toHaveBeenCalledWith(
      "ack_chat_postprocess",
      expect.anything(),
    );
  });

  it("reports a message moved to the bounded dead-letter archive", async () => {
    processStage.mockRejectedValueOnce(new Error("persistent history failure"));
    callAdminRpc.mockImplementation(async (name: string) => {
      if (name === "claim_chat_postprocess") {
        return {
          data: {
            msgId: 42,
            requestId: "10000000-0000-4000-8000-000000000001",
            payload: { version: 1 },
            postprocessState: {},
            readCount: 11,
          },
          error: null,
        };
      }
      if (name === "fail_chat_postprocess") {
        return {
          data: { failed: true, deadLettered: true, attempts: 12 },
          error: null,
        };
      }
      return { data: {}, error: null };
    });

    await expect(processQueuedChatPostprocess(1)).resolves.toEqual({
      claimed: 1,
      completed: 0,
      deadLettered: 1,
    });
  });
});
