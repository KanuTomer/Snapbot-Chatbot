import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: mocks.rpc, from: mocks.from }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { updateWidgetSettingsSchema } from "@/lib/validations/widget-settings";
import { buildPublicWidgetConfig } from "@/lib/widget/config";
import { toWidgetPublicConfig } from "@/lib/widget/public-config";
import { parseHexColorInput } from "@/lib/widget/custom-colors";

const CUSTOM_COLORS = {
  header: "#0f2c59",
  userBubble: "#0066ff",
  button: "#0066ff",
  accent: "#0066ff",
  panelBg: "#ffffff",
  botBubble: "#f1f5f9",
  text: "#0f2c59",
  border: "#cbd5e1",
  messagesBg: "#f8fafc",
};

function widgetSettingsRow(row: Record<string, unknown> | null) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(async () => ({ data: row, error: null })),
  };
  mocks.from.mockReturnValue(query);
  return query;
}

describe("buildPublicWidgetConfig", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockImplementation(() => {
      throw new Error("the public widget config must not use the visitor's cookie client");
    });
    mocks.rpc.mockResolvedValue({
      data: {
        title: "Acme Motors Assistant",
        theme: "custom",
        iconPreset: "message_square",
        iconUrl: null,
        welcomeMessage: null,
        suggestedFaqs: [],
      },
      error: null,
    });
  });

  it("serves the saved launcher hint and custom colours to anonymous visitors", async () => {
    const query = widgetSettingsRow({
      theme: "custom",
      icon_preset: "message_square",
      launcher_hint: "Ask about trucks & service",
      custom_colors: CUSTOM_COLORS,
      open_animation: "pop",
    });

    const config = await buildPublicWidgetConfig("org-1", "widget-key");

    expect(mocks.from).toHaveBeenCalledWith("widget_settings");
    expect(query.eq).toHaveBeenCalledWith("organization_id", "org-1");
    expect(config).toMatchObject({
      title: "Acme Motors Assistant",
      theme: "custom",
      launcherHint: "Ask about trucks & service",
      colors: CUSTOM_COLORS,
      animation: "pop",
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("falls back to defaults when the org has no settings row", async () => {
    widgetSettingsRow(null);
    const config = await buildPublicWidgetConfig("org-1", "widget-key");
    expect(config?.launcherHint).toBeNull();
    expect(config?.animation).toBe("reveal");
  });

  it("reads no settings when the key is invalid", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await buildPublicWidgetConfig("org-1", "wrong-key")).toBeNull();
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

describe("parseHexColorInput", () => {
  it.each([
    ["0f2c59", "#0f2c59"],
    ["#0F2C59", "#0f2c59"],
    [" #0066ff ", "#0066ff"],
  ])("accepts %s", (raw, expected) => {
    expect(parseHexColorInput(raw)).toBe(expected);
  });

  it.each(["", "#", "#0f2", "#0f2c5", "#ggg000", "#0f2c591"])("waits on %s", (raw) => {
    expect(parseHexColorInput(raw)).toBeNull();
  });
});

describe("toWidgetPublicConfig (shared by the public API and the live preview)", () => {
  const draft = {
    title: "Acme Motors Assistant",
    theme: "custom" as const,
    colorMode: "fixed" as const,
    darkColors: null,
    customColors: CUSTOM_COLORS,
    iconPreset: "message_square" as const,
    iconUrl: null,
    welcomeMessage: null,
    launcherHint: "  Ask about trucks & service  ",
    openAnimation: "slide" as const,
  };

  it("builds the config widget.js renders", () => {
    expect(toWidgetPublicConfig(draft, { suggestedFaqs: [] })).toMatchObject({
      title: "Acme Motors Assistant",
      colors: CUSTOM_COLORS,
      icon: { type: "preset", preset: "message_square" },
      launcherHint: "Ask about trucks & service",
      animation: "slide",
    });
  });

  it("falls back to the reveal animation for unknown values", () => {
    const config = toWidgetPublicConfig(
      { ...draft, openAnimation: "spin" as never },
      { suggestedFaqs: [] }
    );
    expect(config.animation).toBe("reveal");
  });

  it("accepts only the supported animations when saving", () => {
    const base = { title: "Chat", theme: "light", iconPreset: "robot" };
    for (const openAnimation of ["reveal", "pop", "slide", "fade", "none"]) {
      expect(updateWidgetSettingsSchema.safeParse({ ...base, openAnimation }).success).toBe(true);
    }
    expect(updateWidgetSettingsSchema.safeParse({ ...base, openAnimation: "spin" }).success).toBe(false);
  });
});
