import { existsSync } from "node:fs";
import { mkdir, readFile, rename } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  assertSecretsAbsent,
  benchmarkAccessHeaders,
  evaluateQuestionSet,
  fingerprint,
  loadQuestions,
  percentageReduction,
  percentile,
  redactText,
  sleep,
  summarizeResults,
  writeJson,
  writeMarkdown,
} from "./chat-benchmark-lib.mjs";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function positiveInteger(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

function nonNegativeNumber(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return value;
}

function variantConfig(name, defaultProtocol) {
  const prefix = `SNAPBOT_BENCH_${name.toUpperCase()}`;
  const protocol = (process.env[`${prefix}_PROTOCOL`] ?? defaultProtocol).toLowerCase();
  if (!["json", "sse"].includes(protocol)) {
    throw new Error(`${prefix}_PROTOCOL must be json or sse`);
  }
  return {
    name,
    endpoint: required(`${prefix}_URL`).replace(/\/$/, ""),
    orgId: required(`${prefix}_ORG_ID`),
    widgetKey: required(`${prefix}_WIDGET_KEY`),
    protocol,
    origin: process.env[`${prefix}_ORIGIN`] || undefined,
    chatPath: process.env[`${prefix}_CHAT_PATH`] || undefined,
    benchmarkToken:
      process.env[`${prefix}_BENCHMARK_TOKEN`] ?? process.env.SNAPBOT_BENCHMARK_TOKEN,
    vercelProtectionBypass:
      process.env[`${prefix}_VERCEL_PROTECTION_BYPASS`] || undefined,
  };
}

function blockFileName(block) {
  return `${String(block.ordinal).padStart(2, "0")}-${block.variant}-` +
    `${block.condition}-r${block.repetition}.json`;
}

function createBlockPlan(repetitions) {
  const plan = [];
  let ordinal = 1;
  for (let repetition = 1; repetition <= repetitions; repetition += 1) {
    const order = repetition % 2 === 1 ? ["legacy", "candidate"] : ["candidate", "legacy"];
    for (const variant of order) {
      plan.push({ ordinal: ordinal++, variant, condition: "cold", repetition });
      plan.push({ ordinal: ordinal++, variant, condition: "warm", repetition });
    }
  }
  return plan;
}

function artifactFailureCount(artifact) {
  if (!artifact || !Array.isArray(artifact.results)) return Number.POSITIVE_INFINITY;
  return artifact.results.filter((result) => result?.failure).length;
}

function artifactValidationError(artifact, block, variant, questions, delayMs, runFingerprint) {
  if (!artifact || typeof artifact !== "object") return "artifact is not an object";
  if (!artifact.meta || typeof artifact.meta !== "object") return "artifact metadata is missing";
  if (!Array.isArray(artifact.results) || !Array.isArray(artifact.sessions)) {
    return "artifact results or sessions are missing";
  }
  if (artifact.meta.endpoint !== variant.endpoint) return "endpoint differs from current variant";
  if (artifact.meta.protocol !== variant.protocol) return "protocol differs from current variant";
  if (artifact.meta.variant !== block.variant) return "variant differs from filename";
  if (artifact.meta.condition !== block.condition) return "condition differs from filename";
  if (artifact.meta.organizationFingerprint !== fingerprint(variant.orgId)) {
    return "organization fingerprint differs from current variant";
  }
  if (artifact.meta.questionCount !== questions.length || artifact.results.length !== questions.length) {
    return "question count differs from current question set";
  }
  if (artifact.meta.runs !== 1 || artifact.meta.delayMs !== delayMs || artifact.meta.sessionMode !== true) {
    return "run controls differ from current benchmark";
  }
  if (runFingerprint && artifact.meta.runFingerprint !== runFingerprint) {
    return "run fingerprint differs from current deployment fingerprint";
  }
  if (artifact.sessions.length !== 1) return "artifact does not contain exactly one session";
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const result = artifact.results[index];
    if (!result || result.questionIndex !== index + 1 || result.question !== question.question) {
      return `question ${index + 1} differs from current question set`;
    }
    if (
      result.variant !== block.variant ||
      result.condition !== block.condition ||
      result.repetition !== block.repetition ||
      result.protocol !== variant.protocol
    ) {
      return `result ${index + 1} does not match its planned block`;
    }
  }
  return null;
}

