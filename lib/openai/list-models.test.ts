import { describe, expect, it } from "vitest";

import { isOpenAIChatModel, parseOpenAIModels, pickDefaultOpenAIModel } from "./list-models";

const TODAY = "2026-12-22";
const list = (models: { id: string; created?: number; shutdown_date?: string }[]) =>
  parseOpenAIModels(models, TODAY);

describe("parseOpenAIModels", () => {
  it("lists newest first, without retired models or dated copies", () => {
    expect(
      list([
        { id: "gpt-5.4-mini", created: 1 },
        { id: "gpt-6-luna", created: 3 },
        { id: "gpt-6-luna-2026-10-01", created: 3 },
        { id: "gpt-5-nano", created: 2, shutdown_date: "2026-12-11" },
        { id: "gpt-4o", created: 0, shutdown_date: "2027-01-14" },
      ])
    ).toEqual([
      { id: "gpt-6-luna", displayName: "gpt-6-luna" },
      { id: "gpt-5.4-mini", displayName: "gpt-5.4-mini" },
      { id: "gpt-4o", displayName: "gpt-4o", shutdownDate: "2027-01-14" },
    ]);
  });
});

describe("isOpenAIChatModel", () => {
  it.each(["gpt-6-luna", "gpt-6.3-astra", "gpt-5.4-mini", "gpt-9-whatever", "o3", "chat-latest"])(
    "accepts %s",
    (id) => expect(isOpenAIChatModel(id)).toBe(true)
  );

  it.each([
    "text-embedding-3-small",
    "gpt-image-2.6-flare",
    "gpt-realtime-2.1-mini",
    "gpt-audio-1.5",
    "gpt-live-1.2",
    "gpt-transcribe",
    "gpt-5.5-pro",
    "gpt-6.2-cyber",
    "gpt-6-luna-healthcare",
    "omni-moderation-latest",
  ])("hides %s", (id) => expect(isOpenAIChatModel(id)).toBe(false));
});

describe("pickDefaultOpenAIModel", () => {
  it("prefers the newest low-cost model that isn't being retired", () => {
    expect(
      pickDefaultOpenAIModel(
        list([
          { id: "gpt-6.3-astra", created: 9 },
          { id: "gpt-realtime-3-mini", created: 8 },
          { id: "gpt-5.4-nano", created: 7, shutdown_date: "2027-04-01" },
          { id: "gpt-6-luna", created: 6 },
          { id: "gpt-5.6-luna", created: 5 },
        ])
      )
    ).toBe("gpt-6-luna");
  });

  it("falls back to the newest chat model, or null", () => {
    expect(pickDefaultOpenAIModel(list([{ id: "gpt-7-sol", created: 2 }]))).toBe("gpt-7-sol");
    expect(pickDefaultOpenAIModel(list([{ id: "text-embedding-3-small" }]))).toBeNull();
  });
});
