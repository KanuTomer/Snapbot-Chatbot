import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";

/**
 * Read-only verifier for the secure candidate's benchmark request IDs.
 *
 * The legacy control intentionally predates reservation-based billing, so it
 * cannot be correlated to a request-level debit after the fact. This tool
 * therefore proves the candidate's durable security invariants without
 * pretending that the legacy control has the new accounting design.
 */

const DURABLE_VARIANT = "candidate";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POSTPROCESS_STAGES = ["history", "cache", "retrieval", "qualification"];
const BATCH_SIZE = 80;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function required(value, name) {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized) throw new Error(`${name} is required`);
  return normalized;
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function safeNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function chunks(values, size = BATCH_SIZE) {
  const output = [];
  for (let index = 0; index < values.length; index += size) {
    output.push(values.slice(index, index + size));
  }
  return output;
}

function mapRows(rows, key) {
  const map = new Map();
  for (const row of rows ?? []) {
    const value = row?.[key];
    if (typeof value !== "string" || !value) continue;
    const current = map.get(value) ?? [];
    current.push(row);
    map.set(value, current);
  }
  return map;
}

function asObject(value) {
  return isPlainObject(value) ? value : {};
}

function debitRequestId(row) {
  const metadata = asObject(row?.metadata);
  return typeof metadata.requestId === "string" ? metadata.requestId : null;
}

