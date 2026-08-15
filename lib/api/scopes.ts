import type { OrgApiCaller } from "@/lib/api/programmatic-auth";

export const API_SCOPES = ["read", "chat"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export class ApiScopeError extends Error {
  readonly status = 403;
  readonly scope: ApiScope;

  constructor(scope: ApiScope) {
    super(`This token does not have the "${scope}" scope`);
    this.name = "ApiScopeError";
    this.scope = scope;
  }

  toJSON() {
    return {
      error: "forbidden",
      code: "INSUFFICIENT_SCOPE",
      message: this.message,
      requiredScope: this.scope,
    };
  }
}

export function assertApiScope(caller: OrgApiCaller, scope: ApiScope): void {
  if (!caller.scopes.includes(scope)) {
    throw new ApiScopeError(scope);
  }
}

export function isApiScopeError(error: unknown): error is ApiScopeError {
  return error instanceof ApiScopeError;
}
