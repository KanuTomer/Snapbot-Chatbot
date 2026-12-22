/** A provider call that ran past its application deadline. */
export class ProviderTimeoutError extends Error {
  readonly stage: string;
  readonly timeoutMs: number;

  constructor(stage: string, timeoutMs: number) {
    super(`Gemini ${stage} request timed out after ${timeoutMs} ms`);
    this.name = "ProviderTimeoutError";
    this.stage = stage;
    this.timeoutMs = timeoutMs;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("The operation was aborted.", "AbortError");
}

/**
 * Runs a provider call with its own abort signal, which fires when the
 * deadline passes or when `outer` (the client request) aborts. The returned
 * promise settles at the deadline even if the SDK ignores the signal, so a
 * stalled call can never hold the request open.
 */
export function withProviderDeadline<T>(
  stage: string,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
  outer?: AbortSignal
): Promise<T> {
  if (outer?.aborted) return Promise.reject(abortReason(outer));

  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      outer?.removeEventListener("abort", onOuterAbort);
    };
    const timer = setTimeout(() => {
      const error = new ProviderTimeoutError(stage, timeoutMs);
      controller.abort(error);
      cleanup();
      reject(error);
    }, timeoutMs);
    const onOuterAbort = () => {
      const error = abortReason(outer!);
      controller.abort(error);
      cleanup();
      reject(error);
    };
    outer?.addEventListener("abort", onOuterAbort, { once: true });

    run(controller.signal).then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      }
    );
  });
}
