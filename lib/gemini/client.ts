import { GoogleGenerativeAI } from "@google/generative-ai";

import { getDefaultChatModel } from "@/lib/system/default-ai-model";
import {
  GEMINI_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";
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

export async function generateFaqsFromContent(
  content: string,
  count = 50,
  apiKey?: string,
  modelId?: string
): Promise<GeneratedFaq[]> {
  try {
    const faqModel = modelId ?? (await getDefaultChatModel());
    const genAI = new GoogleGenerativeAI(
      requireProvidedApiKey(apiKey, GEMINI_KEY_REQUIRED)
    );
    const model = genAI.getGenerativeModel({
      model: faqModel,
      generationConfig: {
        responseMimeType: "application/json",
      },
    });

    const prompt = `You are an expert at creating helpful FAQ content from website documentation.

Based on the following website content, generate exactly ${count} frequently asked questions with clear, accurate answers.

Rules:
- Generate exactly ${count} FAQs
- Questions should cover the most important topics from the content
- Answers should be concise but complete (2-4 sentences each)
- Only use information present in the provided content
- Do not invent facts not supported by the content
- Return valid JSON only

Return a JSON array with this exact structure:
[
  { "question": "Question text here?", "answer": "Answer text here." }
]

Website content:
${content}`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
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

    if (faqs.length === 0) {
      throw new Error("No valid FAQs were generated");
    }

    return faqs.slice(0, count);
  } catch (error) {
    throw wrapProviderError("gemini", "faq_generation", error);
  }
}
