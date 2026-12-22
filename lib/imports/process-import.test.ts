import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const mocks = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  nextId: 0,
  crawlWebsite: vi.fn(),
  indexImportJob: vi.fn(),
  resolveApiKey: vi.fn(),
  parseUploadedFile: vi.fn(),
}));

// A minimal in-memory stand-in for the Supabase query builder: enough for
// select/insert/update/delete with eq/neq/lt/in filters.
function fakeClient() {
  return {
    from(table: string) {
      const filters: ((row: Row) => boolean)[] = [];
      let op: "select" | "insert" | "update" | "delete" = "select";
      let payload: Row | Row[] | undefined;
      let returning = false;

      const rows = () => (mocks.tables[table] ??= []);
      const matches = (row: Row) => filters.every((filter) => filter(row));

      function run(): { data: unknown; error: null } {
        if (op === "insert") {
          const inserted = (Array.isArray(payload) ? payload : [payload!]).map((row) => ({
            id: `${table}-${++mocks.nextId}`,
            ...row,
          }));
          rows().push(...inserted);
          return { data: returning ? inserted : null, error: null };
        }
        const matched = rows().filter(matches);
        if (op === "update") matched.forEach((row) => Object.assign(row, payload));
        if (op === "delete") mocks.tables[table] = rows().filter((row) => !matches(row));
        return { data: op === "select" || returning ? matched : null, error: null };
      }

      const query = {
        select() {
          if (op !== "select") returning = true;
          return query;
        },
        insert(value: Row | Row[]) {
          op = "insert";
          payload = value;
          return query;
        },
        update(value: Row) {
          op = "update";
          payload = value;
          return query;
        },
        delete() {
          op = "delete";
          return query;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return query;
        },
        neq(column: string, value: unknown) {
          filters.push((row) => row[column] !== value);
          return query;
        },
        lt(column: string, value: string) {
          filters.push((row) => String(row[column]) < value);
          return query;
        },
        in(column: string, values: unknown[]) {
          filters.push((row) => values.includes(row[column]));
          return query;
        },
        async single() {
          const { data } = run();
          const list = data as Row[];
          return { data: list[0] ?? null, error: list[0] ? null : { message: "not found" } };
        },
        then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          return Promise.resolve(run()).then(resolve, reject);
        },
      };
      return query;
    },
    storage: {
      from: () => ({
        download: async () => ({ data: { arrayBuffer: async () => new ArrayBuffer(4) }, error: null }),
      }),
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeClient() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeClient() }));
vi.mock("@/lib/firecrawl/client", () => ({
  crawlWebsite: mocks.crawlWebsite,
  extractPageUrl: (metadata?: { url?: string }) => metadata?.url ?? null,
  extractPageTitle: (title?: string) => title ?? null,
}));
vi.mock("@/lib/rag/index-content", () => ({ indexImportJob: mocks.indexImportJob }));
vi.mock("@/lib/providers/resolver", () => ({ resolveApiKey: mocks.resolveApiKey }));
vi.mock("@/lib/providers/report-provider-error", () => ({ reportProviderErrorAwait: vi.fn() }));
vi.mock("@/lib/imports/parse-file", () => ({ parseUploadedFile: mocks.parseUploadedFile }));

import { processImportJob, resyncImportJob } from "@/lib/imports/process-import";

const ORG = "org-1";

function job(id: string) {
  return mocks.tables.import_jobs.find((row) => row.id === id)!;
}

function pageIdsOf(jobId: string) {
  return (mocks.tables.imported_pages ?? [])
    .filter((page) => page.import_job_id === jobId)
    .map((page) => page.id);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.nextId = 0;
  mocks.tables = { import_jobs: [], imported_pages: [] };
  mocks.resolveApiKey.mockResolvedValue("key");
  mocks.indexImportJob.mockResolvedValue(3);
  mocks.crawlWebsite.mockResolvedValue([
    { markdown: "new a", metadata: { url: "https://example.com/a", title: "A" } },
    { markdown: "new b", metadata: { url: "https://example.com/b", title: "B" } },
  ]);
  mocks.parseUploadedFile.mockResolvedValue({ content: "file text" });
});

