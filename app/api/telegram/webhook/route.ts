import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { sendTelegramMessage } from "@/lib/notifications/telegram";

type TelegramUpdate = {
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
};

/**
 * Shared bot webhook. Telegram always expects a 200 response regardless of
 * outcome, so every branch below returns { ok: true } and only differs in
 * the confirmation message sent back to the chat.
 */
export async function POST(request: Request) {
  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  const text = update.message?.text?.trim();

  if (chatId === undefined || chatId === null || !text || !text.startsWith("/start")) {
    return NextResponse.json({ ok: true });
  }

  const chatIdStr = String(chatId);
  const token = text.slice("/start".length).trim().split(/\s+/)[0] || null;

  if (!token) {
    await sendTelegramMessage(
      chatIdStr,
      "Send /start followed by the connect link from your SnapBot dashboard (Settings \u2192 Integrations) to link this chat."
    ).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();
  const { data: integration } = await admin
    .from("telegram_integrations")
    .select("organization_id, connect_token_expires_at")
    .eq("connect_token", token)
    .maybeSingle();

  if (!integration) {
    await sendTelegramMessage(
      chatIdStr,
      "This connect link is invalid. Generate a new one from Settings \u2192 Integrations."
    ).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  const expiresAt = integration.connect_token_expires_at
    ? new Date(integration.connect_token_expires_at).getTime()
    : NaN;

  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    // Single-use tokens are cleared whether they bind successfully or expire.
    await admin
      .from("telegram_integrations")
      .update({ connect_token: null, connect_token_expires_at: null })
      .eq("organization_id", integration.organization_id);

    await sendTelegramMessage(
      chatIdStr,
      "This connect link has expired. Generate a new one from Settings \u2192 Integrations."
    ).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  await admin
    .from("telegram_integrations")
    .update({
      chat_id: chatIdStr,
      is_active: true,
      connect_token: null,
      connect_token_expires_at: null,
    })
    .eq("organization_id", integration.organization_id);

  await sendTelegramMessage(
    chatIdStr,
    "\u2705 Telegram connected. You'll receive hot lead alerts here."
  ).catch(() => {});

  return NextResponse.json({ ok: true });
}

export async function GET() {
  return NextResponse.json({ ok: true });
}
