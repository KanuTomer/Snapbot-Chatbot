import { describe, expect, it } from "vitest";

import { fingerprint } from "./chat-benchmark-lib.mjs";
import {
  artifactValidationError,
  blockFileName,
  createBlockPlan,
} from "./benchmark-chat-architectures.mjs";

const variant = {
  name: "candidate",
  endpoint: "https://candidate.example.test",
  orgId: "21000000-0000-4000-8000-000000000001",
  protocol: "sse",
};
const questions = [
  { question: "What does the test product do?" },
  { question: "How do citations work?" },
];
const block = { ordinal: 3, variant: "candidate", condition: "cold", repetition: 1 };

function validArtifact(runFingerprint: string | null = "candidate-v1") {
  return {
    meta: {
      endpoint: variant.endpoint,
      organizationFingerprint: fingerprint(variant.orgId),
      protocol: variant.protocol,
      condition: block.condition,
      variant: block.variant,
      questionCount: questions.length,
      runs: 1,
      delayMs: 9000,
      sessionMode: true,
      runFingerprint,
    },
    sessions: [{ setupMs: 12 }],
    results: questions.map((question, index) => ({
      questionIndex: index + 1,
      question: question.question,
      variant: block.variant,
      condition: block.condition,
      repetition: block.repetition,
      protocol: variant.protocol,
      failure: null,
      expectationFailures: [],
    })),
  };
}

describe("benchmark architecture artifacts", () => {
  it("creates the alternating twelve-block plan with stable filenames", () => {
    const plan = createBlockPlan(3);
    expect(plan).toHaveLength(12);
    expect(plan.slice(0, 4).map(blockFileName)).toEqual([
      "01-legacy-cold-r1.json",
      "02-legacy-warm-r1.json",
      "03-candidate-cold-r1.json",
      "04-candidate-warm-r1.json",
    ]);
    expect(plan.slice(4, 8).map(blockFileName)).toEqual([
      "05-candidate-cold-r2.json",
      "06-candidate-warm-r2.json",
      "07-legacy-cold-r2.json",
      "08-legacy-warm-r2.json",
    ]);
  });

  it("accepts only a structurally identical successful artifact", () => {
    expect(
      artifactValidationError(validArtifact(), block, variant, questions, 9000, "candidate-v1")
    ).toBeNull();

    const altered = validArtifact();
    altered.results[1].question = "Different question";
    expect(
      artifactValidationError(altered, block, variant, questions, 9000, "candidate-v1")
    ).toContain("question 2 differs");
  });

  it("rejects a source-fingerprint mismatch so an older preview cannot be reused", () => {
    expect(
      artifactValidationError(validArtifact("candidate-v1"), block, variant, questions, 9000, "candidate-v2")
    ).toBe("run fingerprint differs from current deployment fingerprint");
  });
});
