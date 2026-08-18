import { generateChatAnswer } from "@/lib/gemini/chat";
import { streamChatAnswer } from "@/lib/gemini/chat-stream";
import {
  extractOrgContactInfo,
  hasAnyContact,
} from "@/lib/chat/contact-from-knowledge";
import {
  detectLanguage,
  getClarificationReply,
  getGeneralAck,
  getLeadFieldAck,
  getNoAnswerMessage,
  type ChatLanguage,
} from "@/lib/chat/language";
import {
  getCachedAnswer,
  scheduleCachedAnswer,
} from "@/lib/chat/answer-cache";
import { dedupeCitationsByPageUrl } from "@/lib/chat/citations";
import { isConversationOrchestratorEnabled } from "@/lib/chat/orchestrator-flag";
import { createPerfTimer, logChatPerf } from "@/lib/chat/perf";
import { scheduleChunkRetrievalLog } from "@/lib/chat/retrieval-log";
import { scheduleChatHistorySave } from "@/lib/chat-history/schedule";
import type { ChatHistoryContext } from "@/lib/chat-history/persist";
import { resolveApiKey } from "@/lib/providers/resolver";
import { classifyTurn } from "@/lib/qualification/classify";
import {
  inferConversationStage,
  applyConversationChanges,
  loadConversationState,
  scheduleConversationStateMerge,
  type PendingIntent,
  type ConversationState,
} from "@/lib/qualification/conversation-state";
import { extractLeadEntities } from "@/lib/qualification/extract";
import { composeQualificationAnswer } from "@/lib/qualification/follow-up";
import { scheduleQualificationAnalysis } from "@/lib/qualification/schedule";
import {
  detectContactPreference,
} from "@/lib/qualification/contact-preference";
import { searchSimilarChunks } from "@/lib/rag/search";
import {
  EMPTY_CONVERSATION_MEMORY,
  conversationContextForPrompt,
  parseConversationMemory,
  resolveConversationReference,
  type ConversationMemory,
} from "@/lib/chat/conversation-memory";
import type { ChatCitation, ChatResponse, RetrievalResult } from "@/types";

export type AnswerOptions = {
  importJobId?: string;
  limit?: number;
  threshold?: number;
  model?: string;
  browserLocale?: string;
  billingUserId?: string;
  apiKey?: string;
  knowledgeRevision?: number;
  conversationState?: ConversationState;
  conversationMemory?: ConversationMemory;
  onDelta?: (text: string) => void;
  onFirstToken?: () => void;
  history?: ChatHistoryContext;
};

export type ChatPostprocessPayload = {
  version: 1;
  requestId?: string;
  orgId: string;
  question: string;
  response: ChatResponse;
  chunks: RetrievalResult[];
  history?: ChatHistoryContext;
  billingUserId?: string;
  cacheWrite?: Parameters<typeof scheduleCachedAnswer>[0];
};

export type ChatExecutionResult = {
  response: ChatResponse;
  settlementState: ConversationState | null;
  postprocess: ChatPostprocessPayload;
  stateUpdate?: Parameters<typeof scheduleConversationStateMerge>[0];
  timings: ChatAnswerTimings;
};

export type ChatAnswerTimings = {
  state?: number;
  embed?: number;
  search?: number;
  geminiFull?: number;
  geminiFirstToken?: number;
  compose?: number;
  cacheLookup?: number;
  cacheHit?: boolean;
  skippedRag?: boolean;
  classification?: string;
};

type RagTimings = ChatAnswerTimings;

function saveHistory(
  orgId: string,
  question: string,
  response: ChatResponse,
  chunks: RetrievalResult[],
  history?: ChatHistoryContext
) {
  scheduleChatHistorySave({
    orgId,
    question,
    response,
    chunks,
    history,
  });
}

function scheduleQualification(
  orgId: string,
  question: string,
  answer: string,
  billingUserId?: string,
  history?: ChatHistoryContext
) {
  scheduleQualificationAnalysis({
    orgId,
    question,
    answer,
    billingUserId,
    history,
  });
}

