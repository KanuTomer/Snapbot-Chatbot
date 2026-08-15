import { after } from "next/server";

import { isChatHistoryEnabled } from "@/lib/chat-history/feature-flag";
import {
  persistChatTurn,
  type PersistChatTurnInput,
} from "@/lib/chat-history/persist";

export function scheduleChatHistorySave(input: PersistChatTurnInput): void {
  if (!isChatHistoryEnabled()) return;

  after(async () => {
    try {
      await persistChatTurn(input);
    } catch (error) {
      console.error("[chat-history] persist failed", error);
    }
  });
}
