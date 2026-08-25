import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError, conflict, notFound } from "@/server/http/handler";
import { priceCart, type PriceableItem } from "@/lib/pricing/cart-pricing";
import { evaluateCoupon, normaliseCode } from "@/lib/pricing/coupons";
import { haversineKm, estimateDeliveryMins } from "@/lib/geo/distance";
import { notify } from "@/server/services/notifications";
import { audit } from "@/server/services/audit";
import { logger } from "@/lib/logger";
import { randomBytes } from "node:crypto";

/**
 * Checkout.
 *
 * The single most important property here: two customers racing for the last
 * unit must not both succeed. That is enforced by taking a row-level lock on
 * every inventory row involved, in a deterministic order, inside a
 * SERIALIZABLE-adjacent transaction:
 *
 *   1. Open a transaction.
 *   2. SELECT ... FOR UPDATE every inventory row, ordered by id, so concurrent
 *      checkouts queue instead of deadlocking on a lock cycle.
 *   3. Re-read live prices and stock — the cart page may be minutes stale.
 *   4. Recompute every rupee server-side and compare against what the client
 *      thinks it is paying.
 *   5. Reserve stock, write the order, write the ledger rows.
 *   6. Commit. Only then is a payment intent created.
 *
 * Stock is *reserved*, not decremented, until the order is delivered. A
 * cancellation releases the reservation; delivery converts it to a real
 * decrement. Both paths are recorded in inventory_transactions, so the shelf
 * count is always reconstructable from history.
 */

export type CheckoutInput = {
  userId: string;
  storeId: string;
  fulfilment: "DELIVERY" | "PICKUP";
  addressId: string | null;
  couponCode: string | null;
  instructions: string | null;
  paymentMethod: "CARD" | "UPI" | "NETBANKING" | "WALLET" | "COD";
  /** What the browser displayed. Advisory only — a mismatch aborts checkout. */
  expectedTotalPaise: number;
};

export type CheckoutResult = {
  orderId: string;
  orderNumber: string;
  totalPaise: number;
  paymentId: string;
  requiresPayment: boolean;
};

const LOCK_TIMEOUT_MS = 5_000;

