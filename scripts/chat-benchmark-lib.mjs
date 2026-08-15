import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_SESSION_TOKEN_HEADER = "X-Widget-Session";
const DEFAULT_BENCHMARK_TOKEN_HEADER = "X-Benchmark-Token";
const VERCEL_PROTECTION_BYPASS_HEADER = "x-vercel-protection-bypass";

function roundMs(value) {
  return Math.round(value * 10) / 10;
}

export function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

export function percentile(values, fraction) {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return null;
  const sorted = [...finite].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * fraction) - 1)
  );
  return sorted[index];
}

export function percentageReduction(baseline, candidate) {
  if (
    !Number.isFinite(baseline) ||
    !Number.isFinite(candidate) ||
    baseline <= 0 ||
    candidate < 0
  ) {
    return null;
  }
  return ((baseline - candidate) / baseline) * 100;
}

function average(values) {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return null;
  return roundMs(finite.reduce((sum, value) => sum + value, 0) / finite.length);
}

export function fingerprint(value) {
  return createHash("sha256").update(String(value)).digest("hex").slice(0, 12);
}

export function redactText(value, secrets = [], maxLength = 4_000) {
  let text = typeof value === "string" ? value : JSON.stringify(value);
  if (!text) return "";
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 4) {
      text = text.split(secret).join("[redacted]");
    }
  }
  return text.length > maxLength ? `${text.slice(0, maxLength)}...[truncated]` : text;
}

export function assertSecretsAbsent(value, secrets = [], label = "benchmark artifact") {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  for (const secret of secrets) {
    if (
      typeof secret === "string" &&
      secret.length >= 4 &&
      serialized.includes(secret)
    ) {
      throw new Error(
        `${label} contains a configured secret and will not be written or logged`
      );
    }
  }
}

export function parseServerTiming(headerValue) {
  const timings = {};
  if (!headerValue) return timings;
  for (const entry of String(headerValue).split(",")) {
    const name = entry.trim().match(/^([^;\s]+)/)?.[1];
    const duration = entry.match(/(?:^|;)\s*dur=([\d.]+)/i)?.[1];
    if (name && duration && Number.isFinite(Number(duration))) {
      timings[name] = Number(duration);
    }
  }
  return timings;
}

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export class SseEventParser {
  constructor(onEvent) {
    this.buffer = "";
    this.onEvent = onEvent;
  }

  push(text) {
    this.buffer += text;
    this.#drain(false);
  }

  end() {
    this.#drain(true);
  }

  #drain(flush) {
    while (this.buffer.length > 0) {
      const boundary = this.buffer.match(/\r?\n\r?\n/);
      if (!boundary) {
        if (flush && this.buffer.trim()) {
          this.#emit(this.buffer);
          this.buffer = "";
        }
        return;
      }
      const index = boundary.index ?? 0;
      const frame = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + boundary[0].length);
      if (frame.trim()) this.#emit(frame);
    }
  }

  #emit(frame) {
    let event = "message";
    const data = [];
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    }
    if (data.length) this.onEvent({ event, data: data.join("\n") });
  }
}

function normalizeCacheStatus(value) {
  if (typeof value === "boolean") return value ? "hit" : "miss";
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replaceAll("_", "-");
  if (["hit", "cache-hit", "warm"].includes(normalized)) return "hit";
  if (["miss", "cache-miss", "cold"].includes(normalized)) return "miss";
  if (["skip", "skipped", "bypass", "not-applicable", "n/a"].includes(normalized)) {
    return "skip";
  }
  return null;
}

function findCacheStatus(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 4) return null;
  for (const [key, child] of Object.entries(value)) {
    if (/cache.?hit/i.test(key)) {
      const status = normalizeCacheStatus(child);
      if (status) return status;
    }
    if (/cache.?status|^cache$/i.test(key)) {
      const status = normalizeCacheStatus(child);
      if (status) return status;
    }
  }
  for (const child of Object.values(value)) {
    const status = findCacheStatus(child, depth + 1);
    if (status) return status;
  }
  return null;
}

function sanitizeTimingDetails(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 5) return {};
  const output = {};
  const forbidden =
    /api.?key|secret|password|token|encrypted|prompt|question|answer|organization.?id|org.?id|user.?id|visitor.?id|session.?id/i;
  for (const [key, child] of Object.entries(value)) {
    if (forbidden.test(key)) continue;
    if (typeof child === "number" && Number.isFinite(child)) {
      output[key] = child;
    } else if (typeof child === "boolean") {
      output[key] = child;
    } else if (typeof child === "string") {
      const cache = normalizeCacheStatus(child);
      if (cache || /status|kind|phase|classification/i.test(key)) {
        output[key] = cache ?? child.slice(0, 100);
      }
    } else if (child && typeof child === "object" && !Array.isArray(child)) {
      const nested = sanitizeTimingDetails(child, depth + 1);
      if (Object.keys(nested).length) output[key] = nested;
    }
  }
  return output;
}

