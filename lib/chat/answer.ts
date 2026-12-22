import { generateChatAnswer } from "@/lib/gemini/chat";
import {
  streamChatAnswer,
  type ChatStreamMetrics,
} from "@/lib/gemini/chat-stream";
import {
  DEFAULT_ASSISTANT_SETTINGS,
  type EffectiveAssistantSettings,
} from "@/lib/chat/assistant-settings";
import {
  EMPTY_CONTACT_INFO,
  extractOrgContactInfo,
  hasAnyContact,
  pickPrimaryContact,
  withPrimaryContact,
  type PrimaryContact,
} from "@/lib/chat/contact-from-knowledge";
import {
  detectLanguage,
  getClarificationReply,
  getContactPreferenceAck,
  getGeneralAck,
  getGreeting,
  getLeadFieldAck,
  getNoAnswerMessage,
  getNoAnswerWithContact,
  type ChatLanguage,
} from "@/lib/chat/language";
import {
  getCachedAnswer,
  scheduleCachedAnswer,
} from "@/lib/chat/answer-cache";
import { dedupeCitationsByPageUrl } from "@/lib/chat/citations";
import { isConversationOrchestratorEnabled } from "@/lib/chat/orchestrator-flag";
import { createPerfTimer, logChatPerf } from "@/lib/chat/perf";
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
import {
  detectContactPreference,
  isPhoneContactAllowed,
  isPreferenceOnlyStatement,
} from "@/lib/qualification/contact-preference";
import { usageSourceForChat } from "@/lib/ai-usage/record";
import { searchSimilarChunks } from "@/lib/rag/search";
import {
  EMPTY_CONVERSATION_MEMORY,
  conversationContextForPrompt,
  followUpRetrievalQuery,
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
  apiKey?: string;
  knowledgeRevision?: number;
  conversationState?: ConversationState;
  conversationMemory?: ConversationMemory;
  /** Sitewide and org assistant settings from the prepare RPC; defaults when absent. */
  assistantSettings?: EffectiveAssistantSettings;
  onDelta?: (text: string) => void;
  onFirstToken?: () => void;
  history?: ChatHistoryContext;
  /** Correlates `chat_perf` with the route's `chat_request_perf` and logs. */
  requestId?: string;
  /** Aborts embedding and generation when the client disconnects. */
  signal?: AbortSignal;
  /**
   * A clicked suggested-FAQ chip's stored answer. It's sent as the reply with
   * no retrieval or model call, and the turn goes into chat memory as usual.
   */
  faqAnswer?: string;
};

export type ChatPostprocessPayload = {
  version: 1;
  requestId?: string;
  orgId: string;
  question: string;
  response: ChatResponse;
  chunks: RetrievalResult[];
  history?: ChatHistoryContext;
  cacheWrite?: Parameters<typeof scheduleCachedAnswer>[0];
  /** The org's analytics switch for this turn; absent on jobs queued before it existed. */
  analyticsEnabled?: boolean;
};

export type ChatExecutionResult = {
  response: ChatResponse;
  /** True when this reply asked for contact details; recorded in chat memory. */
  contactAsk: boolean;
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
  llm?: ChatStreamMetrics;
  /** Embedding requests actually sent, including failed ones. */
  embedCalls?: number;
  /** Generation requests actually sent, including failures and fallbacks. */
  llmCalls?: number;
  /** Why a second generation request was made, when one was. */
  llmFallback?: "malformed_prefix";
  /** Retrieval started alongside the cache lookup, then dropped on a hit. */
  embedDiscarded?: boolean;
  /** No-answer contact lookup, including the imported-page scan. */
  contactLookup?: number;
  contactSource?: EffectiveAssistantSettings["contactSource"];
  contactPages?: number;
  contactCached?: boolean;
};

type RagTimings = ChatAnswerTimings & {
  /** Answer-pipeline start; first-token times are measured from here. */
  pipelineStartedAt?: number;
};

function countCall(timings: RagTimings, kind: "embedCalls" | "llmCalls"): void {
  timings[kind] = (timings[kind] ?? 0) + 1;
}

