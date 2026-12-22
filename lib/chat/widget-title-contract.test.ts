import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8").replace(/\r\n/g, "\n");

describe("widget.js header title", () => {
  it("sets everything a client site's heading styles could override", () => {
    const start = widget.indexOf('"#myapp-widget-header h3 {"');
    expect(start).toBeGreaterThan(-1);
    const rule = widget.slice(start, widget.indexOf('"}",', start));
    for (const declaration of [
      "font-family: inherit",
      "font-size: 16px",
      "font-weight: 600",
      "font-style: normal",
      "line-height: 1.3",
      "letter-spacing: normal",
      "text-transform: none",
      // Its own colour, picked for contrast with the header (readableTextOn).
      "color: \" + onHeader + \"",
    ]) {
      expect(rule).toContain(declaration);
    }
  });
});
