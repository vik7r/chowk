import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/server/http/handler";
import { notify } from "./notifications";

type Tx = Prisma.TransactionClient;

/**
 * Every change to stock goes through here, and every change writes a ledger
 * row. `onHand` is the shelf count; `reserved` is what is spoken for by open
 * orders. Available = onHand - reserved, and that is the only number a
 * customer is ever allowed to buy against.
 */

/** Cancellation: hand the reservation back. */
export async function releaseReservation(tx: Tx, orderId: string, actorId: string | null) {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    select: { productId: true, variantId: true, quantity: true },
  });

  for (const item of items) {
    const inv = await findInventory(tx, item.productId, item.variantId);
    if (!inv) continue;
    await tx.inventory.update({
      where: { id: inv.id },
      // Guard against double-release driving `reserved` negative.
      data: { reserved: Math.max(inv.reserved - item.quantity, 0) },
    });
    await tx.inventoryTransaction.create({
      data: {
        inventoryId: inv.id,
        delta: 0,
        reservedDelta: -item.quantity,
        reason: "RELEASE",
        orderId,
        actorId,
      },
    });
  }
}

/** Delivery: the reservation becomes a real decrement. */
export async function consumeReservation(tx: Tx, orderId: string, actorId: string | null) {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    select: { productId: true, variantId: true, quantity: true, nameSnapshot: true },
  });

  const lowStock: { name: string; left: number; storeUserId: string }[] = [];

  for (const item of items) {
    const inv = await findInventory(tx, item.productId, item.variantId);
    if (!inv) continue;

    await tx.inventory.update({
      where: { id: inv.id },
      data: {
        onHand: { decrement: item.quantity },
        reserved: Math.max(inv.reserved - item.quantity, 0),
      },
    });
    await tx.inventoryTransaction.create({
      data: {
        inventoryId: inv.id,
        delta: -item.quantity,
        reservedDelta: -item.quantity,
        reason: "SALE",
        orderId,
        actorId,
      },
    });

    const remaining = inv.onHand - item.quantity;
    if (remaining <= inv.lowStockAt) {
      const product = await tx.product.findUnique({
        where: { id: item.productId },
        select: { name: true, store: { select: { retailer: { select: { userId: true } } } } },
      });
      if (product) {
        lowStock.push({
          name: product.name,
          left: Math.max(remaining, 0),
          storeUserId: product.store.retailer.userId,
        });
      }
    }
  }

  return lowStock;
}

/** Retailer restock or correction. Refuses to write a negative shelf count. */
export async function adjustStock(params: {
  inventoryId: string;
  delta: number;
  reason: "RESTOCK" | "MANUAL_ADJUSTMENT" | "RETURN" | "DAMAGE";
  actorId: string;
  note?: string;
}) {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; onHand: number; reserved: number; lowStockAt: number }[]>`
      SELECT id, "onHand", reserved, "lowStockAt" FROM inventories WHERE id = ${params.inventoryId}::uuid FOR UPDATE
    `;
    const inv = rows[0];
    if (!inv) throw new AppError("We couldn't find that stock record.", 404, "NOT_FOUND");

    const next = inv.onHand + params.delta;
    if (next < 0) {
      throw new AppError(`You have ${inv.onHand} in stock. That would take it below zero.`, 400, "NEGATIVE_STOCK");
    }
    if (next < inv.reserved) {
      throw new AppError(
        `${inv.reserved} unit${inv.reserved === 1 ? " is" : "s are"} committed to open orders. Stock can't go below that.`,
        409,
        "RESERVED_CONFLICT",
      );
    }

    const updated = await tx.inventory.update({
      where: { id: inv.id },
      data: { onHand: next },
    });
    await tx.inventoryTransaction.create({
      data: {
        inventoryId: inv.id,
        delta: params.delta,
        reason: params.reason,
        actorId: params.actorId,
        note: params.note,
      },
    });
    return updated;
  });
}

async function findInventory(tx: Tx, productId: string, variantId: string | null) {
  return variantId
    ? tx.inventory.findUnique({ where: { variantId } })
    : tx.inventory.findUnique({ where: { productId } });
}

export function availableStock(inv: { onHand: number; reserved: number } | null): number {
  return inv ? Math.max(inv.onHand - inv.reserved, 0) : 0;
}

export async function warnLowStock(entries: { name: string; left: number; storeUserId: string }[]) {
  await Promise.allSettled(
    entries.map((e) =>
      notify({
        userId: e.storeUserId,
        type: "LOW_STOCK",
        title: e.left === 0 ? `${e.name} is out of stock` : `${e.name} is running low`,
        body: e.left === 0 ? "Restock it to keep selling." : `${e.left} left on the shelf.`,
        href: "/dashboard/inventory",
      }),
    ),
  );
}