export async function placeOrder(input: CheckoutInput): Promise<CheckoutResult> {
  return db.$transaction(
    async (tx) => {
      // Bound how long we'll sit behind another checkout's lock. Better a
      // clear "try again" than a request that hangs until the proxy times out.
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);

      // ---------------------------------------------------------------- 1. cart
      const cart = await tx.cart.findFirst({
        where: { userId: input.userId },
        include: {
          items: {
            where: { storeId: input.storeId },
            include: {
              product: { select: { id: true, name: true, isActive: true, deletedAt: true, storeId: true } },
              variant: { select: { id: true, name: true, value: true, isActive: true } },
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new AppError("Your basket is empty.", 400, "EMPTY_CART");
      }

      // ---------------------------------------------------------------- 2. store
      const store = await tx.store.findFirst({
        where: { id: input.storeId, deletedAt: null },
        include: { hours: true, retailer: { select: { userId: true, status: true } } },
      });

      if (!store || store.status !== "ACTIVE" || store.retailer.status !== "APPROVED") {
        throw new AppError("This shop isn't taking orders right now.", 409, "STORE_UNAVAILABLE");
      }
      if (input.fulfilment === "DELIVERY" && !store.offersDelivery) {
        throw new AppError("This shop is pickup only.", 400, "DELIVERY_UNAVAILABLE");
      }
      if (input.fulfilment === "PICKUP" && !store.offersPickup) {
        throw new AppError("This shop delivers only.", 400, "PICKUP_UNAVAILABLE");
      }

      // ---------------------------------------------------------------- 3. address
      let address = null;
      if (input.fulfilment === "DELIVERY") {
        if (!input.addressId) throw new AppError("Choose a delivery address.", 400, "ADDRESS_REQUIRED");
        address = await tx.address.findFirst({
          where: { id: input.addressId, userId: input.userId, deletedAt: null },
        });
        if (!address) throw notFound("that address");

        const distanceKm = haversineKm(store, address);
        if (distanceKm > store.deliveryRadiusKm) {
          throw new AppError(
            `${store.name} delivers within ${store.deliveryRadiusKm} km. That address is ${distanceKm.toFixed(1)} km away.`,
            409,
            "OUT_OF_RANGE",
          );
        }
      }

      // ------------------------------------------------- 4. lock inventory rows
      // Ordered by id so every concurrent checkout acquires locks in the same
      // sequence. Without this, two carts holding each other's rows deadlock.
      const sellableIds = cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId }));

      const locked = await tx.$queryRaw<
        { id: string; productId: string | null; variantId: string | null; onHand: number; reserved: number }[]
      >`
        SELECT id, "productId", "variantId", "onHand", reserved
        FROM inventories
        WHERE ("productId" = ANY(${sellableIds.filter((s) => !s.variantId).map((s) => s.productId)}::uuid[])
               AND "variantId" IS NULL)
           OR "variantId" = ANY(${sellableIds.filter((s) => s.variantId).map((s) => s.variantId!)}::uuid[])
        ORDER BY id
        FOR UPDATE
      `;

      const stockFor = (productId: string, variantId: string | null) =>
        locked.find((l) => (variantId ? l.variantId === variantId : l.productId === productId && !l.variantId));

      // -------------------------------------------- 5. re-read prices and stock
      const products = await tx.product.findMany({
        where: { id: { in: cart.items.map((i) => i.productId) } },
        include: { images: { orderBy: { position: "asc" }, take: 1 }, variants: true },
      });

      const priceable: PriceableItem[] = [];
      const shortages: { name: string; requested: number; available: number }[] = [];

      for (const item of cart.items) {
        const product = products.find((p) => p.id === item.productId);
        if (!product || product.deletedAt || !product.isActive || product.storeId !== store.id) {
          throw conflict(`${item.product.name} is no longer sold here. Remove it to continue.`);
        }

        const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : null;
        if (item.variantId && (!variant || !variant.isActive)) {
          throw conflict(`That option of ${product.name} is unavailable. Pick another to continue.`);
        }

        const inv = stockFor(item.productId, item.variantId);
        const available = inv ? inv.onHand - inv.reserved : 0;
        if (available < item.quantity) {
          shortages.push({ name: product.name, requested: item.quantity, available: Math.max(available, 0) });
          continue;
        }

        priceable.push({
          productId: product.id,
          variantId: variant?.id ?? null,
          name: product.name,
          variantLabel: variant ? `${variant.name}: ${variant.value}` : null,
          basePricePaise: product.pricePaise,
          variantDeltaPaise: variant?.priceDeltaPaise ?? 0,
          taxRateBps: product.taxRateBps,
          quantity: item.quantity,
        });
      }

      if (shortages.length > 0) {
        throw new AppError(
          shortages.length === 1 && shortages[0]
            ? shortages[0].available === 0
              ? `${shortages[0].name} just sold out.`
              : `Only ${shortages[0].available} of ${shortages[0].name} left.`
            : "Some items sold out while you were checking out.",
          409,
          "OUT_OF_STOCK",
          { shortages },
        );
      }

      // ---------------------------------------------------------------- 6. coupon
      let discountPaise = 0;
      let couponId: string | null = null;
      let couponCode: string | null = null;

      const provisional = priceCart({
        items: priceable,
        store: {
          minOrderPaise: store.minOrderPaise,
          deliveryFeePaise: store.deliveryFeePaise,
          freeDeliveryOverPaise: store.freeDeliveryOverPaise,
        },
        fulfilment: input.fulfilment,
      });

      if (!provisional.meetsMinimum) {
        throw new AppError(
          `${store.name} has a ₹${(store.minOrderPaise / 100).toFixed(0)} minimum. Add ₹${(provisional.shortfallPaise / 100).toFixed(2)} more.`,
          400,
          "BELOW_MINIMUM",
        );
      }

      if (input.couponCode) {
        const code = normaliseCode(input.couponCode);
        const coupon = await tx.coupon.findFirst({
          where: { code, OR: [{ scope: "PLATFORM" }, { scope: "STORE", storeId: store.id }] },
        });
        if (!coupon) throw new AppError("That code isn't valid.", 400, "COUPON_INVALID");

        const userUsageCount = await tx.couponUsage.count({
          where: { couponId: coupon.id, userId: input.userId },
        });

        const result = evaluateCoupon(coupon as never, {
          subtotalPaise: provisional.subtotalPaise,
          storeId: store.id,
          userUsageCount,
          now: new Date(),
        });
        if (!result.ok) throw new AppError(result.message, 400, `COUPON_${result.reason}`);

        discountPaise = result.discountPaise;
        couponId = result.couponId;
        couponCode = result.code;
      }

      // ------------------------------------------------- 7. authoritative total
      const pricing = priceCart({
        items: priceable,
        store: {
          minOrderPaise: store.minOrderPaise,
          deliveryFeePaise: store.deliveryFeePaise,
          freeDeliveryOverPaise: store.freeDeliveryOverPaise,
        },
        fulfilment: input.fulfilment,
        discountPaise,
      });

      // The client's figure is checked, never used. A mismatch means the price
      // moved under the customer — they get to see the new number first.
      if (input.expectedTotalPaise !== pricing.totalPaise) {
        throw new AppError(
          "Prices changed while you were checking out. Review the updated total.",
          409,
          "PRICE_CHANGED",
          { expected: input.expectedTotalPaise, actual: pricing.totalPaise },
        );
      }

      // ---------------------------------------------------------------- 8. write
      const orderNumber = `CK-${randomBytes(4).toString("hex").toUpperCase()}`;

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: input.userId,
          storeId: store.id,
          addressId: address?.id ?? null,
          status: "PENDING",
          fulfilment: input.fulfilment,
          subtotalPaise: pricing.subtotalPaise,
          discountPaise: pricing.discountPaise,
          deliveryFeePaise: pricing.deliveryFeePaise,
          platformFeePaise: pricing.platformFeePaise,
          taxPaise: pricing.taxPaise,
          totalPaise: pricing.totalPaise,
          commissionPaise: pricing.commissionPaise,
          payoutPaise: pricing.payoutPaise,
          couponId,
          couponCode,
          instructions: input.instructions,
          shipRecipient: address?.recipient ?? null,
          shipPhone: address?.phone ?? null,
          shipLine1: address?.line1 ?? null,
          shipLine2: address?.line2 ?? null,
          shipCity: address?.city ?? null,
          shipPincode: address?.pincode ?? null,
          shipLat: address?.lat ?? null,
          shipLng: address?.lng ?? null,
          items: {
            create: pricing.lines.map((line) => {
              const product = products.find((p) => p.id === line.productId)!;
              return {
                productId: line.productId,
                variantId: line.variantId,
                nameSnapshot: line.name,
                variantSnapshot: line.variantLabel,
                imageKeySnapshot: product.images[0]?.objectKey ?? null,
                unitPricePaise: line.unitPricePaise,
                quantity: line.quantity,
                taxRateBps: line.taxRateBps,
                lineTotalPaise: line.lineTotalPaise,
              };
            }),
          },
          events: { create: { from: null, to: "PENDING", actorId: input.userId, actorRole: "CUSTOMER" } },
        },
        select: { id: true, orderNumber: true, totalPaise: true },
      });

      // -------------------------------------------------- 9. reserve, don't sell
      for (const line of pricing.lines) {
        const inv = stockFor(line.productId, line.variantId)!;
        await tx.inventory.update({
          where: { id: inv.id },
          data: { reserved: { increment: line.quantity } },
        });
        await tx.inventoryTransaction.create({
          data: {
            inventoryId: inv.id,
            delta: 0,
            reservedDelta: line.quantity,
            reason: "RESERVATION",
            orderId: order.id,
            actorId: input.userId,
            note: `Reserved for ${order.orderNumber}`,
          },
        });
      }

      if (couponId) {
        await tx.couponUsage.create({
          data: { couponId, userId: input.userId, orderId: order.id, discountPaise: pricing.discountPaise },
        });
        await tx.coupon.update({ where: { id: couponId }, data: { usedCount: { increment: 1 } } });
      }

      if (input.fulfilment === "DELIVERY" && address) {
        const distanceKm = haversineKm(store, address);
        await tx.delivery.create({
          data: {
            orderId: order.id,
            distanceMeters: Math.round(distanceKm * 1000),
            etaMins: estimateDeliveryMins(distanceKm, store.prepTimeMins),
          },
        });
      }

      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          method: input.paymentMethod,
          status: "CREATED",
          amountPaise: pricing.totalPaise,
        },
        select: { id: true },
      });

      // -------------------------------------------------------- 10. clear basket
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, storeId: store.id } });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalPaise: order.totalPaise,
        paymentId: payment.id,
        requiresPayment: input.paymentMethod !== "COD",
        _notify: { retailerUserId: store.retailer.userId, storeName: store.name },
      };
    },
    {
      // Serializable is the only level that stops the phantom read where two
      // transactions each see enough stock. Retried by the caller on 40001.
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 15_000,
      maxWait: 8_000,
    },
  ).then(async (result) => {
    // Side effects live outside the transaction: a slow email must never hold
    // an inventory lock, and a failed notification must never void an order.
    const { _notify, ...order } = result as CheckoutResult & {
      _notify: { retailerUserId: string; storeName: string };
    };

    await Promise.allSettled([
      notify({
        userId: input.userId,
        type: "ORDER_PLACED",
        title: `Order ${order.orderNumber} placed`,
        body: `${_notify.storeName} will confirm shortly.`,
        href: `/orders/${order.orderId}`,
      }),
      notify({
        userId: _notify.retailerUserId,
        type: "NEW_ORDER",
        title: "New order",
        body: `${order.orderNumber} is waiting for you to confirm.`,
        href: `/dashboard/orders/${order.orderId}`,
      }),
      audit({
        actorId: input.userId,
        actorRole: "CUSTOMER",
        action: "ORDER_PLACED",
        entity: "Order",
        entityId: order.orderId,
        after: { orderNumber: order.orderNumber, totalPaise: order.totalPaise },
      }),
    ]);

    logger.info("order_placed", {
      orderId: order.orderId,
      orderNumber: order.orderNumber,
      storeId: input.storeId,
      totalPaise: order.totalPaise,
    });

    return order;
  });
}

/**
 * Retries a serialization failure once. Postgres aborts one side of a
 * conflicting SERIALIZABLE pair with 40001; the correct response is to run it
 * again, not to surface a database error to a customer.
 */
export async function placeOrderWithRetry(input: CheckoutInput, attempts = 3): Promise<CheckoutResult> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await placeOrder(input);
    } catch (error) {
      lastError = error;
      const code = (error as { code?: string }).code;
      const isSerialization = code === "P2034" || String(error).includes("40001");
      if (!isSerialization) throw error;
      logger.warn("checkout_serialization_retry", { attempt: i + 1, userId: input.userId });
      await new Promise((r) => setTimeout(r, 40 * 2 ** i + Math.random() * 40));
    }
  }
  throw lastError;
}
