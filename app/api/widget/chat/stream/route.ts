import { randomUUID } from "node:crypto";

import {
  widgetCorsHeadersForRequest,
  widgetCorsPreflightResponse,
  widgetCorsResponse,
} from "@/lib/api/cors";
import { shouldExposeBenchmarkTimings } from "@/lib/api/benchmark-access";
import { resolveWidgetCorsOrigins } from "@/lib/api/widget-cors-policy";
import {
  verifyWidgetChatContext,
  WidgetChatSecurityError,
} from "@/lib/api/widget-chat-security";
import { executeChatAnswer } from "@/lib/chat/answer";
import { toPublicChatCitations } from "@/lib/chat/public-citations";
import { createChatRequestPerf } from "@/lib/chat/request-perf";
import {
  ChatPreparationError,
  completeChatRequest,
  prepareWidgetChat,
  releaseChatRequest,
  scheduleImmediatePostprocess,
} from "@/lib/chat/runtime-context";
import { classifyProviderFailure } from "@/lib/providers/provider-error";
import { reportProviderError } from "@/lib/providers/report-provider-error";
import { widgetChatSchema } from "@/lib/validations/widget";
import type { ChatTimingDetails } from "@/types";

const encoder = new TextEncoder();

function sseChunk(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function publicPreparationMessage(status: number): string {
  if (status === 401) return "Invalid widget credentials or session.";
  if (status === 403) return "This widget is not available on this website.";
  if (status === 409) return "Another message is still being processed.";
  if (status === 429) return "Too many requests. Please try again shortly.";
  return "Chat is temporarily unavailable.";
}

export async function OPTIONS(request: Request) {
  return widgetCorsPreflightResponse(request, await resolveWidgetCorsOrigins(request));
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const orgId = request.headers.get("X-Org-Id");
  const widgetKey = request.headers.get("X-Widget-Key");
  const respond = (
    body: unknown,
    status: number,
    headers?: Record<string, string>,
    approvedOrigins?: Iterable<string>,
  ) => widgetCorsResponse(body, status, headers, request, approvedOrigins);

  if (!orgId || !widgetKey) {
    return respond({ error: "Widget credentials are required." }, 400, {
      "X-Request-Id": requestId,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respond({ error: "Invalid request body." }, 400, {
      "X-Request-Id": requestId,
    });
  }
  const parsed = widgetChatSchema.safeParse(body);
  if (!parsed.success) {
    return respond({ error: parsed.error.issues[0].message }, 400, {
      "X-Request-Id": requestId,
    });
  }

  const perf = createChatRequestPerf(requestId, "widget_stream", orgId);
  let security;
  try {
    security = verifyWidgetChatContext({
      request,
      organizationId: orgId,
      visitorId: parsed.data.visitorId,
      sessionId: parsed.data.sessionId,
    });
  } catch (error) {
    if (error instanceof WidgetChatSecurityError) {
      return respond({ error: publicPreparationMessage(error.status) }, error.status, {
        "X-Request-Id": requestId,
      });
    }
    console.error(`[widget-chat:${requestId}] security validation failed`, error);
    return respond({ error: "Chat is temporarily unavailable." }, 503, {
      "X-Request-Id": requestId,
    });
  }

  let runtime;
  try {
    runtime = await perf.measure("prepare", () =>
      prepareWidgetChat({
        requestId,
        orgId,
        widgetKey,
        origin: security.origin,
        widgetKeyVersion: security.widgetKeyVersion,
        visitorId: security.visitorId,
        sessionId: security.sessionId,
        ipHash: security.ipHash,
        sessionHash: security.sessionHash,
      })
    );
  } catch (error) {
    if (error instanceof ChatPreparationError) {
      const headers: Record<string, string> = { "X-Request-Id": requestId };
      if (error.retryAfterSeconds) headers["Retry-After"] = String(error.retryAfterSeconds);
      return respond({ error: publicPreparationMessage(error.status) }, error.status, headers);
    }
    console.error(`[widget-chat:${requestId}] preparation failed`, error);
    return respond({ error: "Chat is temporarily unavailable.", requestId }, 503, {
      "X-Request-Id": requestId,
    });
  }

  const exposeTimings = shouldExposeBenchmarkTimings(request);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let visibleText = "";
      try {
        const execution = await perf.measure("answer", () =>
          executeChatAnswer(orgId, parsed.data.question, {
            model: runtime.chatModel,
            apiKey: runtime.geminiApiKey,
            knowledgeRevision: runtime.knowledgeRevision,
            conversationState: runtime.conversationState,
            conversationMemory: runtime.conversationMemory,
            browserLocale: parsed.data.browserLocale,
            billingUserId: runtime.billingUserId,
            history: {
              sessionId: security.sessionId,
              visitorId: security.visitorId,
              source: "widget",
            },
            onFirstToken: () => perf.firstToken(),
            onDelta: (text) => {
              visibleText += text;
              controller.enqueue(sseChunk("delta", { text }));
            },
          })
        );

        if (visibleText !== execution.response.answer) {
          throw new Error("streamed_text_mismatch");
        }

        const settlementStart = performance.now();
        await completeChatRequest({
          requestId,
          response: execution.response,
          state: execution.settlementState,
          postprocess: execution.postprocess,
        });
        const settlement = Math.round(performance.now() - settlementStart);
        scheduleImmediatePostprocess();

        const timing: ChatTimingDetails = {
          prepare: runtime.timings.total,
          state: execution.timings.state,
          cache: execution.timings.cacheLookup,
          cacheStatus: execution.timings.skippedRag
            ? "skip"
            : execution.timings.cacheHit
              ? "hit"
              : "miss",
          embedding: execution.timings.embed,
          search: execution.timings.search,
          geminiFirstToken: execution.timings.geminiFirstToken,
          geminiFull: execution.timings.geminiFull,
          composition: execution.timings.compose,
          settlement,
        };

        controller.enqueue(
          sseChunk("done", {
            citations: toPublicChatCitations(execution.response.citations),
            kind: execution.response.kind,
            language: execution.response.language,
            available: execution.response.available,
            contact: execution.response.contact,
            ...(exposeTimings ? { timing } : {}),
          })
        );
        perf.log({ success: true, kind: execution.response.kind, ...timing });
      } catch (error) {
        try {
          await releaseChatRequest(requestId, "response_failed");
        } catch (releaseError) {
          console.error(`[widget-chat:${requestId}] reservation release failed`, releaseError);
        }
        const providerError = classifyProviderFailure(error);
        if (providerError) {
          reportProviderError({
            provider: providerError.provider,
            operation: providerError.operation,
            error: providerError,
            requestId,
          });
        }
        console.error(`[widget-chat:${requestId}] stream failed`, error);
        perf.log({ success: false, code: providerError ? "provider_error" : "stream_error" });
        try {
          controller.enqueue(
            sseChunk("error", {
              message: "The chat service is temporarily unavailable. Please try again.",
              requestId,
            })
          );
        } catch {
          // The client disconnected; the reservation was still released above.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already cancelled by the client.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...widgetCorsHeadersForRequest(request, [security.origin]),
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "X-Request-Id": requestId,
      "X-Chat-Stream": "sse",
      ...(exposeTimings
        ? {
            "Server-Timing": [
              `prepare;dur=${runtime.timings.total ?? 0}`,
              `authorization;dur=${runtime.timings.authorization ?? 0}`,
              `rate-limit;dur=${runtime.timings.rateLimit ?? 0}`,
              `billing;dur=${runtime.timings.billing ?? 0}`,
              `provider-key;dur=${runtime.timings.modelKey ?? 0}`,
              `state;dur=${runtime.timings.state ?? 0}`,
            ].join(", "),
          }
        : {}),
    },
  });
}
