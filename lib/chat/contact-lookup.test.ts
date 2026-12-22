import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pages: [] as Array<{ title: string | null; url: string; markdown_content: string | null }>,
  ranges: [] as Array<[number, number]>,
  failAt: null as number | null,
}));

// Serves `mocks.pages` one `.range()` at a time, like PostgREST.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const query = {
      select: () => query,
      eq: () => query,
      not: () => query,
      order: () => query,
      range: async (from: number, to: number) => {
        mocks.ranges.push([from, to]);
        if (mocks.failAt === from) return { data: null, error: { message: "boom" } };
        return { data: mocks.pages.slice(from, to + 1), error: null };
      },
    };
    return { from: () => query };
  },
}));

import { clearOrgContactCache, extractOrgContactInfo } from "@/lib/chat/contact-from-knowledge";

function page(n: number, markdown: string, url = `https://example.com/p${n}`) {
  return { title: `Page ${n}`, url, markdown_content: markdown };
}

beforeEach(() => {
  clearOrgContactCache();
  mocks.ranges = [];
  mocks.failAt = null;
  mocks.pages = [
    page(1, "Write to sales@example.com"),
    page(2, "Call 9876543210 or support@example.com", "https://example.com/contact-us"),
  ];
});

describe("extractOrgContactInfo", () => {
  it("lists contact pages first, as before", async () => {
    const lookup = await extractOrgContactInfo("org-1");

    expect(lookup.contact).toEqual({
      emails: ["support@example.com", "sales@example.com"],
      phones: ["9876543210"],
      tollFree: [],
    });
    expect(lookup).toMatchObject({ pagesScanned: 2, cached: false });
  });

  it("reuses the result for the same knowledge revision", async () => {
    await extractOrgContactInfo("org-1", { knowledgeRevision: 7 });
    const again = await extractOrgContactInfo("org-1", { knowledgeRevision: 7 });

    expect(again).toMatchObject({ pagesScanned: 0, cached: true });
    expect(again.contact.emails).toContain("support@example.com");
    expect(mocks.ranges).toHaveLength(1);
  });

  it("reads again after the knowledge changes", async () => {
    await extractOrgContactInfo("org-1", { knowledgeRevision: 7 });
    mocks.pages = [page(3, "New desk: desk@example.com")];

    const lookup = await extractOrgContactInfo("org-1", { knowledgeRevision: 8 });

    expect(lookup.cached).toBe(false);
    expect(lookup.contact.emails).toEqual(["desk@example.com"]);
  });

  it("never remembers a lookup without a revision", async () => {
    await extractOrgContactInfo("org-1");
    const again = await extractOrgContactInfo("org-1");

    expect(again.cached).toBe(false);
    expect(mocks.ranges).toHaveLength(2);
  });

  it("reads past the first batch so large orgs keep every page", async () => {
    mocks.pages = Array.from({ length: 450 }, (_, i) => page(i, "No contact here."));
    mocks.pages[420] = page(420, "Reach us at last@example.com");

    const lookup = await extractOrgContactInfo("org-1");

    expect(mocks.ranges).toEqual([[0, 199], [200, 399], [400, 599]]);
    expect(lookup.pagesScanned).toBe(450);
    expect(lookup.contact.emails).toEqual(["last@example.com"]);
  });

  it("returns no contacts on a failed read and doesn't remember it", async () => {
    mocks.failAt = 0;
    const failed = await extractOrgContactInfo("org-1", { knowledgeRevision: 7 });
    expect(failed.contact).toEqual({ emails: [], phones: [], tollFree: [] });

    mocks.failAt = null;
    const retried = await extractOrgContactInfo("org-1", { knowledgeRevision: 7 });
    expect(retried.cached).toBe(false);
    expect(retried.contact.emails).toContain("sales@example.com");
  });
});
