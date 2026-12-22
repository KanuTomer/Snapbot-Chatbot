import { describe, expect, it } from "vitest";

import {
  extractContactFromMarkdown,
  hasAnyContact,
  pickPrimaryContact,
} from "@/lib/chat/contact-from-knowledge";
import { getNoAnswerWithContact } from "@/lib/chat/language";

describe("pickPrimaryContact", () => {
  it("prefers a valid Indian mobile over stray digits and landlines", () => {
    expect(
      pickPrimaryContact({
        emails: ["enquiry@example.com"],
        phones: ["3500011222", "(044) 22223333", "9000012345"],
        tollFree: [],
      })
    ).toEqual({ kind: "phone", value: "+91 90000 12345" });
  });

  it("falls back to another number, then email, then nothing", () => {
    expect(
      pickPrimaryContact({ emails: [], phones: ["(044) 22223333"], tollFree: [] })
    ).toEqual({ kind: "phone", value: "(044) 22223333" });
    expect(
      pickPrimaryContact({ emails: ["sales@example.com"], phones: [], tollFree: [] })
    ).toEqual({ kind: "email", value: "sales@example.com" });
    expect(pickPrimaryContact({ emails: [], phones: [], tollFree: [] })).toBeNull();
  });

  it("points a visitor who declined calls to email when one is known", () => {
    const contact = { emails: ["sales@example.com"], phones: ["9000012345"], tollFree: [] };
    expect(pickPrimaryContact(contact, { preferEmail: true })).toEqual({
      kind: "email",
      value: "sales@example.com",
    });
    expect(
      pickPrimaryContact({ ...contact, emails: [] }, { preferEmail: true })
    ).toEqual({ kind: "phone", value: "+91 90000 12345" });
  });

  it("names the contact in the no-answer reply in each language", () => {
    const phone = { kind: "phone" as const, value: "+91 90000 12345" };
    expect(getNoAnswerWithContact("en", phone)).toBe(
      "I don't have that detail here, but our team can help — call +91 90000 12345."
    );
    expect(getNoAnswerWithContact("hinglish", phone)).toContain("+91 90000 12345 par call karein");
    expect(getNoAnswerWithContact("hi", phone)).toContain("+91 90000 12345 पर कॉल करें");
    expect(
      getNoAnswerWithContact("en", { kind: "email", value: "sales@example.com" })
    ).toContain("email sales@example.com");
  });
});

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

  it("ignores digits inside links and long IDs", () => {
    const result = extractContactFromMarkdown(
      '[Facebook](https://www.facebook.com/profile.php?id=100063500011222 "Acme Motors on Facebook")\n' +
        "Order ref 100063500011222. Call +91 900 001 2345."
    );
    expect(result.phones).toEqual(["+91 900 001 2345"]);
  });

  it("lists the same number once whatever its grouping or prefix", () => {
    const result = extractContactFromMarkdown(
      "Call +91 900 001 23 45 or +91 900 001 2345 or 9000012345. Toll free 1800 1234 567 / 1800-1234-567."
    );
    expect(result.phones).toEqual(["+91 900 001 23 45"]);
    expect(result.tollFree).toEqual(["1800 1234 567"]);
  });

  it("detects toll-free numbers grouped as 1800 XXXX XXX", () => {
    const result = extractContactFromMarkdown("Acme Motors: 1800 1234 567 (toll free)");
    expect(result.tollFree).toEqual(["1800 1234 567"]);
    expect(result.phones).toEqual([]);
  });

  it("rejects bare 10-digit runs that are not Indian mobiles but keeps STD landlines", () => {
    const result = extractContactFromMarkdown(
      "Batch 3500011222. Office (044) 22223333. Mobile 9000012345. Landline 022 2345 6789."
    );
    expect(result.phones).toEqual(["(044) 22223333", "9000012345", "022 2345 6789"]);
  });
});
