import { describe, expect, it } from "vitest";

import { extractLeadEntities } from "@/lib/qualification/extract";

describe("current-chat lead extraction", () => {
  it("captures a company and planned hiring volume without absorbing the rest of the sentence", () => {
    const result = extractLeadEntities(
      "Our company is Blue Lantern Labs and we are planning 500 hires."
    );

    expect(result.byField.company?.value).toBe("Blue Lantern Labs");
    expect(result.byField.team_size?.value).toBe("500");
  });

  it("gives an explicit hiring correction precedence over the earlier value", () => {
    const result = extractLeadEntities(
      "Correction: it is 50, not 500. What is my hiring volume?"
    );

    expect(result.byField.team_size?.value).toBe("50");
    expect(result.byField.team_size?.confidence).toBeGreaterThan(0.9);
  });
});
