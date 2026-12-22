import {
  readGeminiUsage,
  recordAiUsage,
  type AiUsageTag,
} from "@/lib/ai-usage/record";
import { chatThinkingConfig, createGenAIClient } from "@/lib/gemini/genai-client";
import {
  getQualificationMaxContextTurns,
  getQualificationModel,
} from "@/lib/qualification/feature-flag";
import {
  qualificationAnalysisSchema,
  type QualificationAnalysis,
} from "@/lib/qualification/schema";
import { aiProviderForKey } from "@/lib/openai/client";
import { getDefaultChatModel } from "@/lib/system/default-ai-model";
import { wrapProviderError } from "@/lib/providers/provider-error";
import {
  AI_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";

export type QualificationTurnContext = {
  question: string;
  answer: string;
  recentTurns?: Array<{
    question: string;
    answer: string;
    intent?: string | null;
    sentiment?: string | null;
    buyingStage?: string | null;
  }>;
};

function buildPrompt(context: QualificationTurnContext): string {
  const recentTurns = (context.recentTurns ?? [])
    .slice(-getQualificationMaxContextTurns())
    .map(
      (turn, index) =>
        `Turn ${index + 1}
Question: ${turn.question}
Answer: ${turn.answer}
Intent: ${turn.intent ?? "unknown"}
Sentiment: ${turn.sentiment ?? "unknown"}
Buying stage: ${turn.buyingStage ?? "unknown"}`
    )
    .join("\n\n");

  return `You analyze chatbot conversations for SaaS lead qualification.

Return JSON only.
Do not rewrite the answer.
Use only evidence from the current turn and recent turns.
Keep fields null or empty arrays when information is missing.
recommendedNextQuestion must contain at most one natural follow-up question.

Return this JSON shape:
{
  "intent": "string or null",
  "sentiment": "string or null",
  "interestLevel": "string or null",
  "buyingStage": "string or null",
  "customerProblems": ["string"],
  "summary": "string or null",
  "keywords": ["string"],
  "purchaseSignals": ["string"],
  "enterpriseSignals": ["string"],
  "budgetSignals": ["string"],
  "demoInterest": false,
  "pricingInterest": false,
  "contactSharingDetection": {
    "hasEmail": false,
    "email": null,
    "hasPhone": false,
    "phone": null
  },
  "missingLeadInformation": ["company", "timeline"],
  "recommendedNextQuestion": "string or null",
  "recommendedQualificationStrategy": "string or null",
  "profile": {
    "name": null,
    "email": null,
    "phone": null,
    "company": null,
    "country": null,
    "teamSize": null,
    "budget": null,
    "timeline": null,
    "industry": null,
    "useCase": null,
    "currentSolution": null,
    "decisionMaker": null,
    "demoPreference": null
  }
}

Recent turns:
${recentTurns || "None"}

Current question:
${context.question}

Current answer:
${context.answer}`;
}

export async function generateQualificationAnalysis(
  context: QualificationTurnContext,
  apiKey?: string,
  usageTag?: AiUsageTag
): Promise<{ analysis: QualificationAnalysis; model: string }> {
  // QUALIFICATION_MODEL is a Gemini model; with OpenAI, use the default chat model.
  const model =
    aiProviderForKey(apiKey) === "openai"
      ? await getDefaultChatModel()
      : getQualificationModel();

  try {
    const ai = createGenAIClient(
      requireProvidedApiKey(apiKey, AI_KEY_REQUIRED)
    );

    const result = await ai.models.generateContent({
      model,
      contents: buildPrompt(context),
      config: {
        responseMimeType: "application/json",
        thinkingConfig: chatThinkingConfig(model),
      },
    });
    recordAiUsage(usageTag, readGeminiUsage(model, result));
    const text = result.text ?? "";
    const parsed = qualificationAnalysisSchema.parse(JSON.parse(text));

    return { analysis: parsed, model };
  } catch (error) {
    throw wrapProviderError(aiProviderForKey(apiKey), "qualification", error);
  }
}
