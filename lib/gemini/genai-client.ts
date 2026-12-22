import { createHash } from "node:crypto";

import {
  GoogleGenAI,
  ThinkingLevel,
  type ThinkingConfig,
} from "@google/genai";

import { createOpenAIClient, isOpenAICredential } from "@/lib/openai/client";

export const DEFAULT_VERTEX_LOCATION = "global";

export type VertexCredential = {
  project_id: string;
  client_email: string;
  private_key: string;
};

/**
 * The stored "Gemini key" is either a Gemini API key (BYOK or a legacy
 * platform key) or a Vertex AI service-account JSON. Returns the parsed
 * service account, or null for anything else. Never logs the value.
 */
export function parseVertexCredential(
  credential: string
): VertexCredential | null {
  const trimmed = credential.trim();
  if (!trimmed.startsWith("{")) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  if (
    record.type !== "service_account" ||
    typeof record.project_id !== "string" ||
    typeof record.client_email !== "string" ||
    typeof record.private_key !== "string" ||
    !record.project_id ||
    !record.client_email ||
    !record.private_key
  ) {
    return null;
  }

  return {
    project_id: record.project_id,
    client_email: record.client_email,
    private_key: record.private_key,
  };
}

export function isVertexCredential(credential: string): boolean {
  return parseVertexCredential(credential) !== null;
}

export function vertexLocation(): string {
  return process.env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_VERTEX_LOCATION;
}

/**
 * Embeddings use a regional endpoint near the app (Vercel bom1, Supabase
 * ap-south-1). On 24 Oct 2026 the global endpoint took ~12 s for the first
 * embedding from a fresh process, which tripped the embedding deadline;
 * asia-south1 answered in 0.3–0.6 s from the first call, with identical
 * vectors. gemini-3.1-flash-lite itself is only served on global/us/eu, so
 * chat keeps vertexLocation().
 */
export const DEFAULT_VERTEX_EMBEDDING_LOCATION = "asia-south1";

export function vertexEmbeddingLocation(): string {
  return (
    process.env.GOOGLE_CLOUD_EMBEDDING_LOCATION?.trim() ||
    DEFAULT_VERTEX_EMBEDDING_LOCATION
  );
}

const clientCache = new Map<string, GoogleGenAI>();
const MAX_CACHED_CLIENTS = 50;

function cacheKey(credential: string, location: string): string {
  return createHash("sha256").update(`${location}\n${credential}`).digest("hex");
}

/**
 * Builds a Vertex AI client for a service-account JSON, an OpenAI-backed one
 * for an OpenAI key, and a Gemini Developer API client for any other key. Clients are cached so Vertex access tokens
 * are reused across requests.
 */
export function createGenAIClient(
  credential: string,
  options: { location?: string } = {}
): GoogleGenAI {
  const trimmed = credential.trim();
  if (isOpenAICredential(trimmed)) return createOpenAIClient(trimmed);

  const vertex = parseVertexCredential(trimmed);
  const location = vertex ? options.location ?? vertexLocation() : "";
  const key = cacheKey(trimmed, location);

  const cached = clientCache.get(key);
  if (cached) return cached;

  const client = vertex
    ? new GoogleGenAI({
        vertexai: true,
        project: vertex.project_id,
        location,
        googleAuthOptions: {
          credentials: {
            client_email: vertex.client_email,
            private_key: vertex.private_key,
          },
          scopes: ["https://www.googleapis.com/auth/cloud-platform"],
        },
      })
    : new GoogleGenAI({ apiKey: trimmed });

  if (clientCache.size >= MAX_CACHED_CLIENTS) {
    const oldest = clientCache.keys().next().value;
    if (oldest) clientCache.delete(oldest);
  }
  clientCache.set(key, client);
  return client;
}

/**
 * Gemini 3.x models run at the lowest thinking level to keep replies fast.
 * Older models reject thinkingLevel, so they keep their defaults.
 */
export function chatThinkingConfig(model: string): ThinkingConfig | undefined {
  return /^gemini-3/.test(model)
    ? { thinkingLevel: ThinkingLevel.MINIMAL }
    : undefined;
}

/** Clears cached clients (for tests). */
export function clearGenAIClientCache(): void {
  clientCache.clear();
}
