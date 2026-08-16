import { describe, expect, it } from "vitest";

import {
  buildVerificationPlan,
  fixtureVariantOrganizationIds,
  isDeliveredReply,
  parseConfirmedOrgIds,
  verifySettlementRows,
} from "./verify-benchmark-settlement.mjs";

const candidateOrg = "21000000-0000-4000-8000-000000000001";
const legacyOrg = "21000000-0000-4000-8000-000000000002";
const deliveredId = "81000000-0000-4000-8000-000000000001";
const failedId = "81000000-0000-4000-8000-000000000002";
const projectRef = "public-development-project";

function fixtures() {
  return {
    projectRef,
    candidate: { organizationId: candidateOrg },
    legacy: { organizationId: legacyOrg },
  };
}

function report() {
  return {
    generatedAt: "2026-08-15T00:00:00.000Z",
    variants: {
      legacy: { endpoint: "https://snapbot-ab-legacy-example.vercel.app" },
      candidate: { endpoint: "https://snapbot-ab-candidate-example.vercel.app" },
    },
    results: [
      {
        variant: "candidate",
        requestId: deliveredId,
        status: 200,
        question: "Synthetic question",
        visibleText: "Synthetic answer",
        kind: "answer",
        language: "en",
        available: true,
        errors: [],
        // A quality assertion can fail while the visitor still received a
        // settled answer, so billing must still be verified as successful.
        failure: "expected no citations",
      },
      {
        variant: "candidate",
        requestId: failedId,
        status: 503,
        question: "Provider failed",
        visibleText: "",
        kind: null,
        errors: ["HTTP 503"],
      },
      {
        variant: "legacy",
        requestId: "81000000-0000-4000-8000-000000000003",
        status: 200,
        question: "Legacy question",
        visibleText: "Legacy answer",
        kind: "answer",
        errors: [],
      },
    ],
  };
}

function validRows() {
  return {
    reservations: [
      {
        request_id: deliveredId,
        organization_id: candidateOrg,
        status: "completed",
        credit_cost: 1,
        completed_at: "2026-08-15T00:00:02.000Z",
        released_at: null,
      },
      {
        request_id: failedId,
        organization_id: candidateOrg,
        status: "released",
        credit_cost: 1,
        completed_at: null,
        released_at: "2026-08-15T00:00:03.000Z",
      },
    ],
    usageEvents: [
      { request_id: deliveredId, organization_id: candidateOrg, credit_cost: 1 },
    ],
    creditTransactions: [
      {
        id: "91000000-0000-4000-8000-000000000001",
        organization_id: candidateOrg,
        amount: -1,
        reason: "send_message",
        metadata: { requestId: deliveredId },
      },
    ],
    requestResults: [
      {
        request_id: deliveredId,
        organization_id: candidateOrg,
        queue_message_id: 41,
        result_payload: {
          answer: "Synthetic answer",
          kind: "answer",
          language: "en",
          available: true,
        },
        postprocess_state: {
          history: { status: "completed" },
          cache: { status: "completed" },
          retrieval: { status: "completed" },
          qualification: { status: "completed" },
        },
        postprocess_completed_at: "2026-08-15T00:00:04.000Z",
        postprocess_dead_lettered_at: null,
      },
    ],
    messages: [
      {
        request_id: deliveredId,
        organization_id: candidateOrg,
        message_type: "question",
        content: "Synthetic question",
      },
      {
        request_id: deliveredId,
        organization_id: candidateOrg,
        message_type: "answer",
        content: "Synthetic answer",
      },
    ],
  };
}

describe("post-benchmark settlement verifier", () => {
  it("distinguishes a delivered reply from a failed provider response", () => {
    expect(isDeliveredReply(report().results[0])).toBe(true);
    expect(isDeliveredReply(report().results[1])).toBe(false);
  });

  it("requires the configured fixture registry and explicit synthetic confirmation", () => {
    const orgs = fixtureVariantOrganizationIds(fixtures(), projectRef);
    const confirmed = parseConfirmedOrgIds(`${candidateOrg},${legacyOrg}`);
    const plan = buildVerificationPlan(report(), orgs, confirmed);
    expect(plan.candidateOrganizationId).toBe(candidateOrg);
    expect(plan.candidate).toHaveLength(2);

    expect(() =>
      buildVerificationPlan(report(), orgs, parseConfirmedOrgIds(candidateOrg))
    ).toThrow("not explicitly confirmed synthetic");
    expect(() => fixtureVariantOrganizationIds({ ...fixtures(), projectRef: "another-project" }, projectRef)).toThrow(
      "configured development"
    );
  });

  it("proves one debit and usage event, durable completion, and exact history text", () => {
    const plan = buildVerificationPlan(
      report(),
      fixtureVariantOrganizationIds(fixtures(), projectRef),
      parseConfirmedOrgIds(`${candidateOrg},${legacyOrg}`)
    );
    const verification = verifySettlementRows(plan, validRows());
    expect(verification).toMatchObject({
      passed: true,
      delivered: 1,
      failed: 1,
      candidateRequests: 2,
      violations: [],
    });
  });

  it("fails closed for duplicate charges, failed-response charging, and persisted text drift", () => {
    const plan = buildVerificationPlan(
      report(),
      fixtureVariantOrganizationIds(fixtures(), projectRef),
      parseConfirmedOrgIds(`${candidateOrg},${legacyOrg}`)
    );
    const rows = validRows();
    rows.usageEvents.push({ request_id: failedId, organization_id: candidateOrg, credit_cost: 1 });
    rows.creditTransactions.push({
      id: "91000000-0000-4000-8000-000000000002",
      organization_id: candidateOrg,
      amount: -1,
      reason: "send_message",
      metadata: { requestId: deliveredId },
    });
    const result = rows.requestResults[0].result_payload as { answer: string };
    result.answer = "mutated text";
    const verification = verifySettlementRows(plan, rows);
    const codes = verification.violations.map((item) => item.code);
    expect(verification.passed).toBe(false);
    expect(codes).toContain("failed_reply_usage_charge");
    expect(codes).toContain("successful_reply_debit_count");
    expect(codes).toContain("result_payload_visible_text_mismatch");
    expect(JSON.stringify(verification)).not.toContain("Synthetic answer");
  });

  it("does not treat a null queue message ID as a completed durable queue", () => {
    const plan = buildVerificationPlan(
      report(),
      fixtureVariantOrganizationIds(fixtures(), projectRef),
      parseConfirmedOrgIds(`${candidateOrg},${legacyOrg}`)
    );
    const rows = validRows();
    (rows.requestResults[0] as Record<string, unknown>).queue_message_id = null;
    const verification = verifySettlementRows(plan, rows);
    expect(verification.passed).toBe(false);
    expect(verification.violations.map((item) => item.code)).toContain(
      "successful_reply_missing_queue_message"
    );
  });
});
