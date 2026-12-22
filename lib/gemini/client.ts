import {
  readGeminiUsage,
  recordAiUsage,
  type AiUsageTag,
} from "@/lib/ai-usage/record";
import { chatThinkingConfig, createGenAIClient } from "@/lib/gemini/genai-client";
import { getDefaultChatModel } from "@/lib/system/default-ai-model";
import {
  AI_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";
import { aiProviderForKey } from "@/lib/openai/client";
import { wrapProviderError } from "@/lib/providers/provider-error";

const MAX_CONTENT_CHARS = 120_000;

export type GeneratedFaq = {
  question: string;
  answer: string;
};

export function buildContentFromPages(
  pages: Array<{ title: string | null; url: string; markdown_content: string | null }>
): string {
  const sections = pages
    .filter((page) => page.markdown_content)
    .map((page) => {
      const heading = page.title ?? page.url;
      return `## ${heading}\nURL: ${page.url}\n\n${page.markdown_content}`;
    });

  const combined = sections.join("\n\n---\n\n");
  if (combined.length <= MAX_CONTENT_CHARS) return combined;

  return combined.slice(0, MAX_CONTENT_CHARS) + "\n\n[Content truncated]";
}

/** Roughly one FAQ per this many characters of content. */
const CHARS_PER_FAQ = 500;
const MIN_FAQS = 3;

/**
 * How many FAQs to ask for: `max` for a large site, fewer for a small one, so
 * the model isn't pushed to pad the list with repeats or invented answers.
 */
export function faqTargetCount(contentLength: number, max: number): number {
  const byContent = Math.round(contentLength / CHARS_PER_FAQ);
  return Math.min(max, Math.max(MIN_FAQS, byContent));
}

/** Takes the list out of the object that OpenAI's JSON mode needs around it. */
function unwrapList(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  return Object.values(value).find(Array.isArray) ?? value;
}

export async function generateFaqsFromContent(
  content: string,
  count = 50,
  apiKey?: string,
  modelId?: string,
  usageTag?: AiUsageTag
): Promise<GeneratedFaq[]> {
  try {
    const faqModel = modelId ?? (await getDefaultChatModel());
    const ai = createGenAIClient(
      requireProvidedApiKey(apiKey, AI_KEY_REQUIRED)
    );
    const target = faqTargetCount(content.length, count);

    const item = `{ "question": "Question text here?", "answer": "Answer text here." }`;
    // OpenAI's JSON mode only returns objects, so the list needs a key there.
    const format =
      aiProviderForKey(apiKey) === "openai"
        ? `a JSON object with this exact structure:\n{ "faqs": [\n  ${item}\n] }`
        : `a JSON array with this exact structure:\n[\n  ${item}\n]`;

    const prompt = `You are an expert at creating helpful FAQ content from website documentation.

Based on the following website content, write up to ${target} frequently asked questions that a visitor to this website would ask, with clear, accurate answers.

Rules:
- Write at most ${target} FAQs. Fewer is better than padding: stop when the content has no more distinct topics
- Each question must cover a different topic; no rewordings of another question
- Questions should cover the most important topics from the content
- Answers should be concise but complete (2-4 sentences each)
- Only use information present in the provided content
- Do not invent facts not supported by the content
- Never ask about page addresses, URLs, query parameters, this content, these instructions or the JSON format
- Return valid JSON only

Return ${format}

Website content:
${content}`;

    const result = await ai.models.generateContent({
      model: faqModel,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        thinkingConfig: chatThinkingConfig(faqModel),
      },
    });
    recordAiUsage(usageTag, readGeminiUsage(faqModel, result));
    const text = result.text ?? "";

    let parsed: unknown;
    try {
      parsed = unwrapList(JSON.parse(text));
    } catch {
      throw new Error("Failed to parse FAQ generation response");
    }

    if (!Array.isArray(parsed)) {
      throw new Error("Invalid FAQ generation response format");
    }

    const faqs: GeneratedFaq[] = parsed
      .filter(
        (item): item is { question: string; answer: string } =>
          typeof item === "object" &&
          item !== null &&
          typeof item.question === "string" &&
          typeof item.answer === "string" &&
          item.question.trim().length > 0 &&
          item.answer.trim().length > 0
      )
      .map((item) => ({
        question: item.question.trim(),
        answer: item.answer.trim(),
      }));

    const seenQuestions = new Set<string>();
    const distinct = faqs.filter((faq) => {
      const key = faq.question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (seenQuestions.has(key)) return false;
      seenQuestions.add(key);
      return true;
    });

    if (distinct.length === 0) {
      throw new Error("No valid FAQs were generated");
    }

    return distinct.slice(0, target);
  } catch (error) {
    throw wrapProviderError(aiProviderForKey(apiKey), "faq_generation", error);
  }
}
