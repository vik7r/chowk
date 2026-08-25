import { db } from "@/lib/db";
import { AppError, notFound } from "@/server/http/handler";
import {
  canTransition, releasesInventory, consumesInventory, label,
  type OrderStatus, type Role, type Fulfilment,
} from "@/lib/orders/state-machine";
import { releaseReservation, consumeReservation, warnLowStock } from "./inventory";
import { notify } from "./notifications";
import { audit } from "./audit";
import { assertOwnership } from "@/lib/rbac/permissions";
import type { Actor } from "@/lib/auth/context";

const TIMESTAMP_FIELD: Partial<Record<OrderStatus, string>> = {
  CONFIRMED: "confirmedAt",
  OUT_FOR_DELIVERY: "dispatchedAt",
  READY_FOR_PICKUP: "dispatchedAt",
  DELIVERED: "deliveredAt",
  CANCELLED: "cancelledAt",
};

/**
 * The only way an order's status ever changes. Validates the transition
 * against the state machine, moves inventory to match, records an event and
 * an audit row, and notifies whoever is waiting — all in one transaction.
 */
export async function advanceOrder(params: {
  orderId: string;
  to: OrderStatus;
  actor: Actor;
  reason?: string;
}) {
  const { orderId, to, actor } = params;

  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        store: { select: { name: true, retailer: { select: { userId: true } } } },
        user: { select: { id: true, name: true } },
      },
    });
    if (!order) throw notFound("that order");

    // Authorisation, layered: a customer must own it, a retailer must own the
    // shop, an admin may touch any.
    if (actor.role === "CUSTOMER") assertOwnership(actor, order.userId);
    if (actor.role === "RETAILER") assertOwnership(actor, order.store.retailer.userId);

    const from = order.status as OrderStatus;
    if (from === to) throw new AppError(`This order is already ${label(to)}.`, 409, "NO_CHANGE");

    const check = canTransition(from, to, actor.role as Role, order.fulfilment as Fulfilment);
    if (!check.allowed) throw new AppError(check.reason, 409, "INVALID_TRANSITION");

    if (to === "CANCELLED" && !params.reason && actor.role === "CUSTOMER") {
      throw new AppError("Tell us why you're cancelling.", 400, "REASON_REQUIRED");
    }

    let lowStock: Awaited<ReturnType<typeof consumeReservation>> = [];
    if (releasesInventory(to)) await releaseReservation(tx, order.id, actor.id);
    if (consumesInventory(to)) lowStock = await consumeReservation(tx, order.id, actor.id);

    const timestampField = TIMESTAMP_FIELD[to];
    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: to,
        ...(timestampField ? { [timestampField]: new Date() } : {}),
        ...(to === "CANCELLED" ? { cancelReason: params.reason ?? null } : {}),
      },
    });

    await tx.orderEvent.create({
      data: { orderId: order.id, from, to, actorId: actor.id, actorRole: actor.role, note: params.reason },
    });

    return { order: updated, from, lowStock, previous: order };
  }).then(async ({ order, from, lowStock, previous }) => {
    const customerCopy: Partial<Record<OrderStatus, { title: string; body: string }>> = {
      CONFIRMED: { title: `${previous.store.name} confirmed your order`, body: "They're getting it ready." },
      PROCESSING: { title: "Your order is being packed", body: `${previous.store.name} is on it.` },
      READY_FOR_PICKUP: { title: "Ready for pickup", body: `Collect from ${previous.store.name}.` },
      OUT_FOR_DELIVERY: { title: "On the way", body: "Your order has left the shop." },
      DELIVERED: { title: "Delivered", body: "Tell others how it went — leave a review." },
      CANCELLED: { title: "Order cancelled", body: params.reason ?? "Any payment will be refunded." },
      REFUNDED: { title: "Refund issued", body: "It'll reach your account in 5–7 working days." },
    };

    const copy = customerCopy[order.status as OrderStatus];
    await Promise.allSettled([
      copy &&
        notify({
          userId: previous.userId,
          type: order.status === "CANCELLED" ? "ORDER_CANCELLED" : "ORDER_CONFIRMED",
          title: copy.title,
          body: copy.body,
          href: `/orders/${order.id}`,
        }),
      order.status === "CANCELLED" &&
        actor.role === "CUSTOMER" &&
        notify({
          userId: previous.store.retailer.userId,
          type: "ORDER_CANCELLED",
          title: `${previous.orderNumber} was cancelled`,
          body: params.reason ?? "The customer cancelled.",
          href: `/dashboard/orders/${order.id}`,
        }),
      audit({
        actorId: actor.id,
        actorRole: actor.role,
        action: "ORDER_STATUS_CHANGED",
        entity: "Order",
        entityId: order.id,
        before: { status: from },
        after: { status: order.status, reason: params.reason },
      }),
      warnLowStock(lowStock),
    ]);

    return order;
  });
}

/** Reads one order, enforcing that the reader is entitled to see it. */
export async function getOrderForActor(orderId: string, actor: Actor) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      store: {
        select: {
          id: true, name: true, slug: true, phone: true, logoKey: true,
          lat: true, lng: true, line1: true, city: true,
          retailer: { select: { userId: true } },
        },
      },
      payments: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "asc" } },
      delivery: true,
      reviews: { select: { id: true, productId: true, storeId: true } },
    },
  });
  if (!order) throw notFound("that order");

  if (actor.role === "CUSTOMER") assertOwnership(actor, order.userId);
  else if (actor.role === "RETAILER") assertOwnership(actor, order.store.retailer.userId);
  else if (actor.role === "DELIVERY_PARTNER") {
    if (order.delivery?.partnerId !== actor.id) throw notFound("that order");
  }

  return order;
}
