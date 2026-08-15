export type LimitCode =
  | "CHATBOTS"
  | "WEBSITES"
  | "MESSAGES"
  | "PAGES"
  | "CRAWLS"
  | "RESYNCS"
  | "FAQ_GENERATIONS"
  | "CREDITS"
  | "TRIAL_EXPIRED"
  | "SUBSCRIPTION_INACTIVE"
  | "MAINTENANCE"
  | "SUSPENDED"
  | "API_KEY_REQUIRED"
  | "TEAM_MEMBERS";

export class UsageLimitError extends Error {
  readonly code: LimitCode;
  readonly upgradeUrl = "/billing";
  readonly status = 402;

  constructor(code: LimitCode, message: string) {
    super(message);
    this.name = "UsageLimitError";
    this.code = code;
  }

  toJSON() {
    return {
      error: "limit_exceeded",
      code: this.code,
      message: this.message,
      upgradeUrl: this.upgradeUrl,
    };
  }
}

export function isUsageLimitError(error: unknown): error is UsageLimitError {
  return error instanceof UsageLimitError;
}