function normalizeErrors(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

/**
 * A quality expectation failure is deliberately not counted as a failed
 * provider reply here: a visitor still received an answer and it must be
 * settled exactly once. Transport/provider/stream failures are not replies
 * and must have no durable usage charge.
 */
export function isDeliveredReply(result) {
  if (!isPlainObject(result)) return false;
  const status = safeNumber(result.status);
  if (status === null || status < 200 || status >= 300) return false;
  if (typeof result.visibleText !== "string" || !result.visibleText.trim()) return false;
  if (typeof result.kind !== "string" || !result.kind.trim()) return false;
  if (result.kind === "service_unavailable") return false;
  return normalizeErrors(result.errors).length === 0;
}

export function parseConfirmedOrgIds(value) {
  const ids = new Set(
    String(value ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );
  if (ids.size === 0) {
    throw new Error(
      "SNAPBOT_POST_BENCHMARK_CONFIRM_SYNTHETIC_ORG_IDS must explicitly list the synthetic organizations"
    );
  }
  for (const id of ids) {
    if (!UUID_RE.test(id)) throw new Error("Synthetic organization confirmation contains an invalid UUID");
  }
  return ids;
}

export function fixtureVariantOrganizationIds(fixtures, expectedProjectRef) {
  if (!isPlainObject(fixtures)) throw new Error("Synthetic fixture registry must be a JSON object");
  if (fixtures.projectRef !== required(expectedProjectRef, "Expected Supabase project reference")) {
    throw new Error("Synthetic fixture registry is not for the configured development project");
  }
  const result = {};
  for (const variant of ["legacy", "candidate"]) {
    const organizationId = fixtures?.[variant]?.organizationId;
    if (typeof organizationId !== "string" || !UUID_RE.test(organizationId)) {
      throw new Error(`Synthetic fixture registry has no valid ${variant} organization ID`);
    }
    result[variant] = organizationId;
  }
  return result;
}

function parseAllowedPreviewHosts(value) {
  const hosts = new Set(
    String(value ?? "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean)
  );
  if (hosts.size === 0) {
    throw new Error("SNAPBOT_BENCH_ALLOWED_HOSTS must list the isolated preview hosts");
  }
  return hosts;
}

function assertSafeReportEndpoint(endpoint, variant, allowedHosts) {
  const url = new URL(required(endpoint, `${variant} preview URL`));
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:") {
    throw new Error(`${variant} report endpoint must use HTTPS`);
  }
  if (allowedHosts && !allowedHosts.has(host)) {
    throw new Error(`Benchmark report ${variant} endpoint is not an approved isolated preview host`);
  }
}

/**
 * Validate the artifact before any database query. The result maps only the
 * candidate's request IDs to its known synthetic organization; it never
 * derives a database target from a value sent by a browser result.
 */
export function buildVerificationPlan(report, expectedOrgByVariant, confirmedOrgIds, allowedHosts) {
  if (!isPlainObject(report) || !Array.isArray(report.results)) {
    throw new Error("Benchmark report must contain a results array");
  }
  if (!isPlainObject(report.variants)) {
    throw new Error("Benchmark report must contain a variants object");
  }

  for (const variant of ["legacy", DURABLE_VARIANT]) {
    assertSafeReportEndpoint(report.variants?.[variant]?.endpoint, variant, allowedHosts);
    const organizationId = expectedOrgByVariant?.[variant];
    if (!UUID_RE.test(organizationId ?? "")) {
      throw new Error(`No known synthetic organization is configured for ${variant}`);
    }
    if (!confirmedOrgIds.has(organizationId)) {
      throw new Error(
        `Refusing to inspect ${variant}: its organization is not explicitly confirmed synthetic`
      );
    }
  }

  const candidate = [];
  const invalidRequestIds = [];
  const unsupportedVariants = [];
  const duplicateRequestIds = [];
  const byRequestId = new Map();

  for (const [index, item] of report.results.entries()) {
    if (!isPlainObject(item)) {
      throw new Error(`Benchmark result ${index + 1} is not an object`);
    }
    const variant = item.variant;
    if (variant !== "legacy" && variant !== DURABLE_VARIANT) {
      unsupportedVariants.push({ index: index + 1, variant: typeof variant === "string" ? variant : null });
      continue;
    }
    if (variant !== DURABLE_VARIANT) continue;
    if (typeof item.requestId !== "string" || !UUID_RE.test(item.requestId)) {
      invalidRequestIds.push({ index: index + 1 });
      continue;
    }
    if (byRequestId.has(item.requestId)) {
      duplicateRequestIds.push(item.requestId);
      continue;
    }
    const record = {
      requestId: item.requestId,
      question: typeof item.question === "string" ? item.question : "",
      visibleText: typeof item.visibleText === "string" ? item.visibleText : "",
      kind: typeof item.kind === "string" ? item.kind : null,
      language: typeof item.language === "string" ? item.language : null,
      available: typeof item.available === "boolean" ? item.available : null,
      delivered: isDeliveredReply(item),
      reportIndex: index + 1,
    };
    byRequestId.set(record.requestId, record);
    candidate.push(record);
  }

  if (unsupportedVariants.length > 0) {
    throw new Error("Benchmark report includes an unsupported variant; refusing database verification");
  }
  if (candidate.length === 0) {
    throw new Error("Benchmark report contains no candidate request IDs to verify");
  }

  return {
    candidate,
    candidateOrganizationId: expectedOrgByVariant[DURABLE_VARIANT],
    invalidRequestIds,
    duplicateRequestIds,
  };
}

function violation(violations, code, requestId, detail = undefined) {
  const item = { code, ...(requestId ? { requestId } : {}) };
  if (detail && isPlainObject(detail)) Object.assign(item, detail);
  violations.push(item);
}

function statusOfStage(result, stage) {
  const state = asObject(result?.postprocess_state);
  return asObject(state[stage]).status;
}

function resultPayload(result) {
  return asObject(result?.result_payload);
}

/**
 * Pure validation, kept independent from Supabase so tests can cover every
 * accounting branch without creating or mutating cloud data.
 */
export function verifySettlementRows(plan, rows) {
  const reservations = mapRows(rows.reservations ?? [], "request_id");
  const usageEvents = mapRows(rows.usageEvents ?? [], "request_id");
  const requestResults = mapRows(rows.requestResults ?? [], "request_id");
  const messages = mapRows(rows.messages ?? [], "request_id");
  const debitRows = new Map();
  for (const row of rows.creditTransactions ?? []) {
    const requestId = debitRequestId(row);
    if (!requestId) continue;
    const current = debitRows.get(requestId) ?? [];
    current.push(row);
    debitRows.set(requestId, current);
  }

  const violations = [];
  for (const malformed of plan.invalidRequestIds ?? []) {
    violation(violations, "unverifiable_candidate_request_id", null, malformed);
  }
  for (const requestId of plan.duplicateRequestIds ?? []) {
    violation(violations, "duplicate_candidate_request_id_in_report", requestId);
  }

  let delivered = 0;
  let failed = 0;
  for (const expected of plan.candidate) {
    const requestId = expected.requestId;
    const reservationRows = reservations.get(requestId) ?? [];
    const usageRows = usageEvents.get(requestId) ?? [];
    const resultRows = requestResults.get(requestId) ?? [];
    const messageRows = messages.get(requestId) ?? [];
    const debitForRequest = debitRows.get(requestId) ?? [];

    if (expected.delivered) {
      delivered += 1;
      if (reservationRows.length !== 1) {
        violation(violations, "successful_reply_reservation_count", requestId, {
          actual: reservationRows.length,
          expected: 1,
        });
        continue;
      }
      const reservation = reservationRows[0];
      if (reservation.organization_id !== plan.candidateOrganizationId) {
        violation(violations, "reservation_cross_organization", requestId);
      }
      if (reservation.status !== "completed" || !reservation.completed_at || reservation.released_at) {
        violation(violations, "successful_reply_not_completed", requestId, {
          status: reservation.status ?? null,
        });
      }
      if (usageRows.length !== 1) {
        violation(violations, "successful_reply_usage_count", requestId, {
          actual: usageRows.length,
          expected: 1,
        });
      } else {
        if (usageRows[0].organization_id !== plan.candidateOrganizationId) {
          violation(violations, "usage_cross_organization", requestId);
        }
        const usageCreditCost = safeNumber(usageRows[0].credit_cost);
        const reservationCreditCost = safeNumber(reservation.credit_cost);
        if (
          usageCreditCost === null ||
          reservationCreditCost === null ||
          Math.abs(usageCreditCost - reservationCreditCost) > 0.000001
        ) {
          violation(violations, "successful_reply_usage_amount", requestId);
        }
      }
      if (debitForRequest.length !== 1) {
        violation(violations, "successful_reply_debit_count", requestId, {
          actual: debitForRequest.length,
          expected: 1,
        });
      } else {
        const debit = debitForRequest[0];
        if (debit.organization_id !== plan.candidateOrganizationId) {
          violation(violations, "debit_cross_organization", requestId);
        }
        const expectedDebit = safeNumber(reservation.credit_cost);
        const actualDebit = safeNumber(debit.amount);
        if (
          expectedDebit === null ||
          actualDebit === null ||
          Math.abs(actualDebit + expectedDebit) > 0.000001
        ) {
          violation(violations, "successful_reply_debit_amount", requestId);
        }
      }
      if (resultRows.length !== 1) {
        violation(violations, "successful_reply_result_count", requestId, {
          actual: resultRows.length,
          expected: 1,
        });
        continue;
      }

      const result = resultRows[0];
      if (result.organization_id !== plan.candidateOrganizationId) {
        violation(violations, "result_cross_organization", requestId);
      }
      const queueMessageId = safeNumber(result.queue_message_id);
      if (queueMessageId === null || queueMessageId <= 0) {
        violation(violations, "successful_reply_missing_queue_message", requestId);
      }
      if (!result.postprocess_completed_at || result.postprocess_dead_lettered_at) {
        violation(violations, "successful_reply_queue_not_drained", requestId);
      }
      for (const stage of POSTPROCESS_STAGES) {
        if (statusOfStage(result, stage) !== "completed") {
          violation(violations, "postprocess_stage_not_completed", requestId, { stage });
        }
      }

      const stored = resultPayload(result);
      if (stored.answer !== expected.visibleText) {
        violation(violations, "result_payload_visible_text_mismatch", requestId, {
          visibleTextSha256: sha256(expected.visibleText),
          storedTextSha256: sha256(typeof stored.answer === "string" ? stored.answer : ""),
        });
      }
      if (expected.kind && stored.kind !== expected.kind) {
        violation(violations, "result_payload_kind_mismatch", requestId);
      }
      if (expected.language && stored.language !== expected.language) {
        violation(violations, "result_payload_language_mismatch", requestId);
      }
      if (expected.available !== null && stored.available !== expected.available) {
        violation(violations, "result_payload_availability_mismatch", requestId);
      }

      const questionMessages = messageRows.filter((row) => row.message_type === "question");
      const answerMessages = messageRows.filter((row) => row.message_type === "answer");
      if (questionMessages.length !== 1 || answerMessages.length !== 1 || messageRows.length !== 2) {
        violation(violations, "successful_reply_history_message_count", requestId, {
          actual: messageRows.length,
          expected: 2,
        });
      } else {
        const question = questionMessages[0];
        const answer = answerMessages[0];
        if (
          question.organization_id !== plan.candidateOrganizationId ||
          answer.organization_id !== plan.candidateOrganizationId
        ) {
          violation(violations, "history_cross_organization", requestId);
        }
        if (question.content !== expected.question) {
          violation(violations, "history_question_mismatch", requestId, {
            expectedQuestionSha256: sha256(expected.question),
            storedQuestionSha256: sha256(typeof question.content === "string" ? question.content : ""),
          });
        }
        if (answer.content !== expected.visibleText) {
          violation(violations, "history_visible_text_mismatch", requestId, {
            visibleTextSha256: sha256(expected.visibleText),
            storedTextSha256: sha256(typeof answer.content === "string" ? answer.content : ""),
          });
        }
      }
    } else {
      failed += 1;
      if (usageRows.length !== 0) {
        violation(violations, "failed_reply_usage_charge", requestId, { actual: usageRows.length });
      }
      if (debitForRequest.length !== 0) {
        violation(violations, "failed_reply_debit_charge", requestId, { actual: debitForRequest.length });
      }
      if (resultRows.length !== 0) {
        violation(violations, "failed_reply_has_postprocess_result", requestId, {
          actual: resultRows.length,
        });
      }
      if (messageRows.length !== 0) {
        violation(violations, "failed_reply_has_history", requestId, { actual: messageRows.length });
      }
      if (reservationRows.length > 1) {
        violation(violations, "failed_reply_reservation_count", requestId, {
          actual: reservationRows.length,
          expected: "0 or 1 released/expired",
        });
      } else if (reservationRows.length === 1) {
        const reservation = reservationRows[0];
        if (reservation.organization_id !== plan.candidateOrganizationId) {
          violation(violations, "failed_reservation_cross_organization", requestId);
        }
        if (!['released', 'expired'].includes(reservation.status)) {
          violation(violations, "failed_reply_reservation_not_released", requestId, {
            status: reservation.status ?? null,
          });
        }
      }
    }
  }

  return {
    passed: violations.length === 0,
    delivered,
    failed,
    candidateRequests: plan.candidate.length,
    violations,
  };
}

async function readRowsByRequestId(client, table, columns, requestIds) {
  const all = [];
  for (const group of chunks(requestIds)) {
    const { data, error } = await client.from(table).select(columns).in("request_id", group);
    if (error) throw new Error(`${table} read failed: ${error.code ?? "error"} ${error.message}`);
    all.push(...(data ?? []));
  }
  return all;
}

async function readDebitRows(client, organizationId, requestIds) {
  // The request ID lives inside immutable audit metadata. Restrict the remote
  // query to the explicitly confirmed synthetic organization, then select only
  // matching request IDs locally. This avoids relying on a database-specific
  // JSON-path URL expression and never reads another organization.
  const pageSize = 1000;
  const matching = new Set(requestIds);
  const output = [];
  for (let start = 0; start < 20_000; start += pageSize) {
    const { data, error } = await client
      .from("credit_transactions")
      .select("id,organization_id,amount,reason,metadata")
      .eq("organization_id", organizationId)
      .eq("reason", "send_message")
      .range(start, start + pageSize - 1);
    if (error) {
      throw new Error(`credit_transactions read failed: ${error.code ?? "error"} ${error.message}`);
    }
    const rows = data ?? [];
    for (const row of rows) {
      if (matching.has(debitRequestId(row))) output.push(row);
    }
    if (rows.length < pageSize) break;
    if (start + pageSize >= 20_000) {
      throw new Error("Synthetic credit transaction scope exceeded 20,000 rows; refusing incomplete audit");
    }
  }
  return output;
}

async function loadSettlementRows(client, plan) {
  const requestIds = plan.candidate.map((record) => record.requestId);
  const [reservations, usageEvents, requestResults, messages, creditTransactions] = await Promise.all([
    readRowsByRequestId(
      client,
      "chat_request_reservations",
      "request_id,organization_id,status,credit_cost,completed_at,released_at,release_reason",
      requestIds
    ),
    readRowsByRequestId(
      client,
      "chat_usage_events",
      "request_id,organization_id,credit_cost",
      requestIds
    ),
    readRowsByRequestId(
      client,
      "chat_request_results",
      "request_id,organization_id,queue_message_id,result_payload,postprocess_state,postprocess_completed_at,postprocess_dead_lettered_at,postprocess_dead_letter_reason,postprocess_attempts,postprocess_last_error_class",
      requestIds
    ),
    readRowsByRequestId(
      client,
      "chat_messages",
      "request_id,organization_id,message_type,content",
      requestIds
    ),
    readDebitRows(client, plan.candidateOrganizationId, requestIds),
  ]);
  return { reservations, usageEvents, requestResults, messages, creditTransactions };
}

function loadLocalEnv() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const source = readFileSync(envPath, "utf8");
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${label} could not be parsed: ${error instanceof Error ? error.message : "invalid JSON"}`);
  }
}

function databaseConfig(expectedProjectRef) {
  const url = required(
    process.env.SNAPBOT_POST_BENCHMARK_SUPABASE_URL ??
      process.env.SNAPBOT_BENCH_SUPABASE_URL ??
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    "Supabase URL"
  );
  const serviceRoleKey = required(
    process.env.SNAPBOT_POST_BENCHMARK_SUPABASE_SERVICE_ROLE_KEY ??
      process.env.SNAPBOT_BENCH_SUPABASE_SERVICE_ROLE_KEY ??
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    "Supabase service-role key"
  );
  const hostname = new URL(url).hostname.toLowerCase();
  if (!hostname.startsWith(`${expectedProjectRef}.`)) {
    throw new Error("Refusing to inspect a Supabase project other than the explicitly configured development project");
  }
  return { url, serviceRoleKey };
}

export async function runSettlementVerification({ reportPath, fixturesPath, outputPath } = {}) {
  loadLocalEnv();
  const expectedProjectRef = required(
    process.env.SNAPBOT_POST_BENCHMARK_EXPECTED_PROJECT_REF ??
      process.env.SNAPBOT_BENCH_EXPECTED_PROJECT_REF,
    "Expected Supabase project reference"
  );
  const resolvedReportPath = resolve(
    reportPath ?? process.env.SNAPBOT_POST_BENCHMARK_REPORT ?? process.argv[2] ?? ""
  );
  if (!reportPath && !process.env.SNAPBOT_POST_BENCHMARK_REPORT && !process.argv[2]) {
    throw new Error(
      "Provide the final benchmark.raw.json path as the first argument or SNAPBOT_POST_BENCHMARK_REPORT"
    );
  }
  const resolvedFixturesPath = resolve(
    fixturesPath ?? process.env.SNAPBOT_POST_BENCHMARK_FIXTURES ?? ".benchmark/benchmark-fixtures.json"
  );
  const report = readJson(resolvedReportPath, "Benchmark report");
  const fixtures = readJson(resolvedFixturesPath, "Synthetic fixture registry");
  const expectedOrgByVariant = fixtureVariantOrganizationIds(fixtures, expectedProjectRef);
  const allowedHosts = parseAllowedPreviewHosts(process.env.SNAPBOT_BENCH_ALLOWED_HOSTS);
  const confirmed = parseConfirmedOrgIds(
    process.env.SNAPBOT_POST_BENCHMARK_CONFIRM_SYNTHETIC_ORG_IDS ??
      process.env.SNAPBOT_BENCH_CONFIRM_SYNTHETIC_ORG_IDS
  );
  const plan = buildVerificationPlan(report, expectedOrgByVariant, confirmed, allowedHosts);
  const { url, serviceRoleKey } = databaseConfig(expectedProjectRef);
  const client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const rows = await loadSettlementRows(client, plan);
  const verification = verifySettlementRows(plan, rows);
  const output = {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: {
      report: basename(resolvedReportPath),
      reportGeneratedAt: typeof report.generatedAt === "string" ? report.generatedAt : null,
      fixtures: basename(resolvedFixturesPath),
      projectRef: expectedProjectRef,
    },
    scope: {
      durableVariant: DURABLE_VARIANT,
      syntheticOrganizationId: plan.candidateOrganizationId,
      candidateRequestCount: plan.candidate.length,
      note:
        "Legacy is intentionally excluded because its immutable control architecture has no request-level reservation or debit identifier.",
    },
    verification,
  };

  const requestedOutput = outputPath ?? process.env.SNAPBOT_POST_BENCHMARK_OUTPUT;
  if (requestedOutput) {
    const resolvedOutput = resolve(requestedOutput);
    if (resolvedOutput === resolvedReportPath) {
      throw new Error("Refusing to overwrite the benchmark report with the settlement verification");
    }
    output.artifact = basename(resolvedOutput);
    writeFileSync(resolvedOutput, `${JSON.stringify(output, null, 2)}\n`, { flag: "wx" });
  }
  return output;
}

async function main() {
  const output = await runSettlementVerification();
  console.log(JSON.stringify(output, null, 2));
  if (!output.verification.passed) process.exitCode = 2;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // Neither configured credentials nor database payloads are rendered here.
    console.error(`Benchmark settlement verification failed: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  });
}