async function readArtifact(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Unable to read benchmark artifact ${basename(filePath)}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function moveToSuperseded(filePath) {
  if (!existsSync(filePath)) return null;
  const directory = dirname(filePath);
  const superseded = resolve(directory, "superseded");
  await mkdir(superseded, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const destination = resolve(superseded, `${basename(filePath, ".json")}.${stamp}.json`);
  await rename(filePath, destination);
  return destination;
}

function assertPreviewSafety(variants) {
  if (process.env.SNAPBOT_BENCH_ALLOW_LIVE_PRODUCTION === "1") return;
  const allowedHosts = new Set(
    String(process.env.SNAPBOT_BENCH_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean)
  );
  if (allowedHosts.size === 0) {
    throw new Error(
      "SNAPBOT_BENCH_ALLOWED_HOSTS must explicitly list the isolated preview hosts before a benchmark can run"
    );
  }
  for (const variant of variants) {
    const host = new URL(variant.endpoint).hostname.toLowerCase();
    if (!allowedHosts.has(host)) {
      throw new Error(
        `Refusing to benchmark unapproved host ${host}. Use isolated previews; ` +
          "SNAPBOT_BENCH_ALLOW_LIVE_PRODUCTION=1 is an explicit emergency override."
      );
    }
  }
}

class AnswerCacheController {
  constructor({ supabaseUrl, serviceRoleKey, confirmedOrgIds }) {
    this.supabaseUrl = supabaseUrl.replace(/\/$/, "");
    this.serviceRoleKey = serviceRoleKey;
    this.confirmedOrgIds = confirmedOrgIds;
  }

  #assertOrg(orgId) {
    if (!this.confirmedOrgIds.has(orgId)) {
      throw new Error(
        "Cache mutation refused: organization is not listed in " +
          "SNAPBOT_BENCH_CONFIRM_SYNTHETIC_ORG_IDS"
      );
    }
  }

  #url(orgId, countOnly = false) {
    const url = new URL(`${this.supabaseUrl}/rest/v1/chat_answer_cache`);
    url.searchParams.set("organization_id", `eq.${orgId}`);
    if (countOnly) {
      url.searchParams.set("select", "id");
      url.searchParams.set("limit", "1");
    }
    return url;
  }

  #headers(extra = {}) {
    return {
      apikey: this.serviceRoleKey,
      Authorization: `Bearer ${this.serviceRoleKey}`,
      ...extra,
    };
  }

  async count(orgId) {
    this.#assertOrg(orgId);
    const response = await fetch(this.#url(orgId, true), {
      method: "GET",
      headers: this.#headers({ Prefer: "count=exact", Range: "0-0" }),
    });
    if (!response.ok) {
      throw new Error(`Cache count failed with HTTP ${response.status}`);
    }
    const contentRange = response.headers.get("content-range") ?? "";
    const count = Number(contentRange.match(/\/(\d+)$/)?.[1]);
    if (!Number.isFinite(count)) {
      const rows = await response.json().catch(() => []);
      return Array.isArray(rows) ? rows.length : 0;
    }
    return count;
  }

  async clear(orgId) {
    this.#assertOrg(orgId);
    const response = await fetch(this.#url(orgId), {
      method: "DELETE",
      headers: this.#headers({ Prefer: "return=minimal" }),
    });
    if (!response.ok) {
      throw new Error(`Scoped answer-cache clear failed with HTTP ${response.status}`);
    }

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await sleep(500);
      const remaining = await this.count(orgId);
      if (remaining === 0) return;
      if (attempt === 2) {
        throw new Error(`Answer cache still contains ${remaining} row(s) after scoped clear`);
      }
      const retry = await fetch(this.#url(orgId), {
        method: "DELETE",
        headers: this.#headers({ Prefer: "return=minimal" }),
      });
      if (!retry.ok) throw new Error(`Scoped cache-clear retry failed (${retry.status})`);
    }
  }

  async waitForMinimum(orgId, minimum, timeoutMs) {
    this.#assertOrg(orgId);
    const deadline = Date.now() + timeoutMs;
    let observed = 0;
    while (Date.now() < deadline) {
      observed = await this.count(orgId);
      if (observed >= minimum) return observed;
      await sleep(500);
    }
    throw new Error(
      `Timed out waiting for ${minimum} cache row(s); observed ${observed}. ` +
        "Warm results would not be trustworthy."
    );
  }
}

