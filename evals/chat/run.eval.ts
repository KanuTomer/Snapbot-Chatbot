import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { getEffectiveAssistantSettings } from "@/lib/assistant/settings-store";
import { executeChatAnswer } from "@/lib/chat/answer";
import {
  EMPTY_CONVERSATION_MEMORY,
  buildConversationMemoryUpdate,
  parseConversationMemory,
  type ConversationMemory,
} from "@/lib/chat/conversation-memory";
import { toPublicChatCitations } from "@/lib/chat/public-citations";
import { DEFAULT_CONTACT_PREFERENCE } from "@/lib/qualification/contact-preference";
import type { ConversationState } from "@/lib/qualification/conversation-state";

import { answerBody, checkReply, countWords, validateBatches } from "./checks";
import { EXAMPLE_BATCHES, EXAMPLE_ORG_ID } from "./scenarios/example";
import type { CheckResult, EvalBatch, EvalReply } from "./types";

const PAUSE_MS = 5_000;
const RESULTS_DIR = path.resolve(__dirname, "results");

const freshState = (): ConversationState => ({
  visitorId: null,
  profile: null,
  pendingIntent: null,
  conversationLanguage: null,
  conversationStage: null,
  qualificationIgnoredCount: 0,
  contactPreference: { ...DEFAULT_CONTACT_PREFERENCE },
});

type TurnRecord = {
  user: string;
  reply: EvalReply;
  checks: CheckResult[];
  note?: string;
  timings: {
    totalMs: number;
    firstVisibleMs?: number;
    llmMs?: number;
    llmFirstChunkMs?: number;
    llmChunks?: number;
    outputTokens?: number;
    thoughtTokens?: number;
    finishReason?: string;
    noAnswerBodyChars?: number;
  };
};

async function runBatch(batch: EvalBatch, orgId: string, apiKey: string): Promise<TurnRecord[]> {
  let memory: ConversationMemory = EMPTY_CONVERSATION_MEMORY;
  // Production reads the same settings inside the prepare RPC.
  const assistantSettings = await getEffectiveAssistantSettings(orgId);
  // A unique negative revision never matches a cached answer, so every reply is fresh.
  const knowledgeRevision = -Date.now();
  const records: TurnRecord[] = [];

  for (const [index, turn] of batch.turns.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

    const startedAt = performance.now();
    let firstVisibleMs: number | undefined;
    const result = await executeChatAnswer(orgId, turn.user, {
      apiKey,
      knowledgeRevision,
      conversationState: freshState(),
      conversationMemory: memory,
      assistantSettings,
      onDelta: () => {
        firstVisibleMs ??= Math.round(performance.now() - startedAt);
      },
    });
    const totalMs = Math.round(performance.now() - startedAt);

    const citations = toPublicChatCitations(result.response.citations);
    const reply: EvalReply = {
      text: result.response.answer,
      language: result.response.language,
      kind: result.response.kind,
      contactAsk: result.contactAsk,
      citations: result.response.citations.length,
      publicCitations: citations.length,
      contact: result.response.contact,
    };
    records.push({
      user: turn.user,
      reply,
      checks: checkReply(reply, turn.expect),
      note: turn.note,
      timings: {
        totalMs,
        firstVisibleMs,
        llmMs: result.timings.geminiFull,
        llmFirstChunkMs: result.timings.llm?.firstChunkMs,
        llmChunks: result.timings.llm?.chunks,
        outputTokens: result.timings.llm?.outputTokens,
        thoughtTokens: result.timings.llm?.thoughtTokens,
        finishReason: result.timings.llm?.finishReason,
        noAnswerBodyChars: result.timings.llm?.noAnswerBodyChars,
      },
    });

    // Mirror settlement: append this exchange to the bounded chat memory.
    const update = buildConversationMemoryUpdate({
      question: turn.user,
      answer: result.response.answer,
      citations,
      contactAsk: result.contactAsk,
    });
    memory = parseConversationMemory({ turns: [...memory.turns, ...update.turns] });
  }

  return records;
}

