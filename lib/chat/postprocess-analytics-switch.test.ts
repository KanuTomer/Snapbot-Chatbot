import { beforeEach, describe, expect, it, vi } from "vitest";

const persistChatTurn = vi.hoisted(() => vi.fn());
const setCachedAnswer = vi.hoisted(() => vi.fn());
const persistChunkRetrievalLog = vi.hoisted(() => vi.fn());
const runQualificationAnalysis = vi.hoisted(() => vi.fn());
const isOrgAnalyticsEnabled = vi.hoisted(() => vi.fn());

vi.mock("@/lib/chat-history/persist", () => ({ persistChatTurn }));
vi.mock("@/lib/chat/answer-cache", () => ({ setCachedAnswer }));
vi.mock("@/lib/chat/retrieval-log", () => ({ persistChunkRetrievalLog }));
vi.mock("@/lib/qualification/schedule", () => ({ runQualificationAnalysis }));
vi.mock("@/lib/analytics/org-switch", () => ({ isOrgAnalyticsEnabled }));

import type { ChatPostprocessPayload } from "@/lib/chat/answer";
import {
  CHAT_POSTPROCESS_STAGES,
  processChatPostprocessStage,
} from "@/lib/chat/postprocess";

function payload(analyticsEnabled?: boolean): ChatPostprocessPayload {
  return {
    version: 1,
    orgId: "org-1",
    question: "Is the showroom open on Sunday?",
    response: { answer: "Yes.", citations: [] } as unknown as ChatPostprocessPayload["response"],
    chunks: [],
    cacheWrite: { key: "k" } as unknown as ChatPostprocessPayload["cacheWrite"],
    ...(analyticsEnabled === undefined ? {} : { analyticsEnabled }),
  };
}

async function runAll(value: ChatPostprocessPayload) {
  for (const stage of CHAT_POSTPROCESS_STAGES) {
    await processChatPostprocessStage(stage, value);
  }
}

describe("chat post-processing and the analytics switch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isOrgAnalyticsEnabled.mockResolvedValue(true);
  });

  it("runs only the answer cache when analytics is off", async () => {
    await runAll(payload(false));

    expect(setCachedAnswer).toHaveBeenCalledTimes(1);
    expect(persistChatTurn).not.toHaveBeenCalled();
    expect(persistChunkRetrievalLog).not.toHaveBeenCalled();
    expect(runQualificationAnalysis).not.toHaveBeenCalled();
    expect(isOrgAnalyticsEnabled).not.toHaveBeenCalled();
  });

  it("runs every stage when analytics is on", async () => {
    await runAll(payload(true));

    expect(setCachedAnswer).toHaveBeenCalledTimes(1);
    expect(persistChatTurn).toHaveBeenCalledTimes(1);
    expect(persistChunkRetrievalLog).toHaveBeenCalledTimes(1);
    expect(runQualificationAnalysis).toHaveBeenCalledTimes(1);
  });

  it("reads the org's switch for jobs queued before the field existed", async () => {
    isOrgAnalyticsEnabled.mockResolvedValue(false);

    await runAll(payload());

    expect(isOrgAnalyticsEnabled).toHaveBeenCalledWith("org-1");
    expect(setCachedAnswer).toHaveBeenCalledTimes(1);
    expect(runQualificationAnalysis).not.toHaveBeenCalled();
  });
});
