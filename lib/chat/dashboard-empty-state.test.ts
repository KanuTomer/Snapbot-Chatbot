import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  callAdminRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-rpc", () => ({ callAdminRpc: mocks.callAdminRpc }));
vi.mock("@/lib/crypto/encrypt", () => ({ decrypt: () => "test-key" }));
vi.mock("@/lib/chat/answer-cache", () => ({
  getCachedAnswer: vi.fn(async () => null),
  scheduleCachedAnswer: vi.fn(),
}));
// No chunks: every question becomes a no-answer, so no Gemini call is made.
vi.mock("@/lib/rag/search", () => ({ searchSimilarChunks: vi.fn(async () => []) }));
vi.mock("@/lib/chat/contact-from-knowledge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat/contact-from-knowledge")>()),
  extractOrgContactInfo: vi.fn(async () => ({
    contact: { emails: [], phones: [], tollFree: [] },
    pagesScanned: 0,
    cached: false,
  })),
}));
vi.mock("@/lib/chat/orchestrator-flag", () => ({ isConversationOrchestratorEnabled: () => true }));

import { executeChatAnswer } from "@/lib/chat/answer";
import { prepareDashboardChat } from "@/lib/chat/runtime-context";

/**
 * Regression: prepare_dashboard_chat sends `conversationState: {}`. Before the
 * state was completed in runtime-context, the first message of every dashboard
 * chat crashed reading `contactPreference.email`.
 */
describe("dashboard chat with the RPC's empty conversation state", () => {
  beforeEach(() => {
    mocks.callAdminRpc.mockResolvedValue({
      data: {
        authorized: true,
        allowed: true,
        requestId: "request-1",
        reservationStatus: "created",
        billingUserId: "user-1",
        period: "2026-10",
        chatModel: "gemini-3.5-flash-lite",
        encryptedGeminiKey: "encrypted",
        knowledgeRevision: 1,
        conversationState: {},
        conversationMemory: { turns: [] },
      },
      error: null,
    });
  });

  it.each([
    "Where are your showrooms?",
    "how do i contact you?",
    "Please email me only, don't call or WhatsApp.",
  ])("answers the first message: %s", async (question) => {
    const runtime = await prepareDashboardChat({
      requestId: "request-1",
      orgId: "org-1",
      authenticatedUserId: "user-1",
      dashboardSessionId: "00000000-0000-4000-8000-000000000001",
    });
    const result = await executeChatAnswer("org-1", question, {
      apiKey: runtime.geminiApiKey,
      conversationState: runtime.conversationState,
      conversationMemory: runtime.conversationMemory,
      assistantSettings: runtime.assistantSettings,
      history: { source: "dashboard" },
    });
    expect(result.response.answer).toBeTruthy();
  });
});
