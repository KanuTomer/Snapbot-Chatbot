import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  SseEventParser,
  assertSecretsAbsent,
  evaluateQuestion,
  parseServerTiming,
  percentageReduction,
  percentile,
  redactText,
  startVisitorSession,
  summarizeResults,
} from "./chat-benchmark-lib.mjs";

describe("chat benchmark helpers", () => {
  it("parses nearest-rank percentiles and Server-Timing", () => {
    expect(percentile([4, 1, 3, 2], 0.5)).toBe(2);
    expect(percentile([4, 1, 3, 2], 0.95)).toBe(4);
    expect(parseServerTiming("prepare;dur=101.5, total;dur=950")).toEqual({
      prepare: 101.5,
      total: 950,
    });
    expect(percentageReduction(10_000, 4_000)).toBe(60);
    expect(percentageReduction(10_000, 4_001)).toBeCloseTo(59.99);
    expect(percentageReduction(0, 0)).toBeNull();
  });

  it("reports cached latency from verified hits rather than mixed warm traffic", () => {
    const base = {
      status: 200,
      kind: "answer",
      failure: null,
      expectationFailures: [],
      timingDetails: null,
    };
    const summary = summarizeResults([
      { ...base, cacheStatus: "hit", ttftMs: 100, fullMs: 150 },
      { ...base, cacheStatus: "hit", ttftMs: 200, fullMs: 250 },
      { ...base, cacheStatus: "miss", ttftMs: 4_000, fullMs: 4_500 },
    ]);

    expect(summary.ttftP95Ms).toBe(4_000);
    expect(summary.cacheHitTtftP95Ms).toBe(200);
    expect(summary.cacheHitFullP95Ms).toBe(250);
  });

  it("parses split CRLF SSE frames and multi-line data", () => {
    const events: Array<{ event: string; data: string }> = [];
    const parser = new SseEventParser((event: { event: string; data: string }) =>
      events.push(event)
    );
    parser.push('event: delta\r\ndata: {"text":"Hel');
    parser.push('lo"}\r\n\r\nevent: done\r\ndata: {"kind":"answer",');
    parser.push('\r\ndata: "available":true}\r\n\r\n');
    parser.end();
    expect(events).toEqual([
      { event: "delta", data: '{"text":"Hello"}' },
      { event: "done", data: '{"kind":"answer",\n"available":true}' },
    ]);
  });

  it("redacts configured secrets", () => {
    expect(redactText("key=secret-value", ["secret-value"])).toBe("key=[redacted]");
  });

  it("blocks configured secrets from benchmark artifacts without echoing them", () => {
    const secret = "private-vercel-bypass-secret";
    expect(() =>
      assertSecretsAbsent({ nested: { value: secret } }, [secret], "test artifact")
    ).toThrow("test artifact contains a configured secret");

    try {
      assertSecretsAbsent({ value: secret }, [secret], "test artifact");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(secret);
    }
  });
});