describe("website resync", () => {
  beforeEach(() => {
    mocks.tables.import_jobs.push({
      id: "web-1",
      organization_id: ORG,
      source_type: "website",
      source_url: "https://example.com",
      status: "completed",
    });
    mocks.tables.imported_pages.push(
      { id: "old-1", import_job_id: "web-1", url: "https://example.com/a" },
      { id: "old-2", import_job_id: "web-1", url: "https://example.com/old" }
    );
  });

  it("replaces the old pages only after the new ones are indexed", async () => {
    await resyncImportJob("web-1");

    const indexedIds = mocks.indexImportJob.mock.calls[0][2].pageIds as string[];
    expect(indexedIds).toHaveLength(2);
    expect(indexedIds).not.toContain("old-1");
    expect(pageIdsOf("web-1").sort()).toEqual([...indexedIds].sort());
    expect(job("web-1")).toMatchObject({ status: "completed", page_count: 2, error_message: null });
  });

  it("keeps the old pages when indexing throws", async () => {
    mocks.indexImportJob.mockRejectedValue(new Error("embedding quota"));

    await resyncImportJob("web-1");

    expect(pageIdsOf("web-1")).toEqual(["old-1", "old-2"]);
    expect(job("web-1")).toMatchObject({ status: "failed", page_count: 2 });
    expect(job("web-1").error_message).toContain("previous content is still active");
  });

  it("keeps the old pages when indexing produces no chunks", async () => {
    mocks.indexImportJob.mockResolvedValue(0);

    await resyncImportJob("web-1");

    expect(pageIdsOf("web-1")).toEqual(["old-1", "old-2"]);
    expect(job("web-1").status).toBe("failed");
  });
});

describe("first website crawl", () => {
  beforeEach(() => {
    mocks.tables.import_jobs.push({
      id: "web-2",
      organization_id: ORG,
      source_type: "website",
      source_url: "https://example.com",
      status: "pending",
    });
  });

  it("is completed only once indexed", async () => {
    await processImportJob("web-2");
    expect(job("web-2")).toMatchObject({ status: "completed", page_count: 2 });
  });

  it("saves a page once when the crawl returns it again", async () => {
    mocks.crawlWebsite.mockResolvedValue([
      { markdown: "home", metadata: { url: "https://example.com", title: "Home" } },
      { markdown: "home", metadata: { url: "https://example.com/?ref=x", title: "Home" } },
      { markdown: "about", metadata: { url: "https://example.com/about", title: "About" } },
      { markdown: "about v2", metadata: { url: "https://example.com/about", title: "About" } },
    ]);

    await processImportJob("web-2");

    const urls = mocks.tables.imported_pages.map((page) => page.url);
    expect(urls).toEqual(["https://example.com", "https://example.com/about"]);
    expect(job("web-2")).toMatchObject({ status: "completed", page_count: 2 });
  });

  it("fails, keeping the pages for a re-sync, when indexing fails", async () => {
    mocks.indexImportJob.mockRejectedValue(new Error("embedding quota"));

    await processImportJob("web-2");

    expect(job("web-2").status).toBe("failed");
    expect(pageIdsOf("web-2")).toHaveLength(2);
  });

  it("fails instead of staying pending when the provider key can't be resolved", async () => {
    mocks.resolveApiKey.mockRejectedValue(new Error("No Gemini key configured"));

    await processImportJob("web-2");

    expect(job("web-2")).toMatchObject({ status: "failed", error_message: "No Gemini key configured" });
  });
});

describe("file replacement", () => {
  function fileJob(id: string, createdAt: string, status: string) {
    return {
      id,
      organization_id: ORG,
      source_type: "file",
      source_url: "prices.txt",
      file_path: `${ORG}/${id}.txt`,
      file_type: "txt",
      source_key: "prices.txt",
      status,
      created_at: createdAt,
    };
  }

  beforeEach(() => {
    mocks.tables.import_jobs.push(
      fileJob("file-old", "2026-10-20T10:00:00.000Z", "completed"),
      fileJob("file-new", "2026-10-22T10:00:00.000Z", "pending")
    );
    mocks.tables.imported_pages.push({ id: "old-page", import_job_id: "file-old" });
  });

  it("removes the older version once the new one is indexed", async () => {
    await processImportJob("file-new");

    expect(job("file-new")).toMatchObject({ status: "completed", page_count: 1 });
    expect(mocks.tables.import_jobs.map((row) => row.id)).toEqual(["file-new"]);
  });

  it("keeps the older version when indexing fails", async () => {
    mocks.indexImportJob.mockRejectedValue(new Error("embedding quota"));

    await processImportJob("file-new");

    expect(job("file-new").status).toBe("failed");
    expect(job("file-new").error_message).toContain("earlier version of this file is still active");
    expect(job("file-old").status).toBe("completed");
  });

  it("keeps the older version when indexing produces no chunks", async () => {
    mocks.indexImportJob.mockResolvedValue(0);

    await processImportJob("file-new");

    expect(job("file-new").status).toBe("failed");
    expect(job("file-old").status).toBe("completed");
  });

  it("never removes a newer upload that is still in progress", async () => {
    mocks.tables.import_jobs.push(fileJob("file-newer", "2026-10-22T11:00:00.000Z", "processing"));

    await processImportJob("file-new");

    expect(mocks.tables.import_jobs.map((row) => row.id).sort()).toEqual(["file-new", "file-newer"]);
  });
});
