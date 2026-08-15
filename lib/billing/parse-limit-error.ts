import type { LimitCode } from "@/lib/billing/errors";

export type ParsedLimitError = {
  code: LimitCode;
  message: string;
  upgradeUrl: string;
};

export function parseLimitErrorBody(body: unknown): ParsedLimitError | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (record.error !== "limit_exceeded") return null;
  if (typeof record.message !== "string") return null;
  if (typeof record.code !== "string") return null;

  return {
    code: record.code as LimitCode,
    message: record.message,
    upgradeUrl:
      typeof record.upgradeUrl === "string" ? record.upgradeUrl : "/billing",
  };
}

export async function parseLimitErrorResponse(
  response: Response
): Promise<ParsedLimitError | null> {
  if (response.status !== 402) return null;
  try {
    const body = await response.json();
    return parseLimitErrorBody(body);
  } catch {
    return null;
  }
}