describe("chat endpoint evaluation", () => {
  let server: ReturnType<typeof createServer>;
  let endpoint: string;
  const observed: Array<{
    url: string | undefined;
    sessionTokenHeader: string | undefined;
    benchmarkTokenHeader: string | undefined;
    vercelProtectionBypassHeader: string | undefined;
    body: Record<string, unknown> | null;
  }> = [];

  beforeAll(async () => {
    server = createServer(async (request, response) => {
      let body = "";
      for await (const chunk of request) body += chunk;
      const parsedBody = body
        ? (JSON.parse(body) as Record<string, unknown>)
        : null;
      observed.push({
        url: request.url,
        sessionTokenHeader: Array.isArray(request.headers["x-widget-session"])
          ? request.headers["x-widget-session"].join(",")
          : request.headers["x-widget-session"],
        benchmarkTokenHeader: Array.isArray(request.headers["x-benchmark-token"])
          ? request.headers["x-benchmark-token"].join(",")
          : request.headers["x-benchmark-token"],
        vercelProtectionBypassHeader: Array.isArray(
          request.headers["x-vercel-protection-bypass"]
        )
          ? request.headers["x-vercel-protection-bypass"].join(",")
          : request.headers["x-vercel-protection-bypass"],
        body: parsedBody,
      });

      if (request.url === "/api/widget/session") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            visitorId: "00000000-0000-4000-8000-000000000001",
            sessionId: "00000000-0000-4000-8000-000000000002",
            sessionToken: "issued-widget-session-token",
          })
        );
        return;
      }

      if (request.url === "/api/widget/chat") {
        if (parsedBody?.question === "Leak check") {
          response.writeHead(500, { "content-type": "application/json" });
          response.end(
            JSON.stringify({
              error:
                "private-benchmark-token private-vercel-bypass-secret",
            })
          );
          return;
        }
        response.writeHead(200, {
          "content-type": "application/json",
          "x-request-id": "json-request",
          "x-vercel-id": "bom1::bom1::json",
          "x-chat-cache": "MISS",
          "server-timing": "prepare;dur=120,total;dur=800",
        });
        response.end(
          JSON.stringify({
            answer: "Complete JSON answer",
            kind: "answer",
            available: true,
            citations: [{ index: 1, pageTitle: "Public", pageUrl: "https://example.test", chunkId: "private-id" }],
          })
        );
        return;
      }

      response.writeHead(200, {
        "content-type": "text/event-stream",
        "x-request-id": "sse-request",
        "x-vercel-id": "bom1::bom1::sse",
        "server-timing": "prepare;dur=90",
      });
      response.write('event: delta\ndata: {"text":"Hello "}\n\n');
      response.write('event: delta\ndata: {"text":"world"}\n\n');
      response.end(
        'event: done\ndata: {"kind":"answer","available":true,"citations":[],"timing":{"cacheStatus":"hit","llmMs":700,"sessionId":"must-not-leak"}}\n\n'
      );
    });
    await new Promise<void>((resolvePromise) =>
      server.listen(0, "127.0.0.1", () => resolvePromise())
    );
    const address = server.address() as AddressInfo;
    endpoint = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolvePromise, reject) =>
      server.close((error) => (error ? reject(error) : resolvePromise()))
    );
  });

  it("captures complete JSON visibility and sanitized citations", async () => {
    const result = await evaluateQuestion(
      {
        endpoint,
        orgId: "synthetic-org",
        widgetKey: "public-widget-key",
        benchmarkToken: "private-benchmark-token",
        vercelProtectionBypass: "private-vercel-bypass-secret",
        protocol: "json",
      },
      { index: 1, question: "Question", expectedKind: "answer", expectedCitation: true },
      { session: { sessionId: "session", visitorId: "visitor", sessionToken: "signed-session-token" } }
    );

    expect(result.failure).toBeNull();
    expect(result.visibleText).toBe("Complete JSON answer");
    expect(result.ttftMs).toBeTypeOf("number");
    expect(result.fullMs).toBeGreaterThanOrEqual(result.ttftMs ?? Number.POSITIVE_INFINITY);
    expect(result.cacheStatus).toBe("miss");
    expect(result.requestId).toBe("json-request");
    expect(result.vercelId).toBe("bom1::bom1::json");
    expect(result.citations[0]).not.toHaveProperty("chunkId");
    const request = observed.find((item) => item.url === "/api/widget/chat");
    expect(request).toBeDefined();
    if (!request?.body) throw new Error("JSON request was not captured");
    expect(request.sessionTokenHeader).toBe("signed-session-token");
    expect(request.benchmarkTokenHeader).toBe("private-benchmark-token");
    expect(request.vercelProtectionBypassHeader).toBe(
      "private-vercel-bypass-secret"
    );
    expect(request.body).not.toHaveProperty("sessionToken");
    expect(JSON.stringify(result)).not.toContain("private-benchmark-token");
    expect(JSON.stringify(result)).not.toContain("private-vercel-bypass-secret");
  });

  it("supports explicit variant-specific quality expectations", async () => {
    const item = {
      index: 5,
      question: "Thanks",
      expectedKind: "answer",
      expectedCitationByVariant: { legacy: true, candidate: false },
    };
    const common = {
      endpoint,
      orgId: "synthetic-org",
      widgetKey: "public-widget-key",
      protocol: "json",
    };

    const legacy = await evaluateQuestion(common, item, { variant: "legacy" });
    const candidate = await evaluateQuestion(common, item, { variant: "candidate" });

    expect(legacy.expectationFailures).toEqual([]);
    expect(candidate.expectationFailures).toEqual(["expected no citations"]);
  });

  it("forwards a token returned by session setup through X-Widget-Session", async () => {
    const config = {
      endpoint,
      orgId: "synthetic-org",
      widgetKey: "public-widget-key",
      vercelProtectionBypass: "private-session-bypass-secret",
      protocol: "json",
    };
    const session = await startVisitorSession(config, "token-test");
    expect(session.public.sessionTokenPresent).toBe(true);

    await evaluateQuestion(
      config,
      { index: 3, question: "Question", expectedKind: "answer", expectedCitation: true },
      { session }
    );
    const requests = observed.filter((item) => item.url === "/api/widget/chat");
    expect(requests.at(-1)?.sessionTokenHeader).toBe("issued-widget-session-token");
    const sessionRequests = observed.filter(
      (item) => item.url === "/api/widget/session"
    );
    expect(sessionRequests.at(-1)?.vercelProtectionBypassHeader).toBe(
      "private-session-bypass-secret"
    );
  });

  it("redacts both access secrets from endpoint failures", async () => {
    const result = await evaluateQuestion(
      {
        endpoint,
        orgId: "synthetic-org",
        widgetKey: "public-widget-key",
        benchmarkToken: "private-benchmark-token",
        vercelProtectionBypass: "private-vercel-bypass-secret",
        protocol: "json",
      },
      { index: 4, question: "Leak check" }
    );

    expect(result.failure).toContain("[redacted]");
    expect(JSON.stringify(result)).not.toContain("private-benchmark-token");
    expect(JSON.stringify(result)).not.toContain("private-vercel-bypass-secret");
  });

  it("captures SSE first-visible/full timing and authorized timing details", async () => {
    const result = await evaluateQuestion(
      {
        endpoint,
        orgId: "synthetic-org",
        widgetKey: "public-widget-key",
        protocol: "sse",
      },
      { index: 2, question: "Question", expectedKind: "answer", expectedCitation: false }
    );

    expect(result.failure).toBeNull();
    expect(result.visibleText).toBe("Hello world");
    expect(result.ttftMs).toBeTypeOf("number");
    expect(result.fullMs).toBeGreaterThanOrEqual(result.ttftMs ?? Number.POSITIVE_INFINITY);
    expect(result.cacheStatus).toBe("hit");
    expect(result.timingDetails).toMatchObject({ prepare: 90, cacheStatus: "hit", llmMs: 700 });
    expect(JSON.stringify(result.timingDetails)).not.toContain("must-not-leak");
  });

  it("summarizes visible latency and cache observations", () => {
    const summary = summarizeResults([
      {
        failure: null,
        kind: "answer",
        status: 200,
        ttfbMs: 100,
        ttftMs: 200,
        fullMs: 300,
        cacheStatus: "hit",
        expectationFailures: [],
        timingDetails: { prepare: 90 },
      },
    ]);
    expect(summary).toMatchObject({
      turns: 1,
      successful: 1,
      failures: 0,
      ttftP95Ms: 200,
      fullP95Ms: 300,
      cacheObserved: { hit: 1, miss: 0, skip: 0, unknown: 0 },
    });
  });
});