function mergeTimingDetails(...sources) {
  const output = {};
  for (const source of sources) {
    const safe = sanitizeTimingDetails(source);
    for (const [key, value] of Object.entries(safe)) output[key] = value;
  }
  return output;
}

function sanitizeCitations(citations) {
  if (!Array.isArray(citations)) return [];
  return citations.map((citation, position) => ({
    index: Number.isFinite(Number(citation?.index)) ? Number(citation.index) : position + 1,
    pageTitle: typeof citation?.pageTitle === "string" ? citation.pageTitle : null,
    pageUrl: typeof citation?.pageUrl === "string" ? citation.pageUrl : null,
    similarity: Number.isFinite(Number(citation?.similarity))
      ? Number(citation.similarity)
      : null,
  }));
}

function expectationFailures(item, result) {
  const failures = [];
  const expectedKind =
    result.variant && item.expectedKindByVariant?.[result.variant] !== undefined
      ? item.expectedKindByVariant[result.variant]
      : item.expectedKind;
  const expectedCitation =
    result.variant &&
    item.expectedCitationByVariant?.[result.variant] !== undefined
      ? item.expectedCitationByVariant[result.variant]
      : item.expectedCitation;
  if (expectedKind && result.kind !== expectedKind) {
    failures.push(`expected kind ${expectedKind}, received ${result.kind ?? "none"}`);
  }
  if (expectedCitation === true && result.citations.length === 0) {
    failures.push("expected at least one citation");
  }
  if (expectedCitation === false && result.citations.length > 0) {
    failures.push("expected no citations");
  }
  if (result.kind === "service_unavailable") {
    failures.push("service_unavailable response");
  }
  if (result.status >= 200 && result.status < 300 && !result.visibleText.trim()) {
    failures.push("response contained no visible text");
  }
  return failures;
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function benchmarkAccessHeaders(config) {
  const headers = {};
  if (config.benchmarkToken) {
    headers[config.benchmarkTokenHeader ?? DEFAULT_BENCHMARK_TOKEN_HEADER] =
      config.benchmarkToken;
  }
  if (config.vercelProtectionBypass) {
    headers[VERCEL_PROTECTION_BYPASS_HEADER] = config.vercelProtectionBypass;
  }
  return headers;
}

function commonHeaders(config, session) {
  const headers = {
    "Content-Type": "application/json",
    "X-Org-Id": config.orgId,
    "X-Widget-Key": config.widgetKey,
    Origin: config.origin ?? new URL(config.endpoint).origin,
    ...benchmarkAccessHeaders(config),
  };
  if (session?.sessionToken) {
    headers[config.sessionTokenHeader ?? DEFAULT_SESSION_TOKEN_HEADER] =
      session.sessionToken;
  }
  return headers;
}

export async function loadQuestions(filePath) {
  const parsed = JSON.parse(await readFile(resolve(filePath), "utf8"));
  if (!Array.isArray(parsed)) throw new Error("Question file must contain a JSON array");
  return parsed
    .map((item) => (typeof item === "string" ? { question: item } : item))
    .filter((item) => typeof item?.question === "string" && item.question.trim())
    .map((item, index) => ({ ...item, question: item.question.trim(), index: index + 1 }));
}

export async function startVisitorSession(config, runLabel) {
  const started = performance.now();
  const endpoint = config.endpoint.replace(/\/$/, "");
  const response = await fetchWithTimeout(
    `${endpoint}/api/widget/session`,
    {
      method: "POST",
      headers: commonHeaders(config),
      body: JSON.stringify({
        anonymousCookie: `snapbot-benchmark-${Date.now()}-${runLabel}-${randomUUID()}`,
        currentPage: "https://synthetic.example.test/benchmark",
        landingPage: "https://synthetic.example.test/benchmark",
        language: "en-IN",
        timezone: "Asia/Kolkata",
        userAgent: "SnapBot synthetic hosted architecture benchmark",
      }),
    },
    config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );
  const raw = await response.text();
  const data = parseJson(raw) ?? {};
  const sessionToken =
    (typeof data.sessionToken === "string" && data.sessionToken) ||
    response.headers.get("x-widget-session") ||
    null;

  if (!response.ok || (!data.skipped && (!data.sessionId || !data.visitorId))) {
    const safe = redactText(raw, [
      config.widgetKey,
      config.benchmarkToken,
      config.vercelProtectionBypass,
      sessionToken,
    ]);
    throw new Error(`Session setup failed (${response.status}): ${safe}`);
  }

  return {
    sessionId: data.sessionId ?? null,
    visitorId: data.visitorId ?? null,
    sessionToken,
    public: {
      runLabel,
      setupMs: roundMs(performance.now() - started),
      skipped: data.skipped === true,
      sessionTokenPresent: Boolean(sessionToken),
    },
  };
}

function responseHeaderDetails(response) {
  const rawServerTiming = response.headers.get("server-timing");
  const encodedTiming = response.headers.get("x-chat-timing");
  return {
    requestId: response.headers.get("x-request-id"),
    vercelId: response.headers.get("x-vercel-id"),
    chatStream: response.headers.get("x-chat-stream"),
    cacheHeader:
      response.headers.get("x-chat-cache") ?? response.headers.get("x-cache-status"),
    serverTiming: parseServerTiming(rawServerTiming),
    encodedTiming: encodedTiming ? parseJson(encodedTiming) : null,
  };
}

function requestBody(question, session, browserLocale) {
  return {
    question,
    ...(browserLocale ? { browserLocale } : {}),
    ...(session?.sessionId ? { sessionId: session.sessionId } : {}),
    ...(session?.visitorId ? { visitorId: session.visitorId } : {}),
  };
}

export async function evaluateQuestion(config, item, context = {}) {
  const protocol = config.protocol === "json" ? "json" : "sse";
  const endpoint = config.endpoint.replace(/\/$/, "");
  const path =
    config.chatPath ??
    (protocol === "json" ? "/api/widget/chat" : "/api/widget/chat/stream");
  const started = performance.now();
  const secrets = [
    config.widgetKey,
    config.benchmarkToken,
    config.vercelProtectionBypass,
    context.session?.sessionToken,
  ];
  let response;

  try {
    response = await fetchWithTimeout(
      `${endpoint}${path}`,
      {
        method: "POST",
        headers: {
          ...commonHeaders(config, context.session),
          Accept: protocol === "sse" ? "text/event-stream" : "application/json",
        },
        body: JSON.stringify(
          requestBody(item.question, context.session, config.browserLocale ?? "en-IN")
        ),
      },
      config.timeoutMs ?? DEFAULT_TIMEOUT_MS
    );
  } catch (error) {
    const fullMs = roundMs(performance.now() - started);
    return {
      run: context.runLabel ?? "run-1",
      repetition: context.repetition ?? null,
      condition: context.condition ?? "unspecified",
      variant: context.variant ?? null,
      protocol,
      questionIndex: item.index,
      question: item.question,
      status: 0,
      requestId: null,
      vercelId: null,
      ttfbMs: null,
      ttftMs: null,
      firstTokenMs: null,
      fullMs,
      totalMs: fullMs,
      visibleText: "",
      kind: null,
      available: null,
      citations: [],
      cacheCondition: context.condition ?? "unspecified",
      cacheStatus: null,
      serverTiming: {},
      timingDetails: {},
      errors: [redactText(error instanceof Error ? error.message : error, secrets)],
      expectationFailures: [],
      failure: redactText(error instanceof Error ? error.message : error, secrets),
    };
  }

  const ttfbMs = roundMs(performance.now() - started);
  const header = responseHeaderDetails(response);
  let visibleText = "";
  let ttftMs = null;
  let payload = null;
  let streamError = null;
  const parseErrors = [];

  if (protocol === "json") {
    const raw = await response.text();
    payload = parseJson(raw);
    if (!payload) {
      parseErrors.push(`invalid JSON response: ${redactText(raw, secrets)}`);
      payload = {};
    }
    visibleText = typeof payload.answer === "string" ? payload.answer : "";
    if (visibleText) ttftMs = roundMs(performance.now() - started);
  } else if (response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let donePayload = null;
    const parser = new SseEventParser(({ event, data }) => {
      const parsed = parseJson(data);
      if (parsed === null) {
        parseErrors.push(`invalid ${event} SSE JSON`);
        return;
      }
      if (event === "delta") {
        const text = typeof parsed === "string" ? parsed : parsed?.text;
        if (typeof text === "string" && text.length > 0) {
          if (ttftMs === null) ttftMs = roundMs(performance.now() - started);
          visibleText += text;
        }
      } else if (event === "done") {
        donePayload = parsed;
      } else if (event === "error") {
        streamError =
          typeof parsed === "string" ? parsed : parsed?.message ?? "stream error";
        if (!header.requestId && typeof parsed?.requestId === "string") {
          header.requestId = parsed.requestId;
        }
      }
    });

    while (true) {
      const part = await reader.read();
      if (part.done) break;
      parser.push(decoder.decode(part.value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.end();
    payload = donePayload ?? {};
    if (!visibleText && typeof payload.answer === "string") {
      visibleText = payload.answer;
      if (visibleText) ttftMs = roundMs(performance.now() - started);
    }
  } else {
    parseErrors.push("SSE response had no readable body");
    payload = {};
  }

  const fullMs = roundMs(performance.now() - started);
  const citations = sanitizeCitations(payload?.citations);
  const timingDetails = mergeTimingDetails(
    header.serverTiming,
    header.encodedTiming,
    payload?.timing,
    payload?.timings,
    payload?.timingDetails,
    payload?.perf
  );
  const cacheStatus =
    normalizeCacheStatus(header.cacheHeader) ?? findCacheStatus(timingDetails);
  const errors = [...parseErrors];
  if (!response.ok) {
    errors.push(
      redactText(payload?.error ?? payload?.message ?? `HTTP ${response.status}`, secrets)
    );
  }
  if (streamError) errors.push(redactText(streamError, secrets));

  const result = {
    run: context.runLabel ?? "run-1",
    repetition: context.repetition ?? null,
    condition: context.condition ?? "unspecified",
    variant: context.variant ?? null,
    protocol,
    questionIndex: item.index,
    question: item.question,
    status: response.status,
    requestId: header.requestId,
    vercelId: header.vercelId,
    chatStream: header.chatStream,
    ttfbMs,
    ttftMs,
    firstTokenMs: ttftMs,
    fullMs,
    totalMs: fullMs,
    visibleText,
    kind: typeof payload?.kind === "string" ? payload.kind : null,
    available: typeof payload?.available === "boolean" ? payload.available : null,
    contactPresent: Boolean(payload?.contact),
    citations,
    cacheCondition: context.condition ?? "unspecified",
    cacheStatus,
    serverTiming: header.serverTiming,
    timingDetails,
    errors,
    expectationFailures: [],
    failure: null,
  };
  result.expectationFailures = expectationFailures(item, result);
  const allFailures = [...errors, ...result.expectationFailures];
  result.failure = allFailures.length ? allFailures.join("; ") : null;
  return result;
}

function flattenNumericTimings(value, prefix = "", output = {}) {
  if (!value || typeof value !== "object") return output;
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === "number" && Number.isFinite(child)) {
      (output[path] ??= []).push(child);
    } else if (child && typeof child === "object" && !Array.isArray(child)) {
      flattenNumericTimings(child, path, output);
    }
  }
  return output;
}

export function summarizeResults(results, sessionSummaries = []) {
  const successful = results.filter(
    (result) => !result.failure && result.kind && result.status >= 200 && result.status < 300
  );
  const metric = (key) => successful.map((result) => result[key]).filter(Number.isFinite);
  const cacheHitMetric = (key) =>
    successful
      .filter((result) => result.cacheStatus === "hit")
      .map((result) => result[key])
      .filter(Number.isFinite);
  const cacheCounts = { hit: 0, miss: 0, skip: 0, unknown: 0 };
  for (const result of results) cacheCounts[result.cacheStatus ?? "unknown"] += 1;
  const timingValues = {};
  for (const result of successful) flattenNumericTimings(result.timingDetails, "", timingValues);
  const timingSummary = Object.fromEntries(
    Object.entries(timingValues).map(([key, values]) => [
      key,
      { p50Ms: percentile(values, 0.5), p95Ms: percentile(values, 0.95) },
    ])
  );

  return {
    turns: results.length,
    successful: successful.length,
    failures: results.length - successful.length,
    serviceUnavailable: results.filter((result) => result.kind === "service_unavailable").length,
    expectationFailures: results.filter((result) => result.expectationFailures.length > 0).length,
    cacheObserved: cacheCounts,
    sessionSetupP50Ms: percentile(
      sessionSummaries.map((session) => session.setupMs),
      0.5
    ),
    ttfbMeanMs: average(metric("ttfbMs")),
    ttfbP50Ms: percentile(metric("ttfbMs"), 0.5),
    ttfbP95Ms: percentile(metric("ttfbMs"), 0.95),
    ttftMeanMs: average(metric("ttftMs")),
    ttftP50Ms: percentile(metric("ttftMs"), 0.5),
    ttftP95Ms: percentile(metric("ttftMs"), 0.95),
    firstTokenP50Ms: percentile(metric("ttftMs"), 0.5),
    firstTokenP95Ms: percentile(metric("ttftMs"), 0.95),
    cacheHitTtftP50Ms: percentile(cacheHitMetric("ttftMs"), 0.5),
    cacheHitTtftP95Ms: percentile(cacheHitMetric("ttftMs"), 0.95),
    cacheHitFullP95Ms: percentile(cacheHitMetric("fullMs"), 0.95),
    fullMeanMs: average(metric("fullMs")),
    fullP50Ms: percentile(metric("fullMs"), 0.5),
    fullP95Ms: percentile(metric("fullMs"), 0.95),
    totalP50Ms: percentile(metric("fullMs"), 0.5),
    totalP95Ms: percentile(metric("fullMs"), 0.95),
    timing: timingSummary,
  };
}

export async function evaluateQuestionSet(config, questions, context = {}) {
  const results = [];
  const sessions = [];
  const runs = Number.isFinite(config.runs) && config.runs > 0 ? config.runs : 1;

  for (let run = 1; run <= runs; run += 1) {
    const runLabel = context.runLabel ?? `${context.variant ?? config.protocol}-run-${run}`;
    const session = config.createSession
      ? await startVisitorSession(config, `${runLabel}-${run}`)
      : null;
    if (session) sessions.push(session.public);

    for (const item of questions) {
      const result = await evaluateQuestion(config, item, {
        ...context,
        runLabel,
        session,
      });
      results.push(result);
      config.onProgress?.(result);
      if (config.delayMs > 0) await sleep(config.delayMs);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    meta: {
      endpoint: config.endpoint,
      organizationFingerprint: fingerprint(config.orgId),
      protocol: config.protocol,
      condition: context.condition ?? "unspecified",
      variant: context.variant ?? null,
      questionCount: questions.length,
      runs,
      delayMs: config.delayMs ?? 0,
      sessionMode: Boolean(config.createSession),
      runFingerprint: config.runFingerprint ?? null,
    },
    summary: summarizeResults(results, sessions),
    sessions,
    results,
  };
}

function markdownCell(value) {
  if (value === null || value === undefined) return "—";
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function renderEvaluationMarkdown(evaluation, title = "SnapBot chat evaluation") {
  const { summary, meta } = evaluation;
  const lines = [
    `# ${title}`,
    "",
    `Generated: ${evaluation.generatedAt}`,
    "",
    `Endpoint: \`${meta.endpoint}\`  `,
    `Protocol: \`${meta.protocol}\`  `,
    `Condition: \`${meta.condition}\`  `,
    `Organization fingerprint: \`${meta.organizationFingerprint}\``,
    "",
    "| Metric | Value |",
    "|---|---:|",
    `| Turns | ${summary.turns} |`,
    `| Successful | ${summary.successful} |`,
    `| Failures | ${summary.failures} |`,
    `| Service unavailable | ${summary.serviceUnavailable} |`,
    `| TTFB p50 / p95 | ${markdownCell(summary.ttfbP50Ms)} / ${markdownCell(summary.ttfbP95Ms)} ms |`,
    `| First visible text p50 / p95 | ${markdownCell(summary.ttftP50Ms)} / ${markdownCell(summary.ttftP95Ms)} ms |`,
    `| Complete p50 / p95 | ${markdownCell(summary.fullP50Ms)} / ${markdownCell(summary.fullP95Ms)} ms |`,
    `| Cache hit / miss / skip / unknown | ${summary.cacheObserved.hit} / ${summary.cacheObserved.miss} / ${summary.cacheObserved.skip} / ${summary.cacheObserved.unknown} |`,
    "",
    "## Failures",
    "",
  ];
  const failures = evaluation.results.filter((result) => result.failure);
  if (!failures.length) {
    lines.push("None.");
  } else {
    lines.push("| Run | Question | Failure |", "|---|---|---|");
    for (const result of failures) {
      lines.push(
        `| ${markdownCell(result.run)} | ${markdownCell(result.question)} | ${markdownCell(result.failure)} |`
      );
    }
  }
  lines.push("");
  return lines.join("\n");
}

export async function writeJson(filePath, value) {
  await mkdir(dirname(resolve(filePath)), { recursive: true });
  await writeFile(resolve(filePath), `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function writeMarkdown(filePath, value) {
  await mkdir(dirname(resolve(filePath)), { recursive: true });
  await writeFile(resolve(filePath), value.endsWith("\n") ? value : `${value}\n`, "utf8");
}
