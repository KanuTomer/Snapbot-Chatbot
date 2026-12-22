import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8").replace(/\r\n/g, "\n");

type FakeElement = {
  className?: string;
  attrs?: Record<string, string>;
  style?: { colorScheme?: string; backgroundColor?: string; backgroundImage?: string };
};

function functionSource(name: string): string {
  const start = widget.indexOf(`  function ${name}(`);
  const end = widget.indexOf("\n  }\n", start);
  expect(start).toBeGreaterThan(-1);
  return widget.slice(start, end + 5);
}

/** Runs the widget's real detection against a pretend page. */
function looksDark(html: FakeElement, body: FakeElement = {}, prefersDark = false): boolean {
  const element = (fake: FakeElement) => ({
    className: fake.className ?? "",
    getAttribute: (name: string) => fake.attrs?.[name] ?? null,
    style: fake.style ?? {},
  });
  const source = [
    functionSource("themeFromMarkup"),
    functionSource("backgroundIsDark"),
    functionSource("hostLooksDark"),
    "return hostLooksDark();",
  ].join("\n");
  const run = new Function("document", "window", "matchesMedia", source);
  return run(
    { documentElement: element(html), body: element(body) },
    {
      getComputedStyle: (el: { style: FakeElement["style"] }) => ({
        colorScheme: "normal",
        backgroundColor: "rgba(0, 0, 0, 0)",
        backgroundImage: "none",
        ...el.style,
      }),
    },
    () => prefersDark
  );
}

describe("widget dark mode detection", () => {
  it("follows a dark class on the page, even with the browser set to light", () => {
    expect(looksDark({ className: "dark" })).toBe(true);
    expect(looksDark({}, { className: "font-sans theme-dark" })).toBe(true);
  });

  it("follows the site's light toggle, even with the browser set to dark", () => {
    expect(looksDark({ className: "light" }, {}, true)).toBe(false);
    expect(looksDark({ attrs: { "data-theme": "light" } }, {}, true)).toBe(false);
  });

  it("doesn't mistake a class that only contains the word", () => {
    expect(looksDark({ className: "darkroom-gallery" })).toBe(false);
  });

  it("reads the common data attributes", () => {
    for (const name of ["data-theme", "data-mode", "data-bs-theme", "data-color-mode"]) {
      expect(looksDark({ attrs: { [name]: "dark" } })).toBe(true);
    }
  });

  it("reads a declared colour scheme", () => {
    expect(looksDark({ style: { colorScheme: "dark" } })).toBe(true);
  });

  it("falls back to the page's background colour", () => {
    expect(looksDark({}, { style: { backgroundColor: "rgb(15, 23, 42)" } })).toBe(true);
    expect(looksDark({}, { style: { backgroundColor: "rgb(255, 255, 255)" } })).toBe(false);
  });

  it("treats an unpainted page as the browser's white, whatever the browser setting", () => {
    expect(looksDark({}, {}, true)).toBe(false);
  });

  it("uses the browser setting only when the background can't be read", () => {
    const image = { style: { backgroundImage: "url(hero.jpg)" } };
    expect(looksDark({}, image, true)).toBe(true);
    expect(looksDark({}, image, false)).toBe(false);
  });
});

describe("widget dark mode wiring", () => {
  it("re-checks when the site toggles its theme", () => {
    expect(widget).toContain("new MutationObserver(scheduleColorMode)");
    expect(widget).toContain('window.matchMedia("(prefers-color-scheme: dark)")');
  });

  it("lets a site force the theme", () => {
    expect(widget).toContain('script.getAttribute("data-theme")');
    expect(widget).toContain("window.SnapBot.setTheme = function");
  });

  it("leaves projects with dark mode off on their chosen theme", () => {
    expect(widget).toContain('colorMode === "auto" && hostLooksDark()');
  });
});

describe("widget phone breakpoint", () => {
  it("re-evaluates the panel when the width crosses it with the chat open", () => {
    expect(widget).toContain('phoneWidthQuery.addEventListener("change", onPhoneWidthChange)');
    const handler = functionSource("onPhoneWidthChange");
    expect(handler).toContain("setPhoneOpenState(true)");
    expect(handler).toContain('launcher.classList.remove("panel-open")');
  });
});
