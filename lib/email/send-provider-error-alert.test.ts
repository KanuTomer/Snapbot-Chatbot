import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildProviderErrorAlertHtml,
  classifyProviderAlertError,
  sendProviderErrorAlert,
} from "@/lib/email/send-provider-error-alert";

describe("provider error alert privacy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("classifies failures without forwarding raw provider messages", () => {
    expect(classifyProviderAlertError(new Error("429 quota exhausted for key SECRET"))).toBe(
      "rate_limited",
    );
    expect(classifyProviderAlertError(new Error("request ETIMEDOUT"))).toBe("timeout");
    expect(classifyProviderAlertError(new Error("API key invalid"))).toBe(
      "authentication_failed",
    );
  });

  it("builds an alert containing only operational metadata", () => {
    const html = buildProviderErrorAlertHtml(
      {
        provider: "gemini",
        operation: "chat<script>",
        errorCode: "provider_failure",
        requestId: "req-123<script>",
      },
      new Date("2026-08-13T12:00:00.000Z"),
    );

    expect(html).toContain("provider_failure");
    expect(html).toContain("req-123script");
    expect(html).not.toContain("<script>");
    expect(html).not.toMatch(/question|user email|stack trace|plan details/i);
  });

  it("does not send anywhere unless both key and recipient are configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("PROVIDER_ALERT_EMAIL", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await sendProviderErrorAlert({
      provider: "gemini",
      operation: "chat",
      errorCode: "provider_failure",
    });

    expect(result.devMode).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
