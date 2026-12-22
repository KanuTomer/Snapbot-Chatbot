import type { ApiProvider } from "@/types";

export class ProviderError extends Error {
  readonly provider: ApiProvider;
  readonly operation: string;

  constructor(
    provider: ApiProvider,
    operation: string,
    cause: unknown
  ) {
    const message =
      cause instanceof Error ? cause.message : String(cause ?? "Unknown error");
    super(message);
    this.name = "ProviderError";
    this.provider = provider;
    this.operation = operation;
    if (cause instanceof Error && cause.stack) {
      this.stack = cause.stack;
    }
  }
}

export function isProviderError(error: unknown): error is ProviderError {
  return error instanceof ProviderError;
}

export function wrapProviderError(
  provider: ApiProvider,
  operation: string,
  error: unknown
): ProviderError {
  if (error instanceof ProviderError) return error;
  return new ProviderError(provider, operation, error);
}

/** Map configuration/key errors to provider failures for alerting. */
export function classifyProviderFailure(error: unknown): ProviderError | null {
  if (error instanceof ProviderError) return error;
  if (!(error instanceof Error)) return null;

  const message = error.message.toLowerCase();
  if (
    message.includes("firecrawl") ||
    message.includes("provider keys")
  ) {
    return new ProviderError("firecrawl", "key_resolution", error);
  }
  if (message.includes("openai")) {
    return new ProviderError("openai", "key_resolution", error);
  }
  if (
    message.includes("gemini") ||
    message.includes("api key") ||
    message.includes("embedding")
  ) {
    return new ProviderError("gemini", "key_resolution", error);
  }

  return null;
}
