import { describe, expect, it } from "vitest";

import { dedupeCitationsByPageUrl } from "@/lib/chat/citations";
import { blendFollowUp } from "@/lib/qualification/follow-up";
import type { ChatCitation } from "@/types";

describe("blendFollowUp", () => {
  it("never includes the Quick question label", () => {
    const blended = blendFollowUp(
      "Our Pro plan starts at $49/month and includes unlimited chats.",
      "phone",
      "What's the best WhatsApp or mobile number to contact you on?",
      "en",
      {
        userQuestion: "What is pricing?",
        answer: "Our Pro plan starts at $49/month.",
      }
    );

    expect(blended).not.toMatch(/Quick question:/i);
    expect(blended).toContain("Pro plan");
    expect(blended.toLowerCase()).toContain("whatsapp");
  });

  it("blends Hinglish without a labeled prefix", () => {
    const blended = blendFollowUp(
      "Pro plan mein unlimited chats milte hain.",
      "phone",
      "Aapka best WhatsApp ya mobile number kya hai jisse hum contact kar sakein?",
      "hinglish",
      {
        userQuestion: "Pricing kya hai?",
        answer: "Pro plan mein unlimited chats milte hain.",
      }
    );

    expect(blended).not.toMatch(/Quick question:/i);
    expect(blended).toContain("Pro plan");
  });
});

describe("dedupeCitationsByPageUrl", () => {
  it("collapses multiple chunks from the same pageUrl into one", () => {
    const citations: ChatCitation[] = [
      {
        index: 1,
        pageTitle: "Pricing",
        pageUrl: "https://example.com/pricing",
        chunkId: "c1",
        similarity: 0.9,
      },
      {
        index: 2,
        pageTitle: "Pricing details",
        pageUrl: "https://example.com/pricing/",
        chunkId: "c2",
        similarity: 0.85,
      },
      {
        index: 3,
        pageTitle: "Features",
        pageUrl: "https://example.com/features",
        chunkId: "c3",
        similarity: 0.8,
      },
    ];

    const unique = dedupeCitationsByPageUrl(citations);

    expect(unique).toHaveLength(2);
    expect(unique[0]?.pageUrl).toBe("https://example.com/pricing");
    expect(unique[1]?.pageUrl).toBe("https://example.com/features");
    expect(unique.map((c) => c.index)).toEqual([1, 2]);
  });

  it("caps at 3 unique sources", () => {
    const citations: ChatCitation[] = [1, 2, 3, 4, 5].map((n) => ({
      index: n,
      pageTitle: `Page ${n}`,
      pageUrl: `https://example.com/p${n}`,
      chunkId: `chunk-${n}`,
      similarity: 0.9 - n * 0.01,
    }));

    expect(dedupeCitationsByPageUrl(citations)).toHaveLength(3);
  });
});
