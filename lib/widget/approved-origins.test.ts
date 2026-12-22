import { describe, expect, it } from "vitest";

import {
  filterSeenToApproved,
  normalizeApprovedWidgetOrigin,
  normalizeApprovedWidgetOrigins,
  approvedWidgetOriginMatches,
} from "@/lib/widget/approved-origins";

describe("approved widget origins", () => {
  it("accepts exact HTTPS origins, explicit wildcard hosts, and localhost HTTP", () => {
    expect(normalizeApprovedWidgetOrigin("https://Example.com")).toBe(
      "https://example.com"
    );
    expect(normalizeApprovedWidgetOrigin("https://*.example.com")).toBe(
      "https://*.example.com"
    );
    expect(normalizeApprovedWidgetOrigin("http://localhost:3000")).toBe(
      "http://localhost:3000"
    );
  });

  it("rejects insecure, broad, credentialed, and path-bearing values", () => {
    expect(normalizeApprovedWidgetOrigin("http://example.com")).toBeNull();
    expect(normalizeApprovedWidgetOrigin("https://*.*.com")).toBeNull();
    expect(normalizeApprovedWidgetOrigin("https://user@example.com")).toBeNull();
    expect(normalizeApprovedWidgetOrigin("https://example.com/path")).toBeNull();
  });

  it("normalizes, de-duplicates and drops invalid entries", () => {
    expect(
      normalizeApprovedWidgetOrigins([
        "https://example.com",
        "HTTPS://EXAMPLE.COM",
        "http://unsafe.example",
      ])
    ).toEqual(["https://example.com"]);
  });

  it("matches explicit wildcard subdomains without matching the apex", () => {
    expect(
      approvedWidgetOriginMatches(
        "https://shop.eu.example.com",
        "https://*.example.com"
      )
    ).toBe(true);
    expect(
      approvedWidgetOriginMatches(
        "https://example.com",
        "https://*.example.com"
      )
    ).toBe(false);
  });
});

describe("filterSeenToApproved", () => {
  const seen = [
    { origin: "https://shop.example.com" },
    { origin: "https://old-site.com" },
    { origin: "https://example.com" },
    { origin: "https://example.org" },
  ];

  it("keeps only origins that are still approved", () => {
    expect(filterSeenToApproved(seen, ["https://example.com"])).toEqual([
      { origin: "https://example.com" },
    ]);
  });

  it("lets a wildcard cover its subdomains but not the bare domain", () => {
    expect(filterSeenToApproved(seen, ["https://*.example.com"])).toEqual([
      { origin: "https://shop.example.com" },
    ]);
  });

  it("lists nothing when no address is approved", () => {
    expect(filterSeenToApproved(seen, [])).toEqual([]);
  });
});
