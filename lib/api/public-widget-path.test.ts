import { describe, expect, it } from "vitest";

import { isPublicWidgetRequestPath } from "@/lib/api/public-widget-path";

describe("public widget middleware bypass", () => {
  it("covers the widget script and every widget API route only", () => {
    expect(isPublicWidgetRequestPath("/widget.js")).toBe(true);
    expect(isPublicWidgetRequestPath("/api/widget/chat")).toBe(true);
    expect(isPublicWidgetRequestPath("/api/widget/chat/stream")).toBe(true);
    expect(isPublicWidgetRequestPath("/api/widget/session")).toBe(true);
    expect(isPublicWidgetRequestPath("/api/widgetish/chat")).toBe(false);
    expect(isPublicWidgetRequestPath("/dashboard")).toBe(false);
  });
});
