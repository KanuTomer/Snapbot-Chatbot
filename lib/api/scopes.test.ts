import { describe, expect, it } from "vitest";

import {
  assertApiScope,
  ApiScopeError,
  isApiScopeError,
} from "@/lib/api/scopes";
import type { OrgApiCaller } from "@/lib/api/programmatic-auth";

function caller(scopes: string[]): OrgApiCaller {
  return { userId: "u1", auth: "bearer", scopes, tokenId: "t1" };
}

describe("assertApiScope", () => {
  it("allows when scope is present", () => {
    expect(() => assertApiScope(caller(["read", "chat"]), "read")).not.toThrow();
    expect(() => assertApiScope(caller(["read", "chat"]), "chat")).not.toThrow();
  });

  it("throws ApiScopeError when scope is missing", () => {
    expect(() => assertApiScope(caller(["read"]), "chat")).toThrow(ApiScopeError);
    try {
      assertApiScope(caller(["chat"]), "read");
    } catch (error) {
      expect(isApiScopeError(error)).toBe(true);
      if (isApiScopeError(error)) {
        expect(error.status).toBe(403);
        expect(error.toJSON().code).toBe("INSUFFICIENT_SCOPE");
      }
    }
  });
});
