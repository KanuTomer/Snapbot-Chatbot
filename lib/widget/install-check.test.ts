import { describe, expect, it, vi } from "vitest";

import { checkOriginInstall, findWidgetInstall, isCheckableOrigin } from "./install-check";

const SITE_ID = "wk_abc123";

describe("findWidgetInstall", () => {
  it("finds the current Site ID with either attribute name", () => {
    expect(
      findWidgetInstall(
        `<body><script src="https://snapbot.app/widget.js" data-org-id="o" data-site-id="${SITE_ID}"></script>`,
        SITE_ID
      )
    ).toBe("installed");
    expect(
      findWidgetInstall(
        `<script data-widget-key='${SITE_ID}' src="https://snapbot.app/widget.js"></script>`,
        SITE_ID
      )
    ).toBe("installed");
  });

  it("flags a widget tag with another Site ID", () => {
    expect(
      findWidgetInstall(`<script src="/widget.js" data-site-id="wk_old"></script>`, SITE_ID)
    ).toBe("old_site_id");
  });

  it("reports pages without the widget", () => {
    expect(findWidgetInstall(`<script src="/app.js"></script>`, SITE_ID)).toBe("not_in_html");
  });
});

describe("isCheckableOrigin", () => {
  it.each([
    ["https://client.com", true],
    ["https://*.client.com", false],
    ["http://localhost:3000", false],
    ["https://10.0.0.5", false],
    ["https://[::1]", false],
  ])("%s → %s", (origin, expected) => {
    expect(isCheckableOrigin(origin)).toBe(expected);
  });
});

describe("checkOriginInstall", () => {
  it("fetches the home page and reports what it found", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(`<script src="https://x/widget.js" data-site-id="${SITE_ID}"></script>`)
    );

    const result = await checkOriginInstall("https://client.com", SITE_ID, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledWith("https://client.com/", expect.any(Object));
    expect(result).toEqual({ origin: "https://client.com", status: "installed" });
  });

  it("does not fetch wildcard or local addresses", async () => {
    const fetchImpl = vi.fn();

    const result = await checkOriginInstall("https://*.client.com", SITE_ID, fetchImpl);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.status).toBe("skipped");
  });

  it("reports error responses and network failures as unreachable", async () => {
    const notFound = await checkOriginInstall(
      "https://client.com",
      SITE_ID,
      vi.fn(async () => new Response("", { status: 404 }))
    );
    const failed = await checkOriginInstall(
      "https://client.com",
      SITE_ID,
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      })
    );

    expect(notFound).toMatchObject({ status: "unreachable", detail: "The site answered 404." });
    expect(failed.status).toBe("unreachable");
  });
});
