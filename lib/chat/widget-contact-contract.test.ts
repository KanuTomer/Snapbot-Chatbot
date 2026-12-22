import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { whatsappHref } from "@/lib/chat/contact-links";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8");

describe("widget.js contact list", () => {
  it("builds the same wa.me links as the dashboard", () => {
    const source = widget.match(/function whatsappHref\(number\) \{[\s\S]*?\n {2}\}/)?.[0];
    expect(source).toBeTruthy();
    const widgetHref = new Function(`${source}; return whatsappHref;`)() as (n: string) => string;

    for (const number of ["+91 90000 12345", "9000012345", "09000012345", "+44 20 7946 0958"]) {
      expect(widgetHref(number)).toBe(whatsappHref(number));
    }
  });

  it("follows the server's showContactBlock and keeps the wording check only as a fallback", () => {
    expect(widget).toContain('typeof meta.showContactBlock === "boolean"');
    expect(widget).toContain("showContactBlock: donePayload.showContactBlock");
    expect(widget).toContain("showContactBlock: result.showContactBlock");
    expect(widget).toContain('kind === "no_answer" && hasContactInfo(contact) && showContactBlock');
  });
});
