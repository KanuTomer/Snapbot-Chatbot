import { describe, expect, it } from "vitest";

import {
  ChatPreparationError,
  parsePreparedWidgetChat,
} from "@/lib/chat/runtime-context";

describe("parsePreparedWidgetChat", () => {
  it("accepts an RPC object", () => {
    expect(parsePreparedWidgetChat({ authorized: true, allowed: true })).toEqual({
      authorized: true,
      allowed: true,
    });
  });

  it("rejects invalid RPC output", () => {
    expect(() => parsePreparedWidgetChat(null)).toThrow(ChatPreparationError);
  });
});