async function buildNoAnswerResponse(
  orgId: string,
  language: ChatLanguage,
  question: string,
  history: ChatHistoryContext | undefined,
  state: Awaited<ReturnType<typeof loadConversationState>> | null,
  memory: ConversationMemory | undefined,
  settings: EffectiveAssistantSettings,
  knowledgeRevision: number | undefined,
  timings: RagTimings
): Promise<{
  response: ChatResponse;
  pending: PendingIntent | null;
  contactAsk: boolean;
}> {
  // "Only my contacts" skips the scan of every imported page.
  const contactStart = performance.now();
  let knowledgeContact = EMPTY_CONTACT_INFO;
  if (settings.contactSource !== "configured_only") {
    const lookup = await extractOrgContactInfo(orgId, { knowledgeRevision });
    knowledgeContact = lookup.contact;
    timings.contactPages = lookup.pagesScanned;
    timings.contactCached = lookup.cached;
  }
  timings.contactLookup = Math.round(performance.now() - contactStart);
  timings.contactSource = settings.contactSource;
  const contact = withPrimaryContact(knowledgeContact, {
    phone: settings.primaryPhone,
    email: settings.primaryEmail,
    whatsapp: settings.primaryWhatsapp,
    extra: settings.extraContacts,
  });
  const preferEmail = !isPhoneContactAllowed(state?.contactPreference);
  // The org's configured contact wins over numbers found in the knowledge.
  const configuredContact: PrimaryContact | null =
    preferEmail && settings.primaryEmail
      ? { kind: "email", value: settings.primaryEmail }
      : !preferEmail && settings.primaryPhone
        ? { kind: "phone", value: settings.primaryPhone }
        : null;
  const primaryContact = configuredContact ?? pickPrimaryContact(contact, { preferEmail });
  const baseAnswer = primaryContact
    ? getNoAnswerWithContact(language, primaryContact, settings.messages)
    : getNoAnswerMessage(language, settings.messages);
  const composed = await composeQualificationAnswer(baseAnswer, {
    question,
    kind: "no_answer",
    orgId,
    visitorId: history?.visitorId,
    language,
    state,
    memory,
    deferPersistence: true,
    settings,
  });

  return {
    response: {
      answer: composed.text,
      citations: [],
      available: false,
      language,
      kind: "no_answer",
      contact: hasAnyContact(contact) ? contact : undefined,
      // A reply that asks for the visitor's details doesn't also list ours.
      showContactBlock: hasAnyContact(contact) && !composed.contactAsk,
    },
    pending: composed.pending,
    contactAsk: composed.contactAsk,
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
  contactAsk: boolean;
  cacheWrite?: Parameters<typeof scheduleCachedAnswer>[0];
}> {
  const ragStartedAt = timings.pipelineStartedAt ?? performance.now();
  const memory = options.conversationMemory ?? EMPTY_CONVERSATION_MEMORY;
  // Follow-ups like "Does it have AC?" are searched and cached together with
  // the earlier message that named the subject; Gemini still sees `question`.
  const searchQuery = followUpRetrievalQuery(question, memory);
  const settings = options.assistantSettings ?? DEFAULT_ASSISTANT_SETTINGS;
  const { importJobId, model, history } = options;
  // An API caller's explicit values win over the sitewide retrieval settings.
  const limit = options.limit ?? settings.retrievalChunkLimit;
  const threshold = options.threshold ?? settings.retrievalSimilarityThreshold;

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
    settingsFingerprint: settings.fingerprint,
  };

  // Retrieval doesn't depend on the cache, so it starts at the same time
  // instead of waiting for a miss. A hit cancels it.
  const retrieval = new AbortController();
  const retrievalSignal = options.signal
    ? AbortSignal.any([options.signal, retrieval.signal])
    : retrieval.signal;
  const retrievalTask = (async () => {
    const geminiKey = options.apiKey ?? (await resolveApiKey("gemini"));
    retrievalSignal.throwIfAborted();

    countCall(timings, "embedCalls");
    const chunks = await searchSimilarChunks(orgId, searchQuery, {
      limit,
      threshold,
      importJobId,
      apiKey: geminiKey,
      signal: retrievalSignal,
      usageSource: usageSourceForChat(history),
      onTiming: (part, ms) => {
        if (part === "embed") timings.embed = ms;
        if (part === "search") timings.search = ms;
      },
    });
    return { geminiKey, chunks };
  })();
  // Handled here so a failure during the cache lookup isn't unhandled; a
  // miss still awaits retrievalTask and sees the error.
  retrievalTask.catch(() => {});

  const cacheStart = performance.now();
  const cached = await getCachedAnswer(orgId, searchQuery, cacheScope);
  timings.cacheLookup = Math.round(performance.now() - cacheStart);
  timings.cacheHit = Boolean(cached);

  if (cached) {
    retrieval.abort();
    if (timings.embedCalls) timings.embedDiscarded = true;
    // Always compose after cache hit — never store blended text in cache
    const composeStart = performance.now();
    const composed = await composeQualificationAnswer(cached.answer, {
      question,
      kind: "answer",
      orgId,
      visitorId: history?.visitorId,
      language,
      state,
      memory,
      isKnowledgeAnswer: true,
      deferPersistence: true,
      settings,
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
      contactAsk: composed.contactAsk,
    };
  }

  const { geminiKey, chunks } = await retrievalTask;

  if (chunks.length === 0) {
    const noAnswer = await buildNoAnswerResponse(
      orgId,
      language,
      question,
      history,
      state,
      memory,
      settings,
      options.knowledgeRevision,
      timings
    );
    markFirstToken();
    options.onDelta?.(noAnswer.response.answer);
    return {
      response: noAnswer.response,
      chunks,
      pending: noAnswer.pending,
      contactAsk: noAnswer.contactAsk,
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
      countCall(timings, "llmCalls");
      for await (const part of streamChatAnswer(
        question,
        chunks,
        model,
        language,
        geminiKey,
        conversationContext,
        settings,
        options.signal,
        { orgId, kind: "chat", source: usageSourceForChat(options.history) }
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
          timings.llm = part.metrics;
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
      countCall(timings, "llmCalls");
      timings.llmFallback = "malformed_prefix";
      generated = await generateChatAnswer(
        question,
        chunks,
        model,
        language,
        geminiKey,
        conversationContext,
        settings,
        options.signal,
        { orgId, kind: "chat_fallback", source: usageSourceForChat(options.history) }
      );
      if (generated.canAnswer && generated.answer) {
        markFirstToken();
        options.onDelta(generated.answer);
      }
    }
  } else {
    countCall(timings, "llmCalls");
    generated = await generateChatAnswer(
      question,
      chunks,
      model,
      language,
      geminiKey,
      conversationContext,
      settings,
      options.signal,
      { orgId, kind: "chat", source: usageSourceForChat(options.history) }
    );
  }
  timings.geminiFull = Math.round(performance.now() - llmStart);

  if (!generated.canAnswer) {
    const noAnswer = await buildNoAnswerResponse(
      orgId,
      language,
      question,
      history,
      state,
      memory,
      settings,
      options.knowledgeRevision,
      timings
    );
    markFirstToken();
    options.onDelta?.(noAnswer.response.answer);
    return {
      response: noAnswer.response,
      chunks,
      pending: noAnswer.pending,
      contactAsk: noAnswer.contactAsk,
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
    memory,
    isKnowledgeAnswer: true,
    deferPersistence: true,
    settings,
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
    question: searchQuery,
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
    contactAsk: composed.contactAsk,
    cacheWrite,
  };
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

function languageOptions(settings: EffectiveAssistantSettings = DEFAULT_ASSISTANT_SETTINGS) {
  return {
    productTerms: settings.productTerms,
    allowedLanguages: settings.allowedLanguages,
    defaultLanguage: settings.defaultLanguage,
  };
}

/** Legacy RAG-first execution (rollback when orchestrator disabled). */
async function executeLegacyAnswer(
  orgId: string,
  question: string,
  options: AnswerOptions = {}
): Promise<ChatExecutionResult> {
  const language = detectLanguage(
    question,
    options.browserLocale,
    languageOptions(options.assistantSettings)
  );
  const timings: RagTimings = {};
  const { response, chunks, cacheWrite, contactAsk } = await runRagAnswer(
    orgId,
    question,
    options,
    language,
    null,
    timings
  );
  return {
    response,
    contactAsk,
    settlementState: null,
    timings,
    postprocess: {
      version: 1,
      orgId,
      question,
      response,
      chunks,
      history: options.history,
      cacheWrite,
      analyticsEnabled: (options.assistantSettings ?? DEFAULT_ASSISTANT_SETTINGS).analyticsEnabled,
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
  let skippedRag = false;
  let classification = "unknown";
  let cacheHit = false;
  const { messages, analyticsEnabled } = options.assistantSettings ?? DEFAULT_ASSISTANT_SETTINGS;

  const language = detectLanguage(
    question,
    options.browserLocale,
    languageOptions(options.assistantSettings)
  );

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

  let response: ChatResponse;
  let chunks: RetrievalResult[] = [];
  let pendingIntent: PendingIntent | null = null;
  let contactAsk = false;
  let cacheWrite: Parameters<typeof scheduleCachedAnswer>[0] | undefined;
  const ragTimings: RagTimings = { pipelineStartedAt: timer.start };

  // One chat_perf line per answer, on success and on failure. Durations are
  // measured from the start of this pipeline (after the route's auth and
  // preparation); call counts are the provider requests actually sent.
  const logPerf = (outcome: "ok" | "error" | "cancelled", contactAskValue = false) =>
    logChatPerf({
      orgId,
      requestId: options.requestId,
      outcome,
      at: new Date().toISOString(),
      t_total: timer.total(),
      t_state_load: tStateLoad,
      t_embed: ragTimings.embed,
      t_search: ragTimings.search,
      t_llm: ragTimings.geminiFull,
      t_llm_first_chunk: ragTimings.llm?.firstChunkMs,
      t_first_token: ragTimings.geminiFirstToken,
      t_compose: ragTimings.compose,
      t_cache_lookup: ragTimings.cacheLookup,
      t_contact: ragTimings.contactLookup,
      skipped_rag: skippedRag,
      cache_hit: cacheHit,
      classification,
      embed_calls: ragTimings.embedCalls ?? 0,
      llm_calls: ragTimings.llmCalls ?? 0,
      llm_fallback: ragTimings.llmFallback,
      embed_discarded: ragTimings.embedDiscarded,
      contact_source: ragTimings.contactSource,
      contact_pages: ragTimings.contactPages,
      contact_cached: ragTimings.contactCached,
      need_rag: classified.needRag,
      llm_chunks: ragTimings.llm?.chunks,
      llm_prompt_tokens: ragTimings.llm?.promptTokens,
      llm_output_tokens: ragTimings.llm?.outputTokens,
      llm_thought_tokens: ragTimings.llm?.thoughtTokens,
      llm_finish_reason: ragTimings.llm?.finishReason,
      llm_no_answer_body_chars: ragTimings.llm?.noAnswerBodyChars,
      contact_ask: contactAskValue,
    });

  // Only replaces a retrieval turn; lead-detail turns keep their own handling.
  const preferenceOnly =
    !memoryReference &&
    classified.needRag &&
    isPreferenceOnlyStatement(question, restoredState.contactPreference, contactPreference);

  if (options.faqAnswer) {
    skippedRag = true;
    classification = "faq";
    response = {
      answer: options.faqAnswer,
      citations: [],
      available: true,
      language,
      kind: "answer",
    };
  } else if (preferenceOnly) {
    // "Email me only, don't call" sets a preference; it is not a question.
    skippedRag = true;
    response = {
      answer: getContactPreferenceAck(language, contactPreference, messages),
      citations: [],
      available: true,
      language,
      kind: "answer",
    };
  } else if (memoryReference) {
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
        answer: getClarificationReply(language, messages),
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    } else if (classified.kind === "lead_answer") {
      const field =
        extraction.fields[0]?.field ??
        stateWithPreference.pendingIntent?.field ??
        "phone";
      const ack = getLeadFieldAck(language, field, messages);
      const composed = await composeQualificationAnswer(ack, {
        question,
        kind: "ack",
        orgId,
        visitorId: history?.visitorId,
        language,
        state: stateWithPreference,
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
    } else if (classified.kind === "greeting") {
      response = {
        answer: getGreeting(language, messages),
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    } else {
      response = {
        answer: getGeneralAck(language, messages),
        citations: [],
        available: true,
        language,
        kind: "answer",
      };
    }
  } else {
    const ragQuestion = classified.residualQuestion ?? question;
    let ragResult: Awaited<ReturnType<typeof runRagAnswer>>;
    try {
      ragResult = await runRagAnswer(
        orgId,
        ragQuestion,
        options,
        language,
        stateWithPreference,
        ragTimings
      );
    } catch (error) {
      cacheHit = Boolean(ragTimings.cacheHit);
      logPerf(options.signal?.aborted ? "cancelled" : "error");
      throw error;
    }
    response = ragResult.response;
    chunks = ragResult.chunks;
    pendingIntent = ragResult.pending;
    contactAsk = ragResult.contactAsk;
    cacheWrite = ragResult.cacheWrite;
    cacheHit = Boolean(ragTimings.cacheHit);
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
    contactPreference: stateWithPreference.contactPreference,
  };

  const finalState = pendingIntent
    ? applyConversationChanges(stateWithPreference, {
        extracted: [],
        pendingIntent,
      })
    : stateWithPreference;

  logPerf("ok", contactAsk);

  // pipelineStartedAt is a clock reading, not a duration; keep it internal.
  const { pipelineStartedAt: _pipelineStartedAt, ...answerTimings } = ragTimings;
  void _pipelineStartedAt;

  return {
    response,
    contactAsk,
    // With analytics off no lead fields are stored. The settlement merge keeps
    // existing values when a field is null, so earlier leads are left as they are.
    settlementState: history?.visitorId
      ? {
          ...finalState,
          ...(analyticsEnabled ? {} : { profile: null }),
          visitorId: history.visitorId,
        }
      : null,
    stateUpdate,
    timings: {
      ...answerTimings,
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
      cacheWrite,
      analyticsEnabled,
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
