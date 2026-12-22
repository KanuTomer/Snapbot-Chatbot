import type { CheckResult, EvalBatch, EvalReply, TurnExpectation } from "./types";

export const MAX_MESSAGES_PER_BATCH = 3;
const DEFAULT_MAX_WORDS = 60;

/** The answer without an appended contact ask (the composer adds it after a blank line). */
export function answerBody(reply: EvalReply): string {
  if (!reply.contactAsk) return reply.text;
  const cut = reply.text.lastIndexOf("\n\n");
  return cut === -1 ? reply.text : reply.text.slice(0, cut);
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** "2,567" and "2567" are the same figure; Indian grouping ("1,00,000") too. */
function withoutDigitGrouping(text: string): string {
  return text.replace(/(\d),(?=\d)/g, "$1");
}

function matches(text: string, pattern: string | RegExp): boolean {
  const normalized = withoutDigitGrouping(text);
  return typeof pattern === "string"
    ? normalized.toLowerCase().includes(pattern.toLowerCase())
    : pattern.test(normalized);
}

export function checkReply(reply: EvalReply, expect: TurnExpectation): CheckResult[] {
  const results: CheckResult[] = [];
  const body = answerBody(reply);

  if (expect.language) {
    results.push({
      name: "language",
      passed: reply.language === expect.language,
      detail: `expected ${expect.language}, got ${reply.language}`,
    });
  }

  const maxWords = expect.maxWords ?? DEFAULT_MAX_WORDS;
  const words = countWords(body);
  results.push({
    name: "length",
    passed: words <= maxWords,
    detail: `${words} words (max ${maxWords})`,
  });

  if (expect.contactAsk !== undefined) {
    results.push({
      name: "contact ask",
      passed: reply.contactAsk === expect.contactAsk,
      detail: `expected ${expect.contactAsk ? "an ask" : "no ask"}, got ${reply.contactAsk ? "an ask" : "no ask"}`,
    });
  }

  for (const pattern of expect.mustInclude ?? []) {
    results.push({
      name: `includes ${String(pattern)}`,
      passed: matches(reply.text, pattern),
    });
  }

  for (const pattern of expect.mustNotInclude ?? []) {
    results.push({
      name: `excludes ${String(pattern)}`,
      passed: !matches(reply.text, pattern),
    });
  }

  if (expect.kind) {
    results.push({
      name: "kind",
      passed: reply.kind === expect.kind,
      detail: `expected ${expect.kind}, got ${reply.kind}`,
    });
  }

  if (expect.citations) {
    results.push({
      name: "citations",
      passed: reply.citations > 0,
      detail: `${reply.citations} citation(s)`,
    });
  }

  return results;
}

/** Scenario sanity checks that need no Gemini calls. */
export function validateBatches(batches: EvalBatch[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const batch of batches) {
    if (ids.has(batch.id)) problems.push(`duplicate batch id ${batch.id}`);
    ids.add(batch.id);
    if (batch.turns.length === 0) problems.push(`batch ${batch.id} has no turns`);
    if (batch.turns.length > MAX_MESSAGES_PER_BATCH) {
      problems.push(
        `batch ${batch.id} has ${batch.turns.length} messages (max ${MAX_MESSAGES_PER_BATCH})`
      );
    }
  }
  return problems;
}
