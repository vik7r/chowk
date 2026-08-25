import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature, handleWebhook } from "@/server/services/payments";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { logger } from "@/lib/logger";

// Signature is computed over the exact bytes received, so the body must not
// be parsed before verification.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  try {
    rateLimit(limitKey("webhook", req.headers.get("x-forwarded-for") ?? "provider"), LIMITS.webhook);
  } catch {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (!verifyWebhookSignature(raw, signature)) {
    logger.warn("webhook_signature_rejected", { signaturePresent: Boolean(signature) });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
  }

  const eventId = req.headers.get("x-razorpay-event-id") ?? (payload.id as string);
  const eventType = payload.event as string;
  if (!eventId || !eventType) {
    return NextResponse.json({ error: "Missing event id or type" }, { status: 400 });
  }

  try {
    const result = await handleWebhook({ providerEventId: eventId, eventType, payload });
    return NextResponse.json({ received: true, duplicate: result.duplicate });
  } catch {
    // A 500 tells the provider to retry, which is what we want — the event is
    // stored unprocessed and will be picked up on redelivery.
    return NextResponse.json({ error: "Processing failed, retry" }, { status: 500 });
  }
}