async function warmFunctionShell(variant, count, timeoutMs) {
  const observations = [];
  const path =
    variant.chatPath ??
    (variant.protocol === "json" ? "/api/widget/chat" : "/api/widget/chat/stream");
  for (let index = 1; index <= count; index += 1) {
    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${variant.endpoint}${path}`, {
        method: "GET",
        headers: benchmarkAccessHeaders(variant),
        signal: controller.signal,
      });
      observations.push({
        index,
        status: response.status,
        elapsedMs: Math.round(performance.now() - started),
        vercelId: response.headers.get("x-vercel-id"),
      });
    } catch (error) {
      observations.push({
        index,
        status: 0,
        elapsedMs: Math.round(performance.now() - started),
        error: redactText(
          error instanceof Error ? error.message : String(error),
          [variant.benchmarkToken, variant.vercelProtectionBypass]
        ),
      });
    } finally {
      clearTimeout(timer);
    }
  }
  return observations;
}

function groupSummary(results, variant, condition) {
  return summarizeResults(
    results.filter(
      (result) => result.variant === variant && result.condition === condition
    )
  );
}

function pairedMetric(results, condition, metric) {
  const legacy = new Map();
  for (const result of results) {
    if (
      result.variant === "legacy" &&
      result.condition === condition &&
      Number.isFinite(result[metric])
    ) {
      legacy.set(`${result.repetition}:${result.questionIndex}`, result[metric]);
    }
  }
  const differences = [];
  const percentages = [];
  for (const result of results) {
    if (
      result.variant !== "candidate" ||
      result.condition !== condition ||
      !Number.isFinite(result[metric])
    ) {
      continue;
    }
    const baseline = legacy.get(`${result.repetition}:${result.questionIndex}`);
    if (!Number.isFinite(baseline)) continue;
    differences.push(result[metric] - baseline);
    if (baseline > 0) percentages.push(((result[metric] - baseline) / baseline) * 100);
  }
  return {
    pairs: differences.length,
    medianDeltaMs: percentile(differences, 0.5),
    p95DeltaMs: percentile(differences, 0.95),
    medianPercent: percentile(percentages, 0.5),
  };
}

function gate(name, passed, actual, target) {
  return { name, passed: Boolean(passed), actual, target };
}

function acceptanceGates(summaries, expectedWarmHits, repetitions) {
  const candidateCold = summaries.candidate.cold;
  const candidateWarm = summaries.candidate.warm;
  const legacyCold = summaries.legacy.cold;
  const requiredHits = expectedWarmHits * repetitions;
  const firstVisibleP95Improvement = percentageReduction(
    legacyCold.ttftP95Ms,
    candidateCold.ttftP95Ms
  );
  return [
    gate("Uncached first-visible p50", candidateCold.ttftP50Ms <= 2_000, candidateCold.ttftP50Ms, "≤ 2000 ms"),
    gate("Uncached first-visible p95", candidateCold.ttftP95Ms <= 3_000, candidateCold.ttftP95Ms, "≤ 3000 ms"),
    gate(
      "Cached first-visible p95",
      candidateWarm.cacheHitTtftP95Ms <= 1_000,
      candidateWarm.cacheHitTtftP95Ms,
      "≤ 1000 ms (verified cache hits only)"
    ),
    gate("Uncached complete p95", candidateCold.fullP95Ms <= 5_000, candidateCold.fullP95Ms, "≤ 5000 ms"),
    gate("Candidate failures", candidateCold.failures + candidateWarm.failures === 0, candidateCold.failures + candidateWarm.failures, "0"),
    gate("Candidate service_unavailable", candidateCold.serviceUnavailable + candidateWarm.serviceUnavailable === 0, candidateCold.serviceUnavailable + candidateWarm.serviceUnavailable, "0"),
    gate("Legacy JSON compatibility", summaries.legacy.cold.failures + summaries.legacy.warm.failures === 0, summaries.legacy.cold.failures + summaries.legacy.warm.failures, "0 failures"),
    gate(
      "Candidate first-visible p95 improvement",
      Number.isFinite(firstVisibleP95Improvement) &&
        firstVisibleP95Improvement >= 60,
      firstVisibleP95Improvement,
      `≥ 60% lower than legacy (${legacyCold.ttftP95Ms ?? "n/a"} ms)`
    ),
    gate("Observed warm cache hits", candidateWarm.cacheObserved.hit >= requiredHits, candidateWarm.cacheObserved.hit, `≥ ${requiredHits}`),
    gate(
      "Candidate full p95 non-inferiority",
      Number.isFinite(candidateCold.fullP95Ms) &&
        Number.isFinite(legacyCold.fullP95Ms) &&
        candidateCold.fullP95Ms <= legacyCold.fullP95Ms * 1.1,
      candidateCold.fullP95Ms,
      `≤ 110% of legacy (${legacyCold.fullP95Ms ?? "n/a"} ms)`
    ),
  ];
}

function markdownValue(value, suffix = "") {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${typeof value === "number" ? Math.round(value * 10) / 10 : value}${suffix}`;
}

function renderBenchmarkMarkdown(report) {
  const lines = [
    "# SnapBot hosted architecture benchmark",
    "",
    `Generated: ${report.generatedAt}`,
    "",
    "This is a controlled preview-to-preview comparison. Raw responses, exact visible text, request IDs, and timing details are stored in the adjacent ignored JSON artifact.",
    "",
    "## Aggregate latency",
    "",
    "| Variant | Protocol | Cache | Turns | Failures | TTFB p50/p95 | First visible p50/p95 | Complete p50/p95 | Hit/Miss/Skip/Unknown |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const variant of ["legacy", "candidate"]) {
    for (const condition of ["cold", "warm"]) {
      const summary = report.summaries[variant][condition];
      lines.push(
        `| ${variant} | ${report.variants[variant].protocol} | ${condition} | ${summary.turns} | ${summary.failures} | ` +
          `${markdownValue(summary.ttfbP50Ms)}/${markdownValue(summary.ttfbP95Ms)} ms | ` +
          `${markdownValue(summary.ttftP50Ms)}/${markdownValue(summary.ttftP95Ms)} ms | ` +
          `${markdownValue(summary.fullP50Ms)}/${markdownValue(summary.fullP95Ms)} ms | ` +
          `${summary.cacheObserved.hit}/${summary.cacheObserved.miss}/${summary.cacheObserved.skip}/${summary.cacheObserved.unknown} |`
      );
    }
  }
  lines.push("", "## Paired candidate minus legacy", "");
  lines.push(
    "Negative values mean the candidate is faster.",
    "",
    "| Cache | Metric | Pairs | Median delta | p95 delta | Median change |",
    "|---|---|---:|---:|---:|---:|"
  );
  for (const condition of ["cold", "warm"]) {
    for (const [label, key] of [["First visible", "ttftMs"], ["Complete", "fullMs"]]) {
      const paired = report.paired[condition][key];
      lines.push(
        `| ${condition} | ${label} | ${paired.pairs} | ${markdownValue(paired.medianDeltaMs, " ms")} | ` +
          `${markdownValue(paired.p95DeltaMs, " ms")} | ${markdownValue(paired.medianPercent, "%")} |`
      );
    }
  }
  lines.push("", "## Acceptance gates", "", "| Gate | Result | Actual | Target |", "|---|---|---:|---:|");
  for (const item of report.acceptance) {
    lines.push(
      `| ${item.name} | ${item.passed ? "PASS" : "FAIL"} | ${markdownValue(item.actual)} | ${item.target} |`
    );
  }
  lines.push(
    "",
    `Overall: **${report.acceptance.every((item) => item.passed) ? "PASS" : "FAIL"}**`,
    "",
    "## Run order",
    "",
    report.runOrder.map((item) => `- Repetition ${item.repetition}: ${item.order.join(" → ")}`).join("\n"),
    ""
  );
  return lines.join("\n");
}

function createBenchmarkReport({
  variants,
  repetitions,
  delayMs,
  timeoutMs,
  questionFile,
  questions,
  expectedWarmHits,
  cacheControlVerified,
  archiveSha256,
  runFingerprint,
  runOrder,
  warmups,
  blocks,
}) {
  const allResults = blocks.flatMap((block) => block.results);
  const allSessions = blocks.flatMap((block) => block.sessions);
  const summaries = {
    legacy: {
      cold: groupSummary(allResults, "legacy", "cold"),
      warm: groupSummary(allResults, "legacy", "warm"),
    },
    candidate: {
      cold: groupSummary(allResults, "candidate", "cold"),
      warm: groupSummary(allResults, "candidate", "warm"),
    },
  };

  return {
    generatedAt: new Date().toISOString(),
    variants: {
      legacy: { endpoint: variants.legacy.endpoint, protocol: variants.legacy.protocol },
      candidate: { endpoint: variants.candidate.endpoint, protocol: variants.candidate.protocol },
    },
    controls: {
      repetitions,
      delayMs,
      timeoutMs,
      questionFile,
      questionCount: questions.length,
      expectedWarmHitsPerRun: expectedWarmHits,
      cacheControlVerified,
      archiveSha256,
      runFingerprint,
    },
    runOrder,
    warmups,
    summaries,
    paired: {
      cold: {
        ttftMs: pairedMetric(allResults, "cold", "ttftMs"),
        fullMs: pairedMetric(allResults, "cold", "fullMs"),
      },
      warm: {
        ttftMs: pairedMetric(allResults, "warm", "ttftMs"),
        fullMs: pairedMetric(allResults, "warm", "fullMs"),
      },
    },
    acceptance: acceptanceGates(summaries, expectedWarmHits, repetitions),
    sessions: allSessions,
    results: allResults,
  };
}

async function main() {
  const legacy = variantConfig("legacy", "json");
  const candidate = variantConfig("candidate", "sse");
  const variants = [legacy, candidate];
  const variantsByName = Object.fromEntries(
    variants.map((variant) => [variant.name, variant])
  );
  assertPreviewSafety(variants);
  const artifactSecrets = [
    legacy.widgetKey,
    candidate.widgetKey,
    legacy.benchmarkToken,
    candidate.benchmarkToken,
    legacy.vercelProtectionBypass,
    candidate.vercelProtectionBypass,
    process.env.SNAPBOT_BENCH_SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ];

  const repetitions = positiveInteger("SNAPBOT_BENCH_REPETITIONS", 1);
  const delayMs = nonNegativeNumber("SNAPBOT_BENCH_DELAY_MS", 9_000);
  const timeoutMs = positiveInteger("SNAPBOT_BENCH_TIMEOUT_MS", 60_000);
  const warmupRequests = positiveInteger("SNAPBOT_BENCH_WARMUP_REQUESTS", 3);
  const cacheWaitMs = positiveInteger("SNAPBOT_BENCH_CACHE_WAIT_MS", 30_000);
  const resumeDirectory = process.env.SNAPBOT_BENCH_RESUME_DIR?.trim();
  const reportOnlyDirectory = process.env.SNAPBOT_BENCH_REPORT_ONLY_DIR?.trim();
  if (resumeDirectory && reportOnlyDirectory) {
    throw new Error("Set either SNAPBOT_BENCH_RESUME_DIR or SNAPBOT_BENCH_REPORT_ONLY_DIR, not both");
  }
  const reportOnly = Boolean(reportOnlyDirectory);
  const rerunFailed = process.env.SNAPBOT_BENCH_RESUME_RERUN_FAILED === "1";
  const runFingerprint = process.env.SNAPBOT_BENCH_RUN_FINGERPRINT?.trim() || null;
  const questionFile =
    process.env.SNAPBOT_BENCH_QUESTION_FILE ||
      resolve("scripts", "evaluation-questions.3.random.synthetic.json");
  const questions = await loadQuestions(questionFile);
  const expectedWarmHits = questions.filter(
    (item) =>
      item.expectedCache === true ||
      (item.expectedCache !== false &&
        item.expectedKind === "answer" &&
        item.expectedCitation === true)
  ).length;
  const plan = createBlockPlan(repetitions);
  const runOrder = Array.from({ length: repetitions }, (_, index) => {
    const repetition = index + 1;
    return {
      repetition,
      order: repetition % 2 === 1 ? ["legacy", "candidate"] : ["candidate", "legacy"],
    };
  });

  const skipCacheControl = process.env.SNAPBOT_BENCH_SKIP_CACHE_CONTROL === "1";
  let cache = null;
  if (!skipCacheControl && !reportOnly) {
    const confirmed = new Set(
      required("SNAPBOT_BENCH_CONFIRM_SYNTHETIC_ORG_IDS")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    );
    for (const variant of variants) {
      if (!confirmed.has(variant.orgId)) {
        throw new Error(
          `${variant.name} organization must be explicitly confirmed as synthetic in ` +
            "SNAPBOT_BENCH_CONFIRM_SYNTHETIC_ORG_IDS"
        );
      }
    }
    cache = new AnswerCacheController({
      supabaseUrl:
        process.env.SNAPBOT_BENCH_SUPABASE_URL?.trim() ||
        required("NEXT_PUBLIC_SUPABASE_URL"),
      serviceRoleKey:
        process.env.SNAPBOT_BENCH_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
        required("SUPABASE_SERVICE_ROLE_KEY"),
      confirmedOrgIds: confirmed,
    });
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDirectory = reportOnlyDirectory
    ? resolve(reportOnlyDirectory)
    : resumeDirectory
      ? resolve(resumeDirectory)
      : resolve(process.env.SNAPBOT_BENCH_OUTPUT_DIR || ".benchmark/results", stamp);
  if ((resumeDirectory || reportOnlyDirectory) && !existsSync(outputDirectory)) {
    throw new Error(`Benchmark artifact directory does not exist: ${outputDirectory}`);
  }

  const blockPath = (block) => resolve(outputDirectory, blockFileName(block));
  const inspectBlock = async (block) => {
    const filePath = blockPath(block);
    if (!existsSync(filePath)) return { state: "missing", filePath, artifact: null };
    const artifact = await readArtifact(filePath);
    const validationError = artifactValidationError(
      artifact,
      block,
      variantsByName[block.variant],
      questions,
      delayMs,
      runFingerprint
    );
    if (validationError) {
      throw new Error(`Benchmark artifact ${basename(filePath)} is not reusable: ${validationError}`);
    }
    const recomputed = summarizeResults(artifact.results, artifact.sessions);
    if (
      artifactFailureCount(artifact) > 0 ||
      recomputed.failures > 0 ||
      artifact.summary?.failures > 0
    ) {
      return { state: "failed", filePath, artifact };
    }
    return { state: "valid", filePath, artifact };
  };

  const inspected = new Map();
  for (const block of plan) {
    inspected.set(blockFileName(block), await inspectBlock(block));
  }

  if (reportOnly && inspected.size !== plan.length) {
    throw new Error("Report-only mode requires every planned benchmark artifact");
  }
  if (reportOnly) {
    const invalid = plan.find(
      (block) => inspected.get(blockFileName(block))?.state !== "valid"
    );
    if (invalid) {
      throw new Error(
        `Report-only mode requires a successful ${blockFileName(invalid)} artifact`
      );
    }
  }

  const blocks = [];
  const warmups = {};

  if (!reportOnly) {
    for (const variant of variants) {
      warmups[variant.name] = await warmFunctionShell(variant, warmupRequests, timeoutMs);
    }

    for (const block of plan) {
      const key = blockFileName(block);
      let existing = inspected.get(key);
      if (existing?.state === "valid") {
        blocks.push(existing.artifact);
        continue;
      }
      if (existing?.state === "failed") {
        if (!rerunFailed) {
          throw new Error(
            `${basename(existing.filePath)} contains failures. Set SNAPBOT_BENCH_RESUME_RERUN_FAILED=1 to preserve it under superseded/ and retry that block.`
          );
        }
        await moveToSuperseded(existing.filePath);
      }

      const variant = variantsByName[block.variant];
      const common = {
        endpoint: variant.endpoint,
        orgId: variant.orgId,
        widgetKey: variant.widgetKey,
        protocol: variant.protocol,
        chatPath: variant.chatPath,
        benchmarkToken: variant.benchmarkToken,
        vercelProtectionBypass: variant.vercelProtectionBypass,
        benchmarkTokenHeader:
          process.env.SNAPBOT_BENCHMARK_TOKEN_HEADER || "X-Benchmark-Token",
        sessionTokenHeader:
          process.env.SNAPBOT_BENCH_SESSION_TOKEN_HEADER || "X-Widget-Session",
        createSession: true,
        browserLocale: process.env.SNAPBOT_BENCH_BROWSER_LOCALE || "en-IN",
        runs: 1,
        delayMs,
        timeoutMs,
        runFingerprint,
        onProgress:
          process.env.SNAPBOT_BENCH_PROGRESS === "0"
            ? undefined
            : (result) => {
                console.error(
                  `[${result.variant}/${result.condition}/r${result.repetition}] ` +
                    `#${result.questionIndex} status=${result.status} ` +
                    `ttft=${result.ttftMs ?? "n/a"}ms full=${result.fullMs}ms ` +
                    `cache=${result.cacheStatus ?? "unknown"}`
                );
              },
      };

      if (block.condition === "cold") {
        if (cache) await cache.clear(variant.orgId);
        const dependentWarm = plan.find(
          (candidateBlock) =>
            candidateBlock.variant === block.variant &&
            candidateBlock.repetition === block.repetition &&
            candidateBlock.condition === "warm"
        );
        if (dependentWarm) {
          const warmKey = blockFileName(dependentWarm);
          const warmExisting = inspected.get(warmKey);
          if (warmExisting?.state === "valid" || warmExisting?.state === "failed") {
            await moveToSuperseded(warmExisting.filePath);
            inspected.set(warmKey, { state: "missing", filePath: warmExisting.filePath, artifact: null });
          }
        }
      } else {
        let cacheRows = null;
        if (cache) {
          cacheRows = await cache.waitForMinimum(variant.orgId, expectedWarmHits, cacheWaitMs);
        }
        common.cacheRowsBeforeRun = cacheRows;
      }

      const evaluation = await evaluateQuestionSet(common, questions, {
        variant: block.variant,
        condition: block.condition,
        repetition: block.repetition,
        runLabel: `${block.variant}-${block.condition}-r${block.repetition}`,
      });
      if (block.condition === "warm") {
        evaluation.meta.cacheRowsBeforeRun = common.cacheRowsBeforeRun ?? null;
      }
      assertSecretsAbsent(evaluation, artifactSecrets, `${block.condition} benchmark result`);
      await writeJson(blockPath(block), evaluation);
      inspected.set(key, { state: evaluation.summary.failures ? "failed" : "valid", filePath: blockPath(block), artifact: evaluation });
      blocks.push(evaluation);

      if (block.condition === "cold" && evaluation.summary.failures > 0 && process.env.SNAPBOT_BENCH_CONTINUE_ON_FAILURE !== "1") {
        throw new Error(
          `${block.variant} cold repetition ${block.repetition} had ${evaluation.summary.failures} failure(s); warm-cache measurement stopped`
        );
      }
    }
  } else {
    for (const block of plan) blocks.push(inspected.get(blockFileName(block)).artifact);
  }

  const report = createBenchmarkReport({
    variants: variantsByName,
    repetitions,
    delayMs,
    timeoutMs,
    questionFile,
    questions,
    expectedWarmHits,
    cacheControlVerified: reportOnly ? !skipCacheControl : Boolean(cache),
    archiveSha256: process.env.SNAPBOT_BENCH_LEGACY_ARCHIVE_SHA256 || null,
    runFingerprint,
    runOrder,
    warmups,
    blocks,
  });

  const rawPath = resolve(outputDirectory, "benchmark.raw.json");
  const summaryPath = resolve(outputDirectory, "benchmark-summary.md");
  const markdown = renderBenchmarkMarkdown(report);
  const consoleSummary = {
    rawPath,
    summaryPath,
    passed: report.acceptance.every((item) => item.passed),
    summaries: report.summaries,
  };
  assertSecretsAbsent(report, artifactSecrets, "benchmark report");
  assertSecretsAbsent(markdown, artifactSecrets, "benchmark summary");
  assertSecretsAbsent(consoleSummary, artifactSecrets, "benchmark console summary");
  await writeJson(rawPath, report);
  await writeMarkdown(summaryPath, markdown);
  console.log(JSON.stringify(consoleSummary, null, 2));
  if (!report.acceptance.every((item) => item.passed)) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(async (error) => {
    const secrets = [
      process.env.SNAPBOT_BENCH_LEGACY_WIDGET_KEY,
      process.env.SNAPBOT_BENCH_CANDIDATE_WIDGET_KEY,
      process.env.SNAPBOT_BENCHMARK_TOKEN,
      process.env.SNAPBOT_BENCH_LEGACY_BENCHMARK_TOKEN,
      process.env.SNAPBOT_BENCH_CANDIDATE_BENCHMARK_TOKEN,
      process.env.SNAPBOT_BENCH_LEGACY_VERCEL_PROTECTION_BYPASS,
      process.env.SNAPBOT_BENCH_CANDIDATE_VERCEL_PROTECTION_BYPASS,
      process.env.SNAPBOT_BENCH_SUPABASE_SERVICE_ROLE_KEY,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    ];
    console.error(redactText(error instanceof Error ? error.stack ?? error.message : error, secrets));
    process.exitCode = 1;
  });
}

export {
  artifactValidationError,
  blockFileName,
  createBenchmarkReport,
  createBlockPlan,
};
