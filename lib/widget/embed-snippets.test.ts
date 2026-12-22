import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { buildEmbedSnippets, EMBED_FRAMEWORKS } from "./embed-snippets";

const snippets = buildEmbedSnippets({
  appUrl: "https://snapbot.example/",
  orgId: "org-1",
  siteId: "wk_site",
});

describe("buildEmbedSnippets", () => {
  it("gives every framework the script URL, organization and Site ID", () => {
    for (const framework of EMBED_FRAMEWORKS) {
      expect(snippets[framework]).toContain("https://snapbot.example/widget.js");
      expect(snippets[framework]).toContain("org-1");
      expect(snippets[framework]).toContain("wk_site");
    }
  });

  it("uses data-site-id in the HTML tag", () => {
    expect(snippets.html).toBe(
      '<script src="https://snapbot.example/widget.js" data-org-id="org-1" data-site-id="wk_site"></script>'
    );
  });

  it("uses next/script for Next.js and dataset attributes for React", () => {
    expect(snippets.nextjs).toContain('import Script from "next/script"');
    expect(snippets.react).toContain('script.dataset.siteId = "wk_site"');
  });
});

describe("widget.js Site ID attribute", () => {
  const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8");

  it("reads data-site-id and still accepts the old data-widget-key", () => {
    expect(widget).toContain(
      'script.getAttribute("data-site-id") || script.getAttribute("data-widget-key")'
    );
    expect(widget).toContain(
      '"script[data-org-id][data-site-id], script[data-org-id][data-widget-key]"'
    );
  });
});
