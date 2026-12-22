import { describe, expect, it } from "vitest";

import { splitReplyLinks } from "@/lib/chat/reply-links";

describe("splitReplyLinks", () => {
  it("turns a markdown map link into a labelled link", () => {
    expect(
      splitReplyLinks("Our Riverside showroom: [Open in Google Maps](https://maps.app.goo.gl/ExampleMapLink123).")
    ).toEqual([
      { type: "text", text: "Our Riverside showroom: " },
      { type: "link", text: "Open in Google Maps", href: "https://maps.app.goo.gl/ExampleMapLink123" },
      { type: "text", text: "." },
    ]);
  });

  it("links bare URLs without trailing punctuation", () => {
    expect(splitReplyLinks("See https://acme-motors.example.com/locations.")).toEqual([
      { type: "text", text: "See " },
      {
        type: "link",
        text: "https://acme-motors.example.com/locations",
        href: "https://acme-motors.example.com/locations",
      },
      { type: "text", text: "." },
    ]);
  });

  it("drops a markdown link title", () => {
    expect(
      splitReplyLinks('[Chat on WhatsApp](https://wa.me/919000012345?text=Hi "Opens in new window") now')
    ).toEqual([
      { type: "link", text: "Chat on WhatsApp", href: "https://wa.me/919000012345?text=Hi" },
      { type: "text", text: " now" },
    ]);
  });

  it("never links non-http schemes", () => {
    expect(splitReplyLinks("[click](javascript:alert(1))")).toEqual([
      { type: "text", text: "[click](javascript:alert(1))" },
    ]);
  });
});
