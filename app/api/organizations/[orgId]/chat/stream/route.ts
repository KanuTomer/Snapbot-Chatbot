import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, getOrgAccess } from "@/lib/api/auth";
import { executeChatAnswer } from "@/lib/chat/answer";
import { getSuggestedFaqAnswer } from "@/lib/faqs/suggested-answer";
import {
  chatErrorHeaders,
  chatPreparationErrorBody,
  chatServiceErrorBody,
} from "@/lib/chat/chat-error-response";
import { toPublicChatCitations } from "@/lib/chat/public-citations";
import { createChatRequestPerf } from "@/lib/chat/request-perf";
import {
  ChatPreparationError,
  completeChatRequest,
  prepareDashboardChat,
  releaseChatRequest,
  scheduleImmediatePostprocess,
} from "@/lib/chat/runtime-context";
import { classifyProviderFailure } from "@/lib/providers/provider-error";
import { reportProviderErrorAwait } from "@/lib/providers/report-provider-error";
import { chatRequestSchema } from "@/lib/validations/chat";

type RouteContext = { params: Promise<{ orgId: string }> };

const encoder = new TextEncoder();

function sseChunk(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request, context: RouteContext) {
  const requestId = crypto.randomUUID();
  const { orgId } = await context.params;
  // Starts at route entry so auth and membership are part of the trace.
  const perf = createChatRequestPerf(requestId, "dashboard_stream", orgId);
  const access = await perf.measure("auth", async () => {
    const user = await getAuthenticatedUser();
    if (!user) return { status: 401 as const };
    const membership = await getOrgAccess(orgId);
    return membership ? { status: 200 as const, user } : { status: 403 as const };
  });
  if (access.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (access.status === 403) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { user } = access;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  let runtime;
  try {
    runtime = await perf.measure("prepare", () =>
      prepareDashboardChat({
        requestId,
        orgId,
        authenticatedUserId: user.id,
        dashboardSessionId: parsed.data.chatSessionId,
      })
    );
  } catch (error) {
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
    console.error(`[dashboard-chat:${requestId}] preparation failed`, error);
    perf.log({ success: false, code: "preparation_failed" });
    return NextResponse.json(chatServiceErrorBody(requestId), {
      status: 503,
      headers: { "X-Request-Id": requestId },
    });
  }

  // A clicked suggested-FAQ chip gets its stored answer, saved to memory.
  const faqAnswer = parsed.data.fromFaq
    ? (await getSuggestedFaqAnswer(orgId, parsed.data.question)) ?? undefined
    : undefined;

  // Aborts embedding and generation when the client disconnects.
  const streamCancel = new AbortController();
  const signal = AbortSignal.any([request.signal, streamCancel.signal]);

  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      streamCancel.abort();
    },
    async start(controller) {
      let visibleText = "";
      try {
        const execution = await perf.measure("answer", () => executeChatAnswer(orgId, parsed.data.question, {
          importJobId: parsed.data.importJobId,
          limit: parsed.data.limit,
          threshold: parsed.data.threshold,
          browserLocale: parsed.data.browserLocale,
          faqAnswer,
          model: runtime.chatModel,
          apiKey: runtime.geminiApiKey,
          knowledgeRevision: runtime.knowledgeRevision,
          conversationState: runtime.conversationState,
          conversationMemory: runtime.conversationMemory,
          assistantSettings: runtime.assistantSettings,
          history: { source: "dashboard" },
          requestId,
          signal,
          onFirstToken: () => perf.firstToken(),
          onDelta: (text) => {
            visibleText += text;
            controller.enqueue(sseChunk("delta", { text }));
          },
        }));
        if (visibleText !== execution.response.answer) {
          throw new Error("streamed_text_mismatch");
        }

        const settlementStart = performance.now();
        await completeChatRequest({
          requestId,
          response: execution.response,
          state: execution.settlementState,
          postprocess: execution.postprocess,
          contactAsk: execution.contactAsk,
        });
        const settlement = Math.round(performance.now() - settlementStart);
        scheduleImmediatePostprocess();

        controller.enqueue(
          sseChunk("done", {
            citations: toPublicChatCitations(execution.response.citations),
            kind: execution.response.kind,
            language: execution.response.language,
            available: execution.response.available,
            contact: execution.response.contact,
            showContactBlock: execution.response.showContactBlock,
          })
        );
        perf.log({ success: true, kind: execution.response.kind, settlement });
      } catch (error) {
        try {
          await releaseChatRequest(requestId, "response_failed");
        } catch (releaseError) {
          console.error(`[dashboard-chat:${requestId}] release failed`, releaseError);
        }
        if (signal.aborted) {
          // The client went away; nothing to report or send.
          perf.log({ success: false, code: "client_cancelled" });
          return;
        }
        const providerError = classifyProviderFailure(error);
        perf.log({ success: false, code: providerError ? "provider_error" : "stream_error" });
        if (providerError) {
          after(() =>
            reportProviderErrorAwait({
              provider: providerError.provider,
              operation: providerError.operation,
              error: providerError,
              requestId,
            })
          );
        }
        console.error(`[dashboard-chat:${requestId}] stream failed`, error);
        try {
          controller.enqueue(
            sseChunk("error", {
              message: "The chat service is temporarily unavailable. Please try again.",
              requestId,
            })
          );
        } catch {
          // Client disconnected; reservation was released.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already cancelled.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "X-Request-Id": requestId,
      "X-Chat-Stream": "sse",
    },
  });
}
