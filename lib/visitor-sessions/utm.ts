export type UtmParams = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
};

function readParam(url: URL, key: string): string | null {
  const value = url.searchParams.get(key);
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 500) : null;
}

export function parseUtmFromUrls(
  ...urls: Array<string | null | undefined>
): UtmParams {
  const empty: UtmParams = {
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_term: null,
    utm_content: null,
  };

  for (const raw of urls) {
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const params: UtmParams = {
        utm_source: readParam(url, "utm_source"),
        utm_medium: readParam(url, "utm_medium"),
        utm_campaign: readParam(url, "utm_campaign"),
        utm_term: readParam(url, "utm_term"),
        utm_content: readParam(url, "utm_content"),
      };
      if (
        params.utm_source ||
        params.utm_medium ||
        params.utm_campaign ||
        params.utm_term ||
        params.utm_content
      ) {
        return params;
      }
    } catch {
      /* ignore invalid URLs */
    }
  }

  return empty;
}
