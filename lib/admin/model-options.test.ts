import { describe, expect, it } from "vitest";

import { groupModelOptions, type ModelOption } from "./model-options";

const model = (id: string, chat = true, displayName = id): ModelOption => ({ id, displayName, chat });

const models = [
  model("gemini-3.1-flash-lite", true, "Gemini 3.1 Flash Lite"),
  model("gemini-2.5-pro"),
  model("gemini-tts", false),
];
const priced = new Set(["gemini-3.1-flash-lite"]);

function ids(options: { value?: string; query?: string; showAll?: boolean }) {
  return groupModelOptions(models, priced, {
    value: options.value ?? "gemini-3.1-flash-lite",
    query: options.query ?? "",
    showAll: options.showAll ?? false,
  }).map((group) => [group.label, group.items.map((item) => item.id)]);
}

describe("groupModelOptions", () => {
  it("puts priced models under Recommended and hides ones that can't chat", () => {
    expect(ids({})).toEqual([
      ["Recommended", ["gemini-3.1-flash-lite"]],
      ["Other", ["gemini-2.5-pro"]],
    ]);
  });

  it("shows models that can't chat when asked", () => {
    expect(ids({ showAll: true })[1]).toEqual(["Other", ["gemini-2.5-pro", "gemini-tts"]]);
  });

  it("keeps a saved model the key no longer lists", () => {
    expect(ids({ value: "gemini-old" })[1]).toEqual(["Other", ["gemini-old", "gemini-2.5-pro"]]);
  });

  it("keeps a saved model that can't chat, hidden or not", () => {
    expect(ids({ value: "gemini-tts" })[1]).toEqual(["Other", ["gemini-tts", "gemini-2.5-pro"]]);
  });

  it("finds a saved model the key no longer lists by searching for it", () => {
    expect(ids({ value: "gemini-old", query: "OLD" })).toEqual([["Other", ["gemini-old"]]]);
  });

  it("drops the saved model when the search doesn't match it", () => {
    expect(ids({ value: "gemini-old", query: "pro" })).toEqual([["Other", ["gemini-2.5-pro"]]]);
  });

  it("searches display names as well as ids, ignoring case and spaces", () => {
    expect(ids({ query: "  3.1 FLASH " })).toEqual([["Recommended", ["gemini-3.1-flash-lite"]]]);
  });

  it("returns nothing when no model matches", () => {
    expect(ids({ query: "nothing-like-this" })).toEqual([]);
  });

  it("doesn't add a blank option when no model is saved", () => {
    expect(ids({ value: "" }).flatMap(([, items]) => items)).not.toContain("");
  });
});
