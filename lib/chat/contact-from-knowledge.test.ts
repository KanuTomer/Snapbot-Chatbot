import { describe, expect, it } from "vitest";

import {
  extractContactFromMarkdown,
  hasAnyContact,
} from "@/lib/chat/contact-from-knowledge";

describe("extractContactFromMarkdown", () => {
  it("extracts email, toll-free, and mobile numbers", () => {
    const content = `
# Contact Us
Email: support@example.com or sales@example.com
Call us at 1800-123-4567 (toll-free)
Mobile: +91 98765 43210
Office: +91 11 4567 8901
    `;

    const result = extractContactFromMarkdown(content);

    expect(result.emails).toContain("support@example.com");
    expect(result.emails).toContain("sales@example.com");
    expect(result.tollFree.some((n) => n.includes("1800"))).toBe(true);
    expect(result.phones.length).toBeGreaterThan(0);
    expect(hasAnyContact(result)).toBe(true);
  });

  it("returns empty arrays when no contact info is present", () => {
    const result = extractContactFromMarkdown("Welcome to our product documentation.");
    expect(hasAnyContact(result)).toBe(false);
  });

  it("deduplicates repeated contact values", () => {
    const content =
      "Email support@example.com and again support@example.com. Phone 9876543210 or 9876543210.";
    const result = extractContactFromMarkdown(content);
    expect(result.emails).toEqual(["support@example.com"]);
  });
});
