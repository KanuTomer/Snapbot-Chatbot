import { resolve } from "node:path";

import {
  assertSecretsAbsent,
  evaluateQuestionSet,
  loadQuestions,
  renderEvaluationMarkdown,
  writeJson,
  writeMarkdown,
} from "./chat-benchmark-lib.mjs";

const endpoint = process.env.SNAPBOT_EVAL_URL;
const orgId = process.env.SNAPBOT_EVAL_ORG_ID;
const widgetKey = process.env.SNAPBOT_EVAL_WIDGET_KEY;
const questionFile = process.argv[2];
const protocol = (process.env.SNAPBOT_EVAL_PROTOCOL ?? "sse").toLowerCase();

if (!endpoint || !orgId || !widgetKey || !questionFile) {
  console.error(
    "Set SNAPBOT_EVAL_URL, SNAPBOT_EVAL_ORG_ID, SNAPBOT_EVAL_WIDGET_KEY and pass a JSON question file."
  );
  process.exit(1);
}
if (!["json", "sse"].includes(protocol)) {
  console.error("SNAPBOT_EVAL_PROTOCOL must be json or sse.");
  process.exit(1);
}

function numberFromEnv(name, fallback) {
  const parsed = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return parsed;
}

const questions = await loadQuestions(questionFile);
const outputDirectory = process.env.SNAPBOT_EVAL_OUTPUT_DIR;
const outputJson =
  process.env.SNAPBOT_EVAL_OUTPUT_JSON ??
  (outputDirectory ? resolve(outputDirectory, `${protocol}-evaluation.raw.json`) : null);
const outputMarkdown =
  process.env.SNAPBOT_EVAL_OUTPUT_MARKDOWN ??
  (outputDirectory ? resolve(outputDirectory, `${protocol}-evaluation-summary.md`) : null);
const artifactSecrets = [
  widgetKey,
  process.env.SNAPBOT_EVAL_BENCHMARK_TOKEN,
  process.env.SNAPBOT_BENCHMARK_TOKEN,
  process.env.SNAPBOT_EVAL_VERCEL_PROTECTION_BYPASS,
];

const evaluation = await evaluateQuestionSet(
  {
    endpoint,
    orgId,
    widgetKey,
    protocol,
    chatPath: process.env.SNAPBOT_EVAL_CHAT_PATH || undefined,
    benchmarkToken:
      process.env.SNAPBOT_EVAL_BENCHMARK_TOKEN ?? process.env.SNAPBOT_BENCHMARK_TOKEN,
    vercelProtectionBypass:
      process.env.SNAPBOT_EVAL_VERCEL_PROTECTION_BYPASS || undefined,
    benchmarkTokenHeader:
      process.env.SNAPBOT_EVAL_BENCHMARK_TOKEN_HEADER || "X-Benchmark-Token",
    sessionTokenHeader:
      process.env.SNAPBOT_EVAL_SESSION_TOKEN_HEADER || "X-Widget-Session",
    createSession: process.env.SNAPBOT_EVAL_CREATE_SESSION === "1",
    browserLocale: process.env.SNAPBOT_EVAL_BROWSER_LOCALE || "en-IN",
    runs: numberFromEnv("SNAPBOT_EVAL_RUNS", 1),
    delayMs: numberFromEnv("SNAPBOT_EVAL_DELAY_MS", 0),
    timeoutMs: numberFromEnv("SNAPBOT_EVAL_TIMEOUT_MS", 60_000),
    onProgress:
      process.env.SNAPBOT_EVAL_PROGRESS === "1"
        ? (result) => {
            console.error(
              `[${result.protocol}] ${result.run} #${result.questionIndex}: ` +
                `status=${result.status} ttft=${result.ttftMs ?? "n/a"}ms ` +
                `full=${result.fullMs}ms cache=${result.cacheStatus ?? "unknown"}`
            );
          }
        : undefined,
  },
  questions,
  {
    variant: process.env.SNAPBOT_EVAL_VARIANT || protocol,
    condition: process.env.SNAPBOT_EVAL_CACHE_STATUS || "unspecified",
    runLabel: process.env.SNAPBOT_EVAL_RUN_LABEL || undefined,
  }
);

assertSecretsAbsent(evaluation, artifactSecrets, "evaluation result");
if (outputJson) await writeJson(outputJson, evaluation);
if (outputMarkdown) {
  const markdown = renderEvaluationMarkdown(
    evaluation,
    `SnapBot ${protocol.toUpperCase()} evaluation`
  );
  assertSecretsAbsent(markdown, artifactSecrets, "evaluation summary");
  await writeMarkdown(
    outputMarkdown,
    markdown
  );
}

if (outputJson || outputMarkdown) {
  console.log(
    JSON.stringify(
      {
        summary: evaluation.summary,
        outputJson,
        outputMarkdown,
      },
      null,
      2
    )
  );
} else {
  console.log(JSON.stringify(evaluation, null, 2));
}
