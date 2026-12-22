import { describe, expect, it } from "vitest";

import {
  keepEditsMadeDuringSave,
  type DraftSettings,
} from "@/components/widget/widget-settings-page";

const base: DraftSettings = {
  title: "Chat with us",
  theme: "light",
  iconPreset: "robot",
  iconUrl: null,
  welcomeMessage: null,
  launcherHint: null,
  showPoweredBy: false,
  poweredByText: null,
  poweredByUrl: null,
  customColors: null,
  colorMode: "fixed",
  darkColors: null,
  approvedOrigins: [],
  openAnimation: "reveal",
};

describe("keepEditsMadeDuringSave", () => {
  it("shows the saved settings when nothing changed during the save", () => {
    const sent = { ...base, theme: "dark" as const };
    const saved = { ...sent };
    expect(keepEditsMadeDuringSave(sent, sent, saved)).toBe(saved);
  });

  it("keeps a title typed while the save was running", () => {
    const sent = { ...base, theme: "dark" as const };
    const current = { ...sent, title: "Edited during save" };
    const saved = { ...sent };
    expect(keepEditsMadeDuringSave(current, sent, saved).title).toBe("Edited during save");
  });
});