async function buildNoAnswerResponse(
  orgId: string,
  language: ChatLanguage,
  question: string,
  history?: ChatHistoryContext,
  state?: Awaited<ReturnType<typeof loadConversationState>> | null
): Promise<{ response: ChatResponse; pending: PendingIntent | null }> {
  const contact = await extractOrgContactInfo(orgId);
  const baseAnswer = getNoAnswerMessage(language);
  const composed = await composeQualificationAnswer(baseAnswer, {
    question,
    kind: "no_answer",
    orgId,
    visitorId: history?.visitorId,
    language,
    state,
    deferPersistence: true,
  });

  return {
    response: {
      answer: composed.text,
      citations: [],
      available: false,
      language,
      kind: "no_answer",
      contact: hasAnyContact(contact) ? contact : undefined,
    },
    pending: composed.pending,
  };
}

async function runRagAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions,
  language: ChatLanguage,
  state: Awaited<ReturnType<typeof loadConversationState>> | null,
  timings: RagTimings
): Promise<{
  response: ChatResponse;
  chunks: RetrievalResult[];
  pending: PendingIntent | null;
  cacheWrite?: Parameters<typeof scheduleCachedAnswer>[0];
}> {
  const ragStartedAt = performance.now();
  const { limit = 5, threshold = 0.5, importJobId, model, billingUserId, history } =
    options;

  const markFirstToken = () => {
    timings.geminiFirstToken ??= Math.round(performance.now() - ragStartedAt);
    options.onFirstToken?.();
  };

  const cacheScope = {
    importJobId: importJobId ?? null,
    limit,
    threshold,
    language,
    knowledgeRevision: options.knowledgeRevision,
  };

  const cacheStart = performance.now();
  const cached = await getCachedAnswer(orgId, question, cacheScope);
  timings.cacheLookup = Math.round(performance.now() - cacheStart);
  timings.cacheHit = Boolean(cached);

  if (cached) {
    // Always compose after cache hit — never store blended text in cache
    const composeStart = performance.now();
    const composed = await composeQualificationAnswer(cached.answer, {
      question,
      kind: "answer",
      orgId,
      visitorId: history?.visitorId,
      language,
      state,
      isKnowledgeAnswer: true,
      deferPersistence: true,
    });
    timings.compose = Math.round(performance.now() - composeStart);
    markFirstToken();
    options.onDelta?.(composed.text);
    return {
      response: {
        answer: composed.text,
        citations: cached.citations,
        available: true,
        language,
        kind: "answer",
      },
      chunks: [],
      pending: composed.pending,
    };
  }

  const geminiKey = options.apiKey ?? (billingUserId
    ? await resolveApiKey(billingUserId, "gemini")
    : undefined);

  const chunks = await searchSimilarChunks(orgId, question, {
    limit,
    threshold,
    importJobId,
    apiKey: geminiKey,
    onTiming: (part, ms) => {
      if (part === "embed") timings.embed = ms;
      if (part === "search") timings.search = ms;
    },
  });

  if (chunks.length === 0) {
    const noAnswer = await buildNoAnswerResponse(
      orgId,
      language,
      question,
      history,
      state
    );
    markFirstToken();
    options.onDelta?.(noAnswer.response.answer);
    return {
      response: noAnswer.response,
      chunks,
      pending: noAnswer.pending,
    };
  }

  const llmStart = performance.now();
  const conversationContext = conversationContextForPrompt(
    options.conversationMemory ?? EMPTY_CONVERSATION_MEMORY,
    state ?? {
      visitorId: null,
      profile: null,
      pendingIntent: null,
      conversationLanguage: null,
      conversationStage: null,
      qualificationIgnoredCount: 0,
      contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
    }
  );
  let generated: Awaited<ReturnType<typeof generateChatAnswer>>;
  if (options.onDelta) {
    let fullText = "";
    let canAnswer = false;
    let citationIndices: number[] = [];
    let emittedFirstToken = false;
    try {
      for await (const part of streamChatAnswer(
        question,
        chunks,
        model,
        language,
        geminiKey,
        conversationContext
      )) {
        if (part.type === "delta") {
          if (!emittedFirstToken) {
            emittedFirstToken = true;
            markFirstToken();
          }
          fullText += part.text;
          options.onDelta(part.text);
        } else {
          fullText = part.fullText;
          canAnswer = part.canAnswer;
          citationIndices = part.citationIndices;
        }
      }
      if (canAnswer && !fullText) {
        throw new Error("Streaming response control header had no answer body");
      }
      generated = { answer: fullText, canAnswer, citationIndices };
    } catch (error) {
      const malformedPrefix =
        !emittedFirstToken &&
        error instanceof Error &&
        /control header/i.test(error.message);
      if (!malformedPrefix) throw error;

      // A malformed prefix has emitted no visible text. Retry once through
      // the strict JSON generator before failing the reserved request.
      generated = await generateChatAnswer(
        question,
        chunks,
        model,
        language,
        geminiKey,
        conversationContext
      );
      if (generated.canAnswer && generated.answer) {
        markFirstToken();
        options.onDelta(generated.answer);
      }
    }
  } else {
    generated = await generateChatAnswer(
      question,
      chunks,
      model,
      language,
      geminiKey,
      conversationContext
    );
  }
  timings.geminiFull = Math.round(performance.now() - llmStart);

  if (!generated.canAnswer) {
    const noAnswer = await buildNoAnswerResponse(
      orgId,
      language,
      question,
      history,
      state
    );
    markFirstToken();
    options.onDelta?.(noAnswer.response.answer);
    return {
      response: noAnswer.response,
      chunks,
      pending: noAnswer.pending,
    };
  }

  const citations: ChatCitation[] = generated.citationIndices.map((index) => {
    const chunk = chunks[index - 1];
    return {
      index,
      pageTitle: chunk.pageTitle,
      pageUrl: chunk.pageUrl,
      chunkId: chunk.id,
      similarity: chunk.similarity,
    };
  });

  const uniqueCitations = dedupeCitationsByPageUrl(citations);

  const composeStart = performance.now();
  const composed = await composeQualificationAnswer(generated.answer, {
    question,
    kind: "answer",
    orgId,
    visitorId: history?.visitorId,
    language,
    state,
    isKnowledgeAnswer: true,
    deferPersistence: true,
  });
  timings.compose = Math.round(performance.now() - composeStart);

  if (options.onDelta && !composed.text.startsWith(generated.answer)) {
    throw new Error("Streaming composition invariant failed");
  }
  if (options.onDelta) {
    const suffix = composed.text.slice(generated.answer.length);
    if (suffix) options.onDelta(suffix);
  }

  const cacheWrite = {
    orgId,
    question,
    answer: generated.answer,
    citations: uniqueCitations,
    scope: cacheScope,
  };

  return {
    response: {
      answer: composed.text,
      citations: uniqueCitations,
      available: true,
      language,
      kind: "answer",
    },
    chunks,
    pending: composed.pending,
    cacheWrite,
  };
}

