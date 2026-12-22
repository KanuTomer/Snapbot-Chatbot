import { afterEach, describe, expect, it, vi } from "vitest";

const constructed = vi.hoisted(() => [] as unknown[]);

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    constructor(options: unknown) {
      constructed.push(options);
    }
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

import {
  chatThinkingConfig,
  clearGenAIClientCache,
  createGenAIClient,
  isVertexCredential,
  parseVertexCredential,
  vertexEmbeddingLocation,
} from "@/lib/gemini/genai-client";

const SERVICE_ACCOUNT = JSON.stringify(
  {
    type: "service_account",
    project_id: "demo-project",
    client_email: "bot@demo-project.iam.gserviceaccount.com",
    private_key: "-----BEGIN PRIVATE KEY-----\\nfake\\n-----END PRIVATE KEY-----\\n",
  },
  null,
  2
);

afterEach(() => {
  constructed.length = 0;
  clearGenAIClientCache();
  delete process.env.GOOGLE_CLOUD_LOCATION;
  delete process.env.GOOGLE_CLOUD_EMBEDDING_LOCATION;
});

describe("parseVertexCredential", () => {
  it("accepts a pretty-printed service-account JSON", () => {
    expect(parseVertexCredential(`\n${SERVICE_ACCOUNT}\n`)).toMatchObject({
      project_id: "demo-project",
      client_email: "bot@demo-project.iam.gserviceaccount.com",
    });
  });

  it("rejects API keys, malformed JSON and other credential types", () => {
    expect(parseVertexCredential("AIzaSy-test-key")).toBeNull();
    expect(parseVertexCredential("{not json")).toBeNull();
    expect(
      parseVertexCredential(JSON.stringify({ type: "authorized_user", project_id: "x" }))
    ).toBeNull();
    expect(isVertexCredential("AIzaSy-test-key")).toBe(false);
  });
});

describe("createGenAIClient", () => {
  it("builds a Vertex client on the global endpoint for a service account", () => {
    createGenAIClient(SERVICE_ACCOUNT);
    expect(constructed[0]).toMatchObject({
      vertexai: true,
      project: "demo-project",
      location: "global",
      googleAuthOptions: {
        credentials: { client_email: "bot@demo-project.iam.gserviceaccount.com" },
      },
    });
  });

  it("uses the Mumbai region for embeddings unless overridden", () => {
    expect(vertexEmbeddingLocation()).toBe("asia-south1");
    createGenAIClient(SERVICE_ACCOUNT, { location: vertexEmbeddingLocation() });
    expect(constructed[0]).toMatchObject({ location: "asia-south1" });

    process.env.GOOGLE_CLOUD_EMBEDDING_LOCATION = "us-central1";
    expect(vertexEmbeddingLocation()).toBe("us-central1");
  });

  it("caches clients per location", () => {
    const chat = createGenAIClient(SERVICE_ACCOUNT);
    const embed = createGenAIClient(SERVICE_ACCOUNT, { location: "asia-south1" });
    expect(chat).not.toBe(embed);
    expect(constructed).toEqual([
      expect.objectContaining({ location: "global" }),
      expect.objectContaining({ location: "asia-south1" }),
    ]);
  });

  it("honours GOOGLE_CLOUD_LOCATION", () => {
    process.env.GOOGLE_CLOUD_LOCATION = "us-central1";
    createGenAIClient(SERVICE_ACCOUNT);
    expect(constructed[0]).toMatchObject({ location: "us-central1" });
  });

  it("keeps BYOK API keys on the Gemini Developer API and reuses clients", () => {
    const first = createGenAIClient("test-api-key");
    const second = createGenAIClient("test-api-key");
    expect(first).toBe(second);
    expect(constructed).toEqual([{ apiKey: "test-api-key" }]);
  });
});

describe("chatThinkingConfig", () => {
  it("uses the minimal thinking level only for Gemini 3 models", () => {
    expect(chatThinkingConfig("gemini-3.1-flash-lite")).toEqual({
      thinkingLevel: "MINIMAL",
    });
    expect(chatThinkingConfig("gemini-2.5-flash")).toBeUndefined();
  });
});
