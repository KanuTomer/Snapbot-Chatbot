import { describe, expect, it } from "vitest";

import { safeRelativePath } from "./safe-redirect";

describe("safeRelativePath", () => {
  it("keeps same-origin paths with query and hash", () => {
    expect(safeRelativePath("/invite/abc?x=1#y")).toBe("/invite/abc?x=1#y");
    expect(safeRelativePath("/reset-password")).toBe("/reset-password");
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "/\\/evil.com",
    "@evil.com",
    ".evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("rejects %s", (value) => {
    expect(safeRelativePath(value)).toBe("/dashboard");
  });

  it("uses the supplied fallback", () => {
    expect(safeRelativePath("//evil.com", "/login")).toBe("/login");
  });
});
