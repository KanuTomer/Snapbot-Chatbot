import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8");

describe("widget.js suggested-FAQ chips", () => {
  it("sends a chip to the server, flagged, so the turn is in chat memory", () => {
    expect(widget).toContain("sendMessage(faq.question, { fromFaq: true })");
    expect(widget).toContain("fromFaq: sendingFaqChip || undefined");
  });

  it("only answers a chip locally in the preview", () => {
    const handler = widget.slice(
      widget.indexOf("function handleFaqClick("),
      widget.indexOf("function renderFooter(")
    );
    expect(handler).toMatch(/if \(isPreview\) \{[\s\S]*addBotMessage\(faq\.answer/);
  });
});