function scheduleExecutionPostprocess(result: ChatExecutionResult): void {
  if (result.stateUpdate) {
    scheduleConversationStateMerge(result.stateUpdate);
  }
  saveHistory(
    result.postprocess.orgId,
    result.postprocess.question,
    result.response,
    result.postprocess.chunks,
    result.postprocess.history
  );
  scheduleQualification(
    result.postprocess.orgId,
    result.postprocess.question,
    result.response.answer,
    result.postprocess.billingUserId,
    result.postprocess.history
  );
  if (result.postprocess.cacheWrite) {
    scheduleCachedAnswer(result.postprocess.cacheWrite);
  }
  scheduleChunkRetrievalLog({
    orgId: result.postprocess.orgId,
    chunks: result.postprocess.chunks,
    citations: result.response.citations,
  });
}

/**
 * Dashboard conversations do not have a visitor profile. Reconstruct their
 * current-session lead facts from the already-sanitized, bounded memory so a
 * correction on the next turn is available before any RAG or Gemini work.
 */
function restoreCurrentChatStateFromMemory(
  state: ConversationState,
  memory: ConversationMemory,
  language: ChatLanguage
): ConversationState {
  return parseConversationMemory(memory).turns.reduce((current, turn) => {
    if (turn.role !== "user") return current;
    const extraction = extractLeadEntities(turn.text);
    const preference = detectContactPreference(
      turn.text,
      current.contactPreference
    );
    return applyConversationChanges(current, {
      extracted: extraction.fields,
      language,
      stage: inferConversationStage(turn.text, current.conversationStage),
      contactPreference: preference,
    });
  }, state);
}

