import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Script } from "node:vm";

import { describe, expect, it } from "vitest";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8");

describe("widget.js voice", () => {
  it("is valid JavaScript", () => {
    expect(() => new Script(widget)).not.toThrow();
  });

  it("doesn't read replies aloud", () => {
    expect(widget).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance|myapp-speak-btn/);
  });

  it("keeps voice input", () => {
    expect(widget).toContain("window.SpeechRecognition || window.webkitSpeechRecognition");
    expect(widget).toContain('micBtn.addEventListener("click", toggleVoiceInput)');
  });
});
