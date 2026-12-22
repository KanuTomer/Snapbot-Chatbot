import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  faqSet: { id: "set-1" } as { id: string } | null,
  faqs: [] as Array<{ question: string; answer: string }>,
  faqLimit: 0,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from(table: string) {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit(count: number) {
          if (table === "faqs") mocks.faqLimit = count;
          return query;
        },
        maybeSingle: async () => ({ data: mocks.faqSet, error: null }),
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: mocks.faqs.slice(0, mocks.faqLimit), error: null }).then(resolve),
      };
      return query;
    },
  }),
}));

import { getSuggestedFaqAnswer } from "@/lib/faqs/suggested-answer";

beforeEach(() => {
  mocks.faqSet = { id: "set-1" };
  mocks.faqs = [
    { question: "Where is your showroom?", answer: "In Riverside." },
    { question: "Do you deliver?", answer: "Yes, across Mumbai." },
    { question: "What are your hours?", answer: "10am to 7pm." },
    { question: "Do you take exchanges?", answer: "Yes." },
  ];
});

describe("getSuggestedFaqAnswer", () => {
  it("returns the stored answer for one of the chips", async () => {
    expect(await getSuggestedFaqAnswer("org-1", " Do you deliver? ")).toBe("Yes, across Mumbai.");
  });

  it("ignores FAQs beyond the three chips", async () => {
    expect(await getSuggestedFaqAnswer("org-1", "Do you take exchanges?")).toBeNull();
  });

  it("returns null without a published set", async () => {
    mocks.faqSet = null;
    expect(await getSuggestedFaqAnswer("org-1", "Do you deliver?")).toBeNull();
  });
});
