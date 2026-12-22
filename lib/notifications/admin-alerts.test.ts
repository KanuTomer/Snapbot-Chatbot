import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { buildAdminAlertHtml, mergeRecipients } from "@/lib/notifications/admin-alerts";

describe("buildAdminAlertHtml", () => {
  it("escapes values and adds who made the change", () => {
    const html = buildAdminAlertHtml(
      {
        title: "Default chat model changed",
        details: [["New model", "<b>gemini</b>"]],
        actor: "admin@example.com",
      },
      new Date("2026-11-10T05:00:00.000Z")
    );

    expect(html).toContain("&lt;b&gt;gemini&lt;/b&gt;");
    expect(html).not.toContain("<b>gemini</b>");
    expect(html).toContain("Changed by");
    expect(html).toContain("admin@example.com");
  });

  it("shows the time in IST", () => {
    const html = buildAdminAlertHtml({ title: "Maintenance mode turned on" }, new Date("2026-11-10T05:00:00.000Z"));
    expect(html).toMatch(/10:30\s*am IST/i);
  });
});

describe("mergeRecipients", () => {
  it("adds the support email once, ignoring case and blanks", () => {
    expect(
      mergeRecipients(["admin@example.com", "Support@Example.com"], ["support@example.com", null, " "])
    ).toEqual(["admin@example.com", "Support@Example.com"]);
  });

  it("keeps the support email when there are no admins", () => {
    expect(mergeRecipients([], ["team@example.com"])).toEqual(["team@example.com"]);
  });
});
