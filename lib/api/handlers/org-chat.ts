import { NextResponse } from "next/server";

import { executeChatAnswer } from "@/lib/chat/answer";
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
  let prepared = false;

  try {
    const runtime = await prepareDashboardChat({
      requestId,
      orgId,
      authenticatedUserId: options.authenticatedUserId,
      dashboardSessionId:
        options.source === "dashboard" ? parsed.data.chatSessionId : undefined,
    });
    prepared = true;
    const execution = await executeChatAnswer(orgId, parsed.data.question, {
      importJobId: parsed.data.importJobId,
      limit: parsed.data.limit,
      threshold: parsed.data.threshold,
      model: runtime.chatModel,
      apiKey: runtime.geminiApiKey,
      billingUserId: runtime.billingUserId,
      knowledgeRevision: runtime.knowledgeRevision,
      conversationState: runtime.conversationState,
      conversationMemory: runtime.conversationMemory,
      browserLocale: parsed.data.browserLocale,
      history: { source: options.source ?? "dashboard" },
    });

    await completeChatRequest({
      requestId,
      response: execution.response,
      state: execution.settlementState,
      postprocess: execution.postprocess,
    });
    scheduleImmediatePostprocess();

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
      return NextResponse.json(
        { error: "Chat is unavailable for this account." },
        { status: error.status, headers: { "X-Request-Id": requestId } }
      );
    }

    const providerError = classifyProviderFailure(error);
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
    return NextResponse.json(
      { error: "Chat is temporarily unavailable.", requestId },
      { status: 500, headers: { "X-Request-Id": requestId } }
    );
  }
}
