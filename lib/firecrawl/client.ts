import {
  FIRECRAWL_KEY_REQUIRED,
  requireProvidedApiKey,
} from "@/lib/providers/require-api-key";
import { wrapProviderError } from "@/lib/providers/provider-error";

const FIRECRAWL_API_URL = "https://api.firecrawl.dev/v1";
const CRAWL_PAGE_LIMIT = 10;
const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 60;

export type FirecrawlPage = {
  markdown?: string;
  metadata?: {
    title?: string | string[];
    sourceURL?: string;
    url?: string;
  };
};

type CrawlStartResponse = {
  success: boolean;
  id?: string;
  error?: string;
};

type CrawlStatusResponse = {
  success: boolean;
  status: "scraping" | "completed" | "failed";
  data?: FirecrawlPage[];
  error?: string;
};

export async function startCrawl(url: string, apiKey: string): Promise<string> {
  const key = requireProvidedApiKey(apiKey, FIRECRAWL_KEY_REQUIRED);
  const response = await fetch(`${FIRECRAWL_API_URL}/crawl`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      url,
      limit: CRAWL_PAGE_LIMIT,
      // `/?ref=x` and `/` are the same page; without this they use up the page limit.
      ignoreQueryParameters: true,
      scrapeOptions: {
        formats: ["markdown"],
      },
    }),
  });

  const data = (await response.json()) as CrawlStartResponse;

  if (!response.ok || !data.success || !data.id) {
    throw new Error(data.error ?? "Failed to start website crawl");
  }

  return data.id;
}

export async function getCrawlStatus(
  crawlId: string,
  apiKey: string
): Promise<CrawlStatusResponse> {
  const key = requireProvidedApiKey(apiKey, FIRECRAWL_KEY_REQUIRED);
  const response = await fetch(`${FIRECRAWL_API_URL}/crawl/${crawlId}`, {
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });

  const data = (await response.json()) as CrawlStatusResponse;

  if (!response.ok) {
    throw new Error(data.error ?? "Failed to get crawl status");
  }

  return data;
}

export function extractPageTitle(
  title: string | string[] | undefined
): string | null {
  if (!title) return null;
  if (Array.isArray(title)) return title[0] ?? null;
  return title;
}

export function extractPageUrl(
  metadata: FirecrawlPage["metadata"]
): string | null {
  if (!metadata) return null;
  return metadata.sourceURL ?? metadata.url ?? null;
}

export async function crawlWebsite(
  url: string,
  apiKey: string
): Promise<FirecrawlPage[]> {
  try {
    const crawlId = await startCrawl(url, apiKey);

    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      const status = await getCrawlStatus(crawlId, apiKey);

      if (status.status === "completed") {
        return status.data ?? [];
      }

      if (status.status === "failed") {
        throw new Error(status.error ?? "Website crawl failed");
      }

      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }

    throw new Error("Website crawl timed out");
  } catch (error) {
    throw wrapProviderError("firecrawl", "crawl", error);
  }
}
