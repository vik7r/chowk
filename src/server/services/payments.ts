import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { AppError } from "@/server/http/handler";
import { logger } from "@/lib/logger";
import { notify } from "./notifications";
import { audit } from "./audit";
import { advanceOrder } from "./orders";

/**
 * Payments.
 *
 * The browser is never the source of truth for whether money moved. The
 * client's success callback only navigates; the order is marked paid when a
 * signed webhook says so, and only then.
 */

export async function createPaymentIntent(paymentId: string) {
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    include: { order: { select: { orderNumber: true, userId: true } } },
  });
  if (!payment) throw new AppError("We couldn't find that payment.", 404, "NOT_FOUND");
  if (payment.method === "COD") return { provider: "cod" as const, providerOrderId: null };

  const keyId = process.env.PAYMENT_KEY_ID;
  const keySecret = process.env.PAYMENT_SECRET;
  if (!keyId || !keySecret) {
    throw new AppError(
      "Online payment isn't configured on this deployment. Choose cash on delivery.",
      503,
      "PAYMENT_UNCONFIGURED",
    );
  }

  const Razorpay = (await import("razorpay")).default;
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });

  const providerOrder = await client.orders.create({
    amount: payment.amountPaise,
    currency: "INR",
    receipt: payment.order.orderNumber,
    notes: { paymentId: payment.id },
  });

  await db.payment.update({
    where: { id: payment.id },
    data: { providerOrderId: providerOrder.id, status: "CREATED" },
  });

  return {
    provider: "razorpay" as const,
    providerOrderId: providerOrder.id,
    keyId,
    amountPaise: payment.amountPaise,
  };
}

/** Constant-time HMAC comparison. A `!==` here is a timing oracle. */
export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Webhook processing. Idempotent by construction: the provider's event id is
 * a unique column, so a retry or duplicate delivery collides on insert and
 * exits before touching an order. Providers retry aggressively — this path
 * gets called more than once for the same event as a matter of routine.
 */
export async function handleWebhook(params: {
  providerEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}) {
  const existing = await db.webhookEvent.findUnique({
    where: { provider_providerEventId: { provider: "razorpay", providerEventId: params.providerEventId } },
  });
  if (existing?.processedAt) {
    logger.info("webhook_duplicate_ignored", { eventId: params.providerEventId, type: params.eventType });
    return { duplicate: true };
  }

  const event = existing ?? (await db.webhookEvent.create({
    data: {
      provider: "razorpay",
      providerEventId: params.providerEventId,
      eventType: params.eventType,
      payload: params.payload as never,
    },
  }));

  try {
    switch (params.eventType) {
      case "payment.captured":
        await onCaptured(params.payload);
        break;
      case "payment.failed":
        await onFailed(params.payload);
        break;
      case "refund.processed":
        await onRefunded(params.payload);
        break;
      default:
        logger.info("webhook_unhandled_type", { type: params.eventType });
    }
    await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } });
    return { duplicate: false };
  } catch (error) {
    // Left unprocessed on purpose so the provider's retry picks it up again.
    await db.webhookEvent.update({ where: { id: event.id }, data: { error: String(error) } });
    logger.error("webhook_processing_failed", { eventId: params.providerEventId, error: String(error) });
    throw error;
  }
}

function entity(payload: Record<string, unknown>) {
  const p = payload as { payload?: { payment?: { entity?: Record<string, unknown> }; refund?: { entity?: Record<string, unknown> } } };
  return p.payload?.payment?.entity ?? p.payload?.refund?.entity ?? {};
}

async function onCaptured(payload: Record<string, unknown>) {
  const e = entity(payload);
  const providerOrderId = e.order_id as string;
  const providerPaymentId = e.payment_id as string | undefined ?? e.id as string;
  const amount = Number(e.amount ?? 0);

  const payment = await db.payment.findUnique({
    where: { providerOrderId },
    include: { order: { include: { store: { select: { name: true, retailer: { select: { userId: true } } } } } } },
  });
  if (!payment) {
    logger.warn("webhook_payment_not_found", { providerOrderId });
    return;
  }
  if (payment.status === "CAPTURED") return;

  // The amount is checked against our own record, never trusted from the hook.
  if (amount !== payment.amountPaise) {
    logger.error("webhook_amount_mismatch", {
      paymentId: payment.id, expected: payment.amountPaise, received: amount,
    });
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: "Amount did not match the order total" },
    });
    return;
  }

  await db.payment.update({
    where: { id: payment.id },
    data: { status: "CAPTURED", providerPaymentId, metadata: { method: e.method } as never },
  });

  await Promise.allSettled([
    notify({
      userId: payment.order.userId,
      type: "ORDER_PLACED",
      title: "Payment received",
      body: `${payment.order.store.name} has your order.`,
      href: `/orders/${payment.orderId}`,
    }),
    audit({
      action: "PAYMENT_CAPTURED", entity: "Payment", entityId: payment.id,
      after: { amountPaise: amount, providerPaymentId },
    }),
  ]);
}

async function onFailed(payload: Record<string, unknown>) {
  const e = entity(payload);
  const payment = await db.payment.findUnique({
    where: { providerOrderId: e.order_id as string },
    include: { order: true },
  });
  if (!payment || payment.status === "CAPTURED") return;

  await db.payment.update({
    where: { id: payment.id },
    data: { status: "FAILED", failureReason: (e.error_description as string) ?? "Payment declined" },
  });

  await notify({
    userId: payment.order.userId,
    type: "PAYMENT_FAILED",
    title: "Payment didn't go through",
    body: "Your items are held for 15 minutes. Try again to keep the order.",
    href: `/orders/${payment.orderId}`,
  });
}

async function onRefunded(payload: Record<string, unknown>) {
  const e = entity(payload);
  const payment = await db.payment.findUnique({ where: { providerPaymentId: e.payment_id as string } });
  if (!payment) return;

  const refunded = Number(e.amount ?? 0);
  const total = payment.refundedPaise + refunded;

  await db.payment.update({
    where: { id: payment.id },
    data: {
      refundedPaise: total,
      status: total >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED",
    },
  });

  await audit({
    action: "PAYMENT_REFUNDED", entity: "Payment", entityId: payment.id,
    after: { refundedPaise: total },
  });
}

/**
 * Releases stock for orders whose payment never completed. Run on a schedule
 * — without it, an abandoned checkout holds inventory for ever.
 */
export async function expireStalePayments(olderThanMins = 15) {
  const cutoff = new Date(Date.now() - olderThanMins * 60_000);
  const stale = await db.order.findMany({
    where: {
      status: "PENDING",
      createdAt: { lt: cutoff },
      payments: { every: { status: { in: ["CREATED", "FAILED"] }, method: { not: "COD" } } },
    },
    select: { id: true, userId: true },
    take: 200,
  });

  for (const order of stale) {
    await advanceOrder({
      orderId: order.id,
      to: "FAILED",
      actor: { id: "system", role: "SUPER_ADMIN" } as never,
      reason: "Payment not completed in time",
    }).catch((error) => logger.error("expire_stale_failed", { orderId: order.id, error: String(error) }));
  }
  return stale.length;
}
