import { NextResponse } from "next/server";

import { executeChatAnswer } from "@/lib/chat/answer";
import { getSuggestedFaqAnswer } from "@/lib/faqs/suggested-answer";
import {
  chatErrorHeaders,
  chatPreparationErrorBody,
  chatServiceErrorBody,
} from "@/lib/chat/chat-error-response";
import { createChatRequestPerf } from "@/lib/chat/request-perf";
import { detectLanguage, getServiceUnavailableMessage } from "@/lib/chat/language";
import { toLegacyPublicChatCitations } from "@/lib/chat/public-citations";
import {
  ChatPreparationError,
  completeChatRequest,
  prepareDashboardChat,
  releaseChatRequest,
  scheduleImmediatePostprocess,
} from "@/lib/chat/runtime-context";
import { classifyProviderFailure } from "@/lib/providers/provider-error";
import { reportProviderError } from "@/lib/providers/report-provider-error";
import { chatRequestSchema } from "@/lib/validations/chat";

export async function handleOrgChat(
  orgId: string,
  body: unknown,
  options: {
    source?: "dashboard" | "api";
    authenticatedUserId: string;
  }
) {
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const requestId = crypto.randomUUID();
  const language = detectLanguage(parsed.data.question, parsed.data.browserLocale);
  const perf = createChatRequestPerf(
    requestId,
    options.source === "api" ? "api_json" : "dashboard_json",
    orgId
  );
  let prepared = false;

  try {
    const runtime = await perf.measure("prepare", () => prepareDashboardChat({
      requestId,
      orgId,
      authenticatedUserId: options.authenticatedUserId,
      dashboardSessionId:
        options.source === "dashboard" ? parsed.data.chatSessionId : undefined,
    }));
    prepared = true;
    // A clicked suggested-FAQ chip gets its stored answer, saved to memory.
    const faqAnswer = parsed.data.fromFaq
      ? (await getSuggestedFaqAnswer(orgId, parsed.data.question)) ?? undefined
      : undefined;
    const execution = await perf.measure("answer", () => executeChatAnswer(orgId, parsed.data.question, {
      importJobId: parsed.data.importJobId,
      limit: parsed.data.limit,
      threshold: parsed.data.threshold,
      model: runtime.chatModel,
      apiKey: runtime.geminiApiKey,
      knowledgeRevision: runtime.knowledgeRevision,
      conversationState: runtime.conversationState,
      conversationMemory: runtime.conversationMemory,
      assistantSettings: runtime.assistantSettings,
      browserLocale: parsed.data.browserLocale,
      faqAnswer,
      history: { source: options.source ?? "dashboard" },
      requestId,
    }));

    await perf.measure("settlement", () => completeChatRequest({
      requestId,
      response: execution.response,
      state: execution.settlementState,
      postprocess: execution.postprocess,
      contactAsk: execution.contactAsk,
    }));
    scheduleImmediatePostprocess();
    perf.log({ success: true, kind: execution.response.kind });

    return NextResponse.json(
      {
        ...execution.response,
        citations: toLegacyPublicChatCitations(execution.response.citations),
      },
      { headers: { "X-Request-Id": requestId } }
    );
  } catch (error) {
    if (prepared) {
      try {
        await releaseChatRequest(requestId, "response_failed");
      } catch (releaseError) {
        console.error(`[org-chat:${requestId}] reservation release failed`, releaseError);
      }
    }

    if (error instanceof ChatPreparationError) {
      perf.log({ success: false, code: error.code });
      return NextResponse.json(
        chatPreparationErrorBody(error.code, requestId, error.retryAfterSeconds),
        {
          status: error.status,
          headers: chatErrorHeaders(requestId, error.retryAfterSeconds),
        }
      );
    }

    const providerError = classifyProviderFailure(error);
    perf.log({ success: false, code: providerError ? "provider_error" : "internal_error" });
    if (providerError) {
      reportProviderError({
        provider: providerError.provider,
        operation: providerError.operation,
        error: providerError,
        requestId,
      });
      return NextResponse.json(
        {
          answer: getServiceUnavailableMessage(language),
          citations: [],
          available: false,
          language,
          kind: "service_unavailable",
        },
        { headers: { "X-Request-Id": requestId } }
      );
    }

    console.error(`[org-chat:${requestId}] request failed`, error);
    return NextResponse.json(chatServiceErrorBody(requestId), {
      status: 500,
      headers: { "X-Request-Id": requestId },
    });
  }
}
