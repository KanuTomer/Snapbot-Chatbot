import { describe, expect, it } from "vitest";

import { parseUserAgent } from "@/lib/visitor-sessions/parse-ua";
import { parseUtmFromUrls } from "@/lib/visitor-sessions/utm";
import { isWidgetVisitorSessionsEnabled } from "@/lib/visitor-sessions/feature-flag";

describe("parseUserAgent", () => {
  it("detects chrome on windows desktop", () => {
    const result = parseUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    expect(result).toEqual({
      browser: "Chrome",
      os: "Windows",
      device: "desktop",
    });
  });

  it("detects safari on ios mobile", () => {
    const result = parseUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    );
    expect(result.browser).toBe("Safari");
    expect(result.os).toBe("iOS");
    expect(result.device).toBe("mobile");
  });

  it("handles empty ua", () => {
    expect(parseUserAgent("")).toEqual({
      browser: "Unknown",
      os: "Unknown",
      device: "desktop",
    });
  });
});

describe("parseUtmFromUrls", () => {
  it("reads utm params from landing page", () => {
    expect(
      parseUtmFromUrls(
        "https://example.com/?utm_source=google&utm_medium=cpc&utm_campaign=spring"
      )
    ).toEqual({
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "spring",
      utm_term: null,
      utm_content: null,
    });
  });

  it("falls back to current page when landing has no utm", () => {
    expect(
      parseUtmFromUrls(
        "https://example.com/",
        "https://example.com/pricing?utm_source=newsletter"
      )
    ).toMatchObject({ utm_source: "newsletter" });
  });
});

describe("isWidgetVisitorSessionsEnabled", () => {
  it("defaults to enabled", () => {
    const prev = process.env.ENABLE_WIDGET_VISITOR_SESSIONS;
    delete process.env.ENABLE_WIDGET_VISITOR_SESSIONS;
    expect(isWidgetVisitorSessionsEnabled()).toBe(true);
    if (prev !== undefined) {
      process.env.ENABLE_WIDGET_VISITOR_SESSIONS = prev;
    }
  });

  it("respects false flag", () => {
    const prev = process.env.ENABLE_WIDGET_VISITOR_SESSIONS;
    process.env.ENABLE_WIDGET_VISITOR_SESSIONS = "false";
    expect(isWidgetVisitorSessionsEnabled()).toBe(false);
    if (prev === undefined) {
      delete process.env.ENABLE_WIDGET_VISITOR_SESSIONS;
    } else {
      process.env.ENABLE_WIDGET_VISITOR_SESSIONS = prev;
    }
  });
});
