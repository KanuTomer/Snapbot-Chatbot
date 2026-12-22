import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { readableTextOn } from "@/lib/widget/custom-colors";

const widget = readFileSync(resolve(process.cwd(), "public/widget.js"), "utf8");

/** The widget's own copy of readableTextOn, run in isolation. */
function widgetReadableTextOn(): (background: string) => string {
  const start = widget.indexOf("function readableTextOn(");
  const end = widget.indexOf("function applyStyles(", start);
  expect(start).toBeGreaterThan(-1);
  return runInNewContext(`(${widget.slice(start, end).trim()})`) as (background: string) => string;
}

describe("widget text contrast", () => {
  it("never hard-codes white text", () => {
    expect(widget).not.toMatch(/color: ?#fff\b/);
  });

  it.each([
    ["#fef08a", "#171717"],
    ["#ffffff", "#171717"],
    ["#fff", "#171717"],
    ["#171717", "#fff"],
    ["#4f46e5", "#fff"],
    ["#0ea5e9", "#171717"],
    ["#0284c7", "#fff"],
    ["#059669", "#fff"],
    ["#ea580c", "#fff"],
    ["#0066ff", "#fff"],
    ["not-a-colour", "#fff"],
  ])("picks readable text on %s", (background, expected) => {
    expect(readableTextOn(background)).toBe(expected);
    expect(widgetReadableTextOn()(background)).toBe(expected);
  });
});
