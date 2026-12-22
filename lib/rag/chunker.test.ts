import { describe, expect, it } from "vitest";

import { chunkMarkdown } from "@/lib/rag/chunker";

describe("chunkMarkdown", () => {
  it("does not emit near-duplicate chunks when a sentence break falls inside the overlap window", () => {
    // A sentence break ~100 chars in, followed by a long run with no other
    // break points, used to make each chunk start only one character later.
    const text =
      "Acme Motors Dost Twin Fuel is a CNG and petrol pickup sold in Mumbai. " +
      "Contact No. 1 Sardar Patel Road for details\n" +
      Array.from({ length: 120 }, (_, i) => `- feature line ${i}`).join("\n");

    const chunks = chunkMarkdown(text);

    expect(new Set(chunks).size).toBe(chunks.length);
    expect(chunks.length).toBeLessThanOrEqual(Math.ceil(text.length / 500));
  });

  it("covers the whole text with overlapping chunks no longer than the limit", () => {
    const text = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} is here.`).join(" ");

    const chunks = chunkMarkdown(text);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1000);
    expect(chunks[0].startsWith("Sentence number 0")).toBe(true);
    expect(chunks.at(-1)?.endsWith("Sentence number 79 is here.")).toBe(true);
  });

  it("keeps short sections as single chunks", () => {
    const text = "# Saathi\nPayload 1120 kg with a 45 hp diesel engine.\n\n# Partner\nPayload up to 4885 kg with the ZD30 engine.";

    expect(chunkMarkdown(text)).toEqual([
      "# Saathi\nPayload 1120 kg with a 45 hp diesel engine.",
      "# Partner\nPayload up to 4885 kg with the ZD30 engine.",
    ]);
  });
});
