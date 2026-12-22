import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8").replace(/\r\n/g, "\n");

function phoneBlock(): string {
  const start = widget.indexOf('"@media (max-width: 480px) {"');
  const end = widget.indexOf('"}",', start);
  expect(start).toBeGreaterThan(-1);
  return widget.slice(start, end);
}

describe("widget.js on phones", () => {
  it("fills the visible screen instead of a 100vh-tall card", () => {
    const block = phoneBlock();
    expect(block).toContain("height: 100dvh");
    expect(block).toContain("top: 0; left: 0; right: 0; bottom: auto");
    expect(block).not.toContain("calc(100vh");
    expect(block).toContain("#myapp-widget-launcher.panel-open { visibility: hidden");
  });

  it("follows the visual viewport while open, so the header stays above the keyboard", () => {
    expect(widget).toContain('viewport.addEventListener("resize", scheduleFit)');
    expect(widget).toContain('viewport.removeEventListener("resize", scheduleFit)');
    expect(widget).toContain('panel.style.top = viewport.offsetTop + "px"');
    // A zoomed-in view is narrower and can be offset sideways.
    expect(widget).toContain('panel.style.width = viewport.width + "px"');
    expect(widget).toContain('panel.style.left = viewport.offsetLeft + "px"');
    expect(widget).toMatch(/panel\.style\.left = "";\n\s*panel\.style\.width = "";/);
  });

  it("refits once the keyboard has opened or closed", () => {
    expect(widget).toContain('input.addEventListener("focus", scheduleFit)');
    expect(widget).toContain('input.addEventListener("blur", scheduleFit)');
    expect(widget).toContain("fitTimer = setTimeout(fitPanelToViewport, 300)");
  });

  it("keeps the input at 16px on touch screens, so iOS doesn't zoom in on focus", () => {
    expect(widget).toContain('"@media (pointer: coarse) { #myapp-widget-input { font-size: 16px; } }"');
    // It comes after the base input rule, so it wins.
    expect(widget.indexOf("(pointer: coarse) { #myapp-widget-input")).toBeGreaterThan(
      widget.indexOf('"#myapp-widget-input {"')
    );
  });

  it("drops phone sizing when the chat opens at desktop width", () => {
    const start = widget.indexOf("  function setPhoneOpenState(open) {");
    const body = widget.slice(start, widget.indexOf("\n  }\n", start));
    expect(body).toMatch(/if \(open\) \{\n\s*\/\/.*\n\s*launcher\.classList\.remove\("panel-open"\);\n\s*fitPanelToViewport\(\);/);
  });

  it("doesn't raise the keyboard on open, or after a reply, on touch screens", () => {
    const focusCalls = widget.match(/^.*input\.focus\(\);$/gm) ?? [];
    const guarded = focusCalls.filter((line) => line.includes('matchesMedia("(pointer: coarse)")'));
    // The one unguarded call follows voice input, where the visitor chose to dictate.
    expect(guarded).toHaveLength(2);
    expect(focusCalls).toHaveLength(3);
  });

  it("stops swipes at the end of the chat", () => {
    expect(widget).toMatch(/#myapp-widget-messages \{",\n.*\n\s*"  flex: 1; overflow-y: auto; overscroll-behavior: contain;/);
  });

  it("locks page scrolling while open and restores the page's own values on close", () => {
    const start = widget.indexOf("  var savedPageOverflow = null;");
    const end = widget.indexOf("  var phoneCloseTimer = null;");
    const source = widget.slice(start, end);
    const document = {
      documentElement: { style: { overflow: "" } },
      body: { style: { overflow: "scroll" } },
    };
    const { lock, unlock } = new Function(
      "document",
      `${source}; return { lock: lockPageScroll, unlock: unlockPageScroll };`
    )(document) as { lock: () => void; unlock: () => void };

    lock();
    lock();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");

    unlock();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe("scroll");
  });
});
