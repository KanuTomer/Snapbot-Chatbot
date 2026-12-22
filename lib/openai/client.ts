import type { GoogleGenAI } from "@google/genai";

const OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_TIMEOUT_MS = 60_000;

/** OpenAI keys start with "sk-"; Gemini keys and service accounts never do. */
export function isOpenAICredential(credential: string): boolean {
  return /^sk-\S+$/.test(credential.trim());
}

/** The provider a stored AI credential belongs to. */
export function aiProviderForKey(credential: string | undefined): "openai" | "gemini" {
  return credential && isOpenAICredential(credential) ? "openai" : "gemini";
}

type ErrorBody = { error?: { message?: string; param?: string | null; code?: string | null } };

export class OpenAIRequestError extends Error {
  readonly status: number;
  readonly param: string | null;

  constructor(status: number, body: ErrorBody | null) {
    super(`OpenAI request failed (${status}): ${body?.error?.message ?? "no details"}`);
    this.name = "OpenAIRequestError";
    this.status = status;
    this.param = body?.error?.param ?? null;
  }
}

function requestSignal(timeoutMs: number, outer?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return outer ? AbortSignal.any([outer, timeout]) : timeout;
}

export async function openAIRequest(
  apiKey: string,
  path: string,
  options: { body?: unknown; signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<Response> {
  const response = await fetch(`${OPENAI_BASE_URL}${path}`, {
    method: options.body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: requestSignal(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, options.signal),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorBody | null;
    throw new OpenAIRequestError(response.status, body);
  }
  return response;
}

/**
 * Reasoning is kept as low as each model allows, so replies start quickly.
 * Models accept different values and some accept none at all, so the first
 * request to a model finds the lowest one it takes and later ones reuse it.
 */
const REASONING_EFFORTS = ["none", "minimal", "low", null] as const;
type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/** Hidden reasoning counts towards the output limit, so leave room for it. */
const REASONING_TOKEN_HEADROOM = 2_000;

const effortByModel = new Map<string, ReasoningEffort>();

/** Forgets what each model accepts (for tests). */
export function clearOpenAIModelMemory(): void {
  effortByModel.clear();
}

function rejectedReasoningEffort(error: unknown): boolean {
  return (
    error instanceof OpenAIRequestError &&
    error.status === 400 &&
    (error.param === "reasoning_effort" || error.message.includes("reasoning_effort"))
  );
}

type GenerateRequest = {
  model: string;
  contents: string;
  config?: {
    responseMimeType?: string;
    maxOutputTokens?: number;
    httpOptions?: { timeout?: number };
    abortSignal?: AbortSignal;
  };
};

async function requestCompletion(
  apiKey: string,
  { model, contents, config = {} }: GenerateRequest,
  stream: boolean
): Promise<Response> {
  const known = effortByModel.get(model);
  const efforts = known === undefined ? REASONING_EFFORTS : [known];

  for (const effort of efforts) {
    const maxTokens = config.maxOutputTokens;
    try {
      const response = await openAIRequest(apiKey, "/chat/completions", {
        body: {
          model,
          messages: [{ role: "user", content: contents }],
          ...(effort ? { reasoning_effort: effort } : {}),
          ...(maxTokens
            ? {
                max_completion_tokens:
                  effort === "none" ? maxTokens : maxTokens + REASONING_TOKEN_HEADROOM,
              }
            : {}),
          ...(config.responseMimeType === "application/json"
            ? { response_format: { type: "json_object" } }
            : {}),
          ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
        },
        signal: config.abortSignal,
        timeoutMs: config.httpOptions?.timeout,
      });
      effortByModel.set(model, effort);
      return response;
    } catch (error) {
      if (effort === null || !rejectedReasoningEffort(error)) throw error;
      // The model stopped accepting the remembered value: look again next time.
      if (known !== undefined) {
        effortByModel.delete(model);
        throw error;
      }
    }
  }
  throw new Error("OpenAI request failed");
}

type Usage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  completion_tokens_details?: { reasoning_tokens?: number } | null;
};

/** Token counts in the shape the spend tracker reads. */
function usageMetadata(usage: Usage | null | undefined) {
  if (!usage) return undefined;
  const reasoning = usage.completion_tokens_details?.reasoning_tokens ?? 0;
  return {
    promptTokenCount: usage.prompt_tokens,
    candidatesTokenCount: Math.max(0, (usage.completion_tokens ?? 0) - reasoning),
    thoughtsTokenCount: reasoning,
  };
}

type CompletionBody = ErrorBody & {
  choices?: {
    message?: { content?: string | null };
    delta?: { content?: string | null };
    finish_reason?: string | null;
  }[];
  usage?: Usage | null;
};

async function* readServerEvents(response: Response): AsyncGenerator<CompletionBody> {
  if (!response.body) throw new Error("OpenAI returned an empty stream");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? "\n" : value;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        if (data) yield JSON.parse(data) as CompletionBody;
      }
      if (done) return;
    }
  } finally {
    // Closes the connection when the caller stops early.
    await reader.cancel().catch(() => {});
  }
}

async function* streamCompletion(response: Response) {
  let finishReason: string | undefined;
  let usage: Usage | null | undefined;
  for await (const event of readServerEvents(response)) {
    if (event.error) throw new Error(`OpenAI stream failed: ${event.error.message ?? "no details"}`);
    const choice = event.choices?.[0];
    finishReason = choice?.finish_reason ?? finishReason;
    usage = event.usage ?? usage;
    const text = choice?.delta?.content;
    if (text) yield { text };
  }
  // Usage and the finish reason belong on the last chunk, as with Gemini.
  yield { text: "", candidates: [{ finishReason }], usageMetadata: usageMetadata(usage) };
}

/**
 * An OpenAI client with the part of the `GoogleGenAI` interface this app uses,
 * so chat, embeddings, FAQs and lead analysis share one code path.
 */
export function createOpenAIClient(apiKey: string): GoogleGenAI {
  const models = {
    async generateContent(request: GenerateRequest) {
      const response = await requestCompletion(apiKey, request, false);
      const body = (await response.json()) as CompletionBody;
      const choice = body.choices?.[0];
      return {
        text: choice?.message?.content ?? "",
        candidates: [{ finishReason: choice?.finish_reason ?? undefined }],
        usageMetadata: usageMetadata(body.usage),
      };
    },

    async generateContentStream(request: GenerateRequest) {
      return streamCompletion(await requestCompletion(apiKey, request, true));
    },

    async embedContent(request: {
      model: string;
      contents: string;
      config?: { outputDimensionality?: number; abortSignal?: AbortSignal };
    }) {
      const response = await openAIRequest(apiKey, "/embeddings", {
        body: {
          model: request.model,
          input: request.contents,
          dimensions: request.config?.outputDimensionality,
        },
        signal: request.config?.abortSignal,
      });
      const body = (await response.json()) as {
        data?: { embedding?: number[] }[];
        usage?: { prompt_tokens?: number };
      };
      return {
        embeddings: [
          {
            values: body.data?.[0]?.embedding,
            statistics: { tokenCount: body.usage?.prompt_tokens },
          },
        ],
      };
    },
  };
  return { models } as unknown as GoogleGenAI;
}
