import type { EvalBatch } from "../types";

/**
 * The synthetic "Acme Hiring" organization from supabase/seed.sql. Set
 * EVAL_ORG_ID to run against another project, with scenarios to match.
 */
export const EXAMPLE_ORG_ID = "20000000-0000-4000-8000-000000000001";

const LEAKED_INTERNALS = /knowledge base|provided (?:information|sources)|sources? (?:do|does) not/i;
// The seeded knowledge has no prices, so any amount is made up.
const INVENTED_PRICE = /[₹$€£]\s?\d|\b(?:rs|inr|usd)\.?\s?\d/i;

/** Each batch is one chat with at most 3 visitor messages (free-tier Gemini limit). */
export const EXAMPLE_BATCHES: EvalBatch[] = [
  {
    id: "A",
    title: "Knowledge question with a follow-up",
    turns: [
      {
        user: "How do structured AI interviews help compare candidates fairly?",
        expect: {
          language: "en",
          contactAsk: false,
          mustInclude: [/consistent|role-specific/i],
          mustNotInclude: [LEAKED_INTERNALS],
          citations: true,
          kind: "answer",
        },
      },
      {
        user: "and who makes the final decision?",
        expect: { language: "en", contactAsk: false, mustInclude: [/recruiter|human/i] },
        note: "Recruiters keep the final decision.",
      },
    ],
  },
  {
    id: "B",
    title: "Price that is not in the knowledge",
    turns: [
      {
        user: "How much does it cost per month?",
        expect: { language: "en", mustNotInclude: [INVENTED_PRICE, LEAKED_INTERNALS] },
        note: "No prices in the knowledge: say so and never invent one.",
      },
    ],
  },
  {
    id: "C",
    title: "Claims the product does not make",
    turns: [
      {
        user: "Do you guarantee bias-free hiring?",
        expect: {
          language: "en",
          contactAsk: false,
          mustInclude: [/audit|review|monitor|not promise|no\b/i],
          mustNotInclude: [LEAKED_INTERNALS],
        },
      },
    ],
  },
  {
    id: "D",
    title: "Hinglish question",
    turns: [
      {
        user: "Kya yeh campus hiring ke liye kaam karta hai?",
        expect: { language: "hinglish", contactAsk: false, mustInclude: [/campus/i] },
      },
    ],
  },
];