/** Legacy RAG-first execution (rollback when orchestrator disabled). */
async function executeLegacyAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatExecutionResult> {
  const language = detectLanguage(question, options.browserLocale);
  const timings: RagTimings = {};
  const { response, chunks, cacheWrite } = await runRagAnswer(
    orgId,
    question,
    options,
    language,
    null,
    timings
  );
  return {
    response,
    settlementState: null,
    timings,
    postprocess: {
      version: 1,
      orgId,
      question,
      response,
      chunks,
      history: options.history,
      billingUserId: options.billingUserId,
      cacheWrite,
    },
  };
}

/**
 * Conversation orchestrator: classify → extract → maybe RAG → follow-up.
 */
async function executeOrchestratedAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatExecutionResult> {
  const timer = createPerfTimer();
  const history = options.history;
  let llmCalls = 0;
  let skippedRag = false;
  let classification = "unknown";
  let cacheHit = false;

  const language = detectLanguage(question, options.browserLocale);

  timer.mark("state_start");
  const state = options.conversationState ?? await loadConversationState({
      orgId,
      visitorId: history?.visitorId,
      sessionId: history?.sessionId,
    });
  const tStateLoad = timer.since("state_start");

  const restoredState = restoreCurrentChatStateFromMemory(
    state,
    options.conversationMemory ?? EMPTY_CONVERSATION_MEMORY,
    language
  );
  const extraction = extractLeadEntities(question);
  const stage = inferConversationStage(question, restoredState.conversationStage);
  const classified = classifyTurn({
    text: question,
    extraction,
    pending: restoredState.pendingIntent,
  });
  classification = classified.kind;

  const contactPreference = detectContactPreference(
    question,
    restoredState.contactPreference
  );
  const stateWithPreference = applyConversationChanges(restoredState, {
    extracted: extraction.fields,
    language,
    stage,
    clearPending: classified.answeredPending,
    bumpIgnored: classified.ignoredPending && !classified.answeredPending,
    contactPreference,
  });
  const memoryReference = resolveConversationReference({
    question,
    state: stateWithPreference,
    memory: options.conversationMemory ?? EMPTY_CONVERSATION_MEMORY,
  });

  // Merge once in memory for this turn; persist the combined change after the
  // response so profile bookkeeping never delays the first token. A recall
  // turn is read-only: its wording must never be misinterpreted as a new lead
  // field (for example, "what is my company?").
  const refreshedState = stateWithPreference;

  let response: ChatResponse;
  let chunks: RetrievalResult[] = [];
  let pendingIntent: PendingIntent | null = null;
  let cacheWrite: Parameters<typeof scheduleCachedAnswer>[0] | undefined;
  const ragTimings: RagTimings = {};

  if (memoryReference) {
    skippedRag = true;
    response = {
      answer: memoryReference.answer,
      citations: memoryReference.citations.map((citation) => ({
        ...citation,
        chunkId: `memory-${citation.index}`,
        similarity: 1,
      })),
      available: true,
      language,
      kind: "answer",
    };
  } else if (!classified.needRag) {
    skippedRag = true;
    if (classified.kind === "clarification") {
      response = {
        answer: getClarificationReply(language),
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    } else if (classified.kind === "lead_answer") {
      const field =
        extraction.fields[0]?.field ??
        refreshedState.pendingIntent?.field ??
        "phone";
      const ack = getLeadFieldAck(language, field);
      const composed = await composeQualificationAnswer(ack, {
        question,
        kind: "ack",
        orgId,
        visitorId: history?.visitorId,
        language,
        state: refreshedState,
        suppressFollowUp: true,
        deferPersistence: true,
      });
      response = {
        answer: composed.text,
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    } else {
      response = {
        answer: getGeneralAck(language),
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    }
  } else {
    const ragQuestion = classified.residualQuestion ?? question;
    const ragResult = await runRagAnswer(
      orgId,
      ragQuestion,
      options,
      language,
      refreshedState,
      ragTimings
    );
    response = ragResult.response;
    chunks = ragResult.chunks;
    pendingIntent = ragResult.pending;
    cacheWrite = ragResult.cacheWrite;
    cacheHit = Boolean(ragTimings.cacheHit);
    if (!ragTimings.cacheHit && response.kind === "answer") {
      llmCalls = 1;
    }
  }

  if (skippedRag) {
    ragTimings.geminiFirstToken = timer.total();
    options.onFirstToken?.();
    options.onDelta?.(response.answer);
  }

  const stateUpdate: Parameters<typeof scheduleConversationStateMerge>[0] = {
    orgId,
    visitorId: history?.visitorId,
    extracted: memoryReference ? [] : extraction.fields,
    language,
    stage,
    clearPending: classified.answeredPending,
    bumpIgnored: classified.ignoredPending && !classified.answeredPending,
    pendingIntent: pendingIntent ?? undefined,
    contactPreference: refreshedState.contactPreference,
  };

  const finalState = pendingIntent
    ? applyConversationChanges(refreshedState, {
        extracted: [],
        pendingIntent,
      })
    : refreshedState;

  logChatPerf({
    orgId,
    at: new Date().toISOString(),
    t_total: timer.total(),
    t_state_load: tStateLoad,
    t_embed: ragTimings.embed,
    t_search: ragTimings.search,
    t_llm: ragTimings.geminiFull,
    t_first_token: ragTimings.geminiFirstToken,
    t_compose: ragTimings.compose,
    t_cache_lookup: ragTimings.cacheLookup,
    skipped_rag: skippedRag,
    cache_hit: cacheHit,
    classification,
    llm_calls: llmCalls,
    need_rag: classified.needRag,
  });

  return {
    response,
    settlementState: history?.visitorId
      ? { ...finalState, visitorId: history.visitorId }
      : null,
    stateUpdate,
    timings: {
      ...ragTimings,
      state: tStateLoad,
      skippedRag,
      classification,
    },
    postprocess: {
      version: 1,
      orgId,
      question,
      response,
      chunks,
      history,
      billingUserId: options.billingUserId,
      cacheWrite,
    },
  };
}

/** Run the answer pipeline without non-durable after() side effects. */
export async function executeChatAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatExecutionResult> {
  if (!isConversationOrchestratorEnabled()) {
    return executeLegacyAnswer(orgId, question, options);
  }
  return executeOrchestratedAnswer(orgId, question, options);
}

export async function answerQuestionLegacy(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatResponse> {
  const result = await executeLegacyAnswer(orgId, question, options);
  scheduleExecutionPostprocess(result);
  return result.response;
}

export async function orchestrateAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatResponse> {
  const result = await executeOrchestratedAnswer(orgId, question, options);
  scheduleExecutionPostprocess(result);
  return result.response;
}

/**
 * Public entry used by chat routes.
 */
export async function answerQuestion(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatResponse> {
  if (!isConversationOrchestratorEnabled()) {
    return answerQuestionLegacy(orgId, question, options);
  }
  return orchestrateAnswer(orgId, question, options);
}
