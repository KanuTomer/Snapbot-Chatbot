import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { processQueuedChatPostprocess } from "@/lib/chat/postprocess-worker";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || secret.length < 32 || !authorization) return false;
  return timingSafeEqual(
    createHash("sha256").update(authorization).digest(),
    createHash("sha256").update(`Bearer ${secret}`).digest()
  );
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await processQueuedChatPostprocess(10);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[chat-postprocess] worker failed", error);
    return NextResponse.json(
      { error: "Post-processing temporarily unavailable" },
      { status: 503 }
    );
  }
}
