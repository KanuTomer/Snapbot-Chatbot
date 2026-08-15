import { NextResponse } from "next/server";

import {
  checkAuthFailRateLimit,
  rateLimitResponse,
} from "@/lib/api/rate-limit";
import { getClientIp } from "@/lib/api/programmatic-auth";
import { sendContactEmail } from "@/lib/email/send-contact-email";
import { contactFormSchema } from "@/lib/validations/contact";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rateLimit = await checkAuthFailRateLimit(ip);
  if (!rateLimit.allowed) {
    return rateLimitResponse(rateLimit.retryAfterSeconds);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = contactFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  if (parsed.data.website?.trim()) {
    return NextResponse.json({ ok: true });
  }

  const result = await sendContactEmail({
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    subject: parsed.data.subject,
    message: parsed.data.message,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Failed to send message" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, devMode: result.devMode ?? false });
}
