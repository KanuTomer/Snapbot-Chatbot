const TELEGRAM_API_BASE = "https://api.telegram.org";

export type SendTelegramMessageResult =
  | { ok: true }
  | { ok: false; error: string };

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function getTelegramBotUsername(): string | null {
  return process.env.TELEGRAM_BOT_USERNAME?.trim() || null;
}

type TelegramApiResponse = {
  ok?: boolean;
  description?: string;
};

/**
 * Sends a message via the shared Telegram bot (Bot API `sendMessage`).
 * One bot serves every organization; the destination is always a specific
 * `chatId` bound to an org through the /start connect flow.
 */
export async function sendTelegramMessage(
  chatId: string,
  text: string
): Promise<SendTelegramMessageResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is not configured" };
  }

  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await response.json().catch(() => null)) as TelegramApiResponse | null;

    if (!response.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.description || `Telegram API error (${response.status})`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Telegram request failed",
    };
  }
}

export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