function renderMarkdown(batch: EvalBatch, records: TurnRecord[], stamp: string): string {
  const lines = [`# Batch ${batch.id}: ${batch.title}`, "", `Run ${stamp}`, ""];
  records.forEach((record, index) => {
    const failed = record.checks.filter((check) => !check.passed);
    lines.push(
      `## Turn ${index + 1}`,
      "",
      `**Visitor:** ${record.user}`,
      "",
      `**Bot** (${record.reply.language}, ${record.reply.kind}, ${countWords(answerBody(record.reply))} words, ` +
        `${record.reply.citations} citation(s), ${record.reply.publicCitations ?? 0} visible to visitors, ` +
        `contact ask: ${record.reply.contactAsk ? "yes" : "no"}):`,
      "",
      ...record.reply.text.split("\n").map((line) => `> ${line}`),
      "",
      ...(record.reply.contact
        ? [
            `Contact block shown by the widget: phones ${record.reply.contact.phones.join(", ") || "-"}; ` +
              `toll-free ${record.reply.contact.tollFree.join(", ") || "-"}; ` +
              `emails ${record.reply.contact.emails.join(", ") || "-"}`,
            "",
          ]
        : []),
      `Timing: total ${record.timings.totalMs} ms, first visible ${record.timings.firstVisibleMs ?? "-"} ms, ` +
        `Gemini ${record.timings.llmMs ?? "-"} ms (first chunk ${record.timings.llmFirstChunkMs ?? "-"} ms), ` +
        `tokens out ${record.timings.outputTokens ?? "-"} / thought ${record.timings.thoughtTokens ?? "-"}, ` +
        `finish ${record.timings.finishReason ?? "-"}` +
        (record.timings.noAnswerBodyChars ? `, discarded no-answer body ${record.timings.noAnswerBodyChars} chars` : ""),
      "",
      failed.length
        ? `**Failed checks:** ${failed.map((check) => `${check.name}${check.detail ? ` (${check.detail})` : ""}`).join("; ")}`
        : "All automatic checks passed.",
      ...(record.note ? ["", `Reviewer note: ${record.note}`] : []),
      ""
    );
  });
  return lines.join("\n");
}

const batchFilter = (process.env.EVAL_BATCH ?? "")
  .split(",")
  .map((id) => id.trim().toUpperCase())
  .filter(Boolean);
const dryRun = process.env.EVAL_DRY_RUN === "1";
const selected = EXAMPLE_BATCHES.filter(
  (batch) => batchFilter.length === 0 || batchFilter.includes(batch.id)
);

describe("Example conversation evals", () => {
  it("has valid scenarios", () => {
    expect(validateBatches(EXAMPLE_BATCHES)).toEqual([]);
    expect(selected.length).toBeGreaterThan(0);
  });

  if (dryRun) return;

  for (const batch of selected) {
    it(`batch ${batch.id}: ${batch.title}`, async () => {
      if (batchFilter.length === 0) {
        throw new Error("Set EVAL_BATCH (e.g. EVAL_BATCH=A) to run live batches; at most 3 messages each.");
      }
      const apiKey = process.env.EVAL_GEMINI_API_KEY;
      if (!apiKey) throw new Error("Add EVAL_GEMINI_API_KEY to .env.local to run live batches.");
      const orgId = process.env.EVAL_ORG_ID ?? EXAMPLE_ORG_ID;

      const records = await runBatch(batch, orgId, apiKey);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      mkdirSync(RESULTS_DIR, { recursive: true });
      const base = path.join(RESULTS_DIR, `${stamp}-${batch.id}`);
      writeFileSync(`${base}.md`, renderMarkdown(batch, records, stamp));
      writeFileSync(`${base}.json`, JSON.stringify({ batch: batch.id, records }, null, 2));

      const failures = records.flatMap((record, index) =>
        record.checks
          .filter((check) => !check.passed)
          .map((check) => `turn ${index + 1}: ${check.name}${check.detail ? ` (${check.detail})` : ""}`)
      );
      expect(failures, `Transcript: ${base}.md`).toEqual([]);
    });
  }
});
