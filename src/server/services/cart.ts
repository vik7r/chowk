import { db } from "@/lib/db";
import { AppError, notFound } from "@/server/http/handler";
import { priceCart, type PriceableItem } from "@/lib/pricing/cart-pricing";
import { availableStock } from "./inventory";

/**
 * The cart lives in Postgres, not the browser. It survives a device change,
 * and every total the customer sees is computed here from live product rows —
 * the same function checkout uses, so the number never changes at the last step.
 *
 * Baskets are grouped per shop: a hyperlocal order is fulfilled by one shop,
 * so a cart holding items from three shops becomes three orders.
 */

/**
 * The customer's one cart, created on first use.
 *
 * A single upsert against the unique `userId`, not a read followed by a
 * create: two "add to basket" clicks land in the same millisecond often
 * enough, and the loser of that race used to get its own second cart whose
 * contents the reader below never saw again.
 */
async function ensureCart(userId: string) {
  return db.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

/**
 * Just the badge number.
 *
 * The header needs one integer, and `getCart` below hydrates every line with
 * its product, images, inventory, variant and shop, then prices the whole
 * basket — on every page load, to render a count. This is that number in one
 * aggregate.
 */
export async function cartItemCount(userId: string): Promise<number> {
  const result = await db.cartItem.aggregate({
    where: { cart: { userId } },
    _sum: { quantity: true },
  });
  return result._sum.quantity ?? 0;
}

export async function getCart(userId: string) {
  const cart = await db.cart.findFirst({
    where: { userId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          product: {
            include: {
              images: { orderBy: { position: "asc" }, take: 1 },
              inventory: { select: { onHand: true, reserved: true } },
            },
          },
          variant: { include: { inventory: { select: { onHand: true, reserved: true } } } },
          store: {
            select: {
              id: true, name: true, slug: true, logoKey: true, status: true,
              minOrderPaise: true, deliveryFeePaise: true, freeDeliveryOverPaise: true,
              offersDelivery: true, offersPickup: true, prepTimeMins: true,
            },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) return { baskets: [], itemCount: 0 };

  const byStore = new Map<string, typeof cart.items>();
  for (const item of cart.items) {
    const list = byStore.get(item.storeId) ?? [];
    list.push(item);
    byStore.set(item.storeId, list);
  }

  const baskets = [...byStore.entries()].map(([storeId, items]) => {
    const store = items[0]!.store;

    const priceable: PriceableItem[] = [];
    const issues: { itemId: string; message: string }[] = [];

    for (const item of items) {
      const stock = availableStock(item.variantId ? item.variant?.inventory ?? null : item.product.inventory);
      const unavailable = !item.product.isActive || item.product.deletedAt !== null;

      if (unavailable) {
        issues.push({ itemId: item.id, message: `${item.product.name} is no longer sold here.` });
        continue;
      }
      if (stock === 0) {
        issues.push({ itemId: item.id, message: `${item.product.name} is out of stock.` });
        continue;
      }
      if (stock < item.quantity) {
        issues.push({ itemId: item.id, message: `Only ${stock} left — quantity reduced.` });
      }

      priceable.push({
        productId: item.productId,
        variantId: item.variantId,
        name: item.product.name,
        variantLabel: item.variant ? `${item.variant.name}: ${item.variant.value}` : null,
        basePricePaise: item.product.pricePaise,
        variantDeltaPaise: item.variant?.priceDeltaPaise ?? 0,
        taxRateBps: item.product.taxRateBps,
        quantity: Math.min(item.quantity, stock),
      });
    }

    const fulfilment = store.offersDelivery ? "DELIVERY" : "PICKUP";
    const pricing = priceCart({
      items: priceable,
      store: {
        minOrderPaise: store.minOrderPaise,
        deliveryFeePaise: store.deliveryFeePaise,
        freeDeliveryOverPaise: store.freeDeliveryOverPaise,
      },
      fulfilment,
    });

    return {
      storeId,
      store,
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        name: item.product.name,
        variantLabel: item.variant ? `${item.variant.name}: ${item.variant.value}` : null,
        unitLabel: item.product.unitLabel,
        imageKey: item.product.images[0]?.objectKey ?? null,
        unitPricePaise: item.product.pricePaise + (item.variant?.priceDeltaPaise ?? 0),
        comparePaise: item.product.comparePaise,
        quantity: item.quantity,
        availableStock: availableStock(
          item.variantId ? item.variant?.inventory ?? null : item.product.inventory,
        ),
        slug: item.product.slug,
      })),
      pricing,
      issues,
      canCheckout: pricing.meetsMinimum && issues.length === 0 && store.status === "ACTIVE",
    };
  });

  return { baskets, itemCount: cart.items.reduce((n, i) => n + i.quantity, 0) };
}

export async function addToCart(
  userId: string,
  input: { productId: string; variantId?: string | null; quantity: number },
) {
  const product = await db.product.findFirst({
    where: { id: input.productId, isActive: true, deletedAt: null },
    include: {
      inventory: { select: { onHand: true, reserved: true } },
      variants: { include: { inventory: { select: { onHand: true, reserved: true } } } },
      store: { select: { id: true, status: true, name: true, retailer: { select: { status: true } } } },
    },
  });

  if (!product) throw notFound("that product");
  if (product.store.status !== "ACTIVE" || product.store.retailer.status !== "APPROVED") {
    throw new AppError("That shop isn't taking orders right now.", 409, "STORE_UNAVAILABLE");
  }

  const variant = input.variantId ? product.variants.find((v) => v.id === input.variantId) : null;
  if (input.variantId && (!variant || !variant.isActive)) throw notFound("that option");

  const stock = availableStock(variant ? variant.inventory : product.inventory);
  if (stock === 0) throw new AppError(`${product.name} is out of stock.`, 409, "OUT_OF_STOCK");

  const cart = await ensureCart(userId);

  // Not findUnique on the compound key: variantId is nullable, and neither
  // Prisma nor a Postgres unique index treats NULL as a matchable value.
  const existing = await db.cartItem.findFirst({
    where: {
      cartId: cart.id,
      productId: input.productId,
      variantId: input.variantId ?? null,
    },
  });

  const wanted = (existing?.quantity ?? 0) + input.quantity;
  if (wanted > stock) {
    throw new AppError(
      existing
        ? `You already have ${existing.quantity} in your basket and only ${stock} are available.`
        : `Only ${stock} available.`,
      409,
      "INSUFFICIENT_STOCK",
      { available: stock },
    );
  }

  if (existing) {
    await db.cartItem.update({ where: { id: existing.id }, data: { quantity: wanted } });
  } else {
    await db.cartItem.create({
      data: {
        cartId: cart.id, storeId: product.storeId,
        productId: input.productId, variantId: input.variantId ?? null,
        quantity: input.quantity,
      },
    });
  }

  return getCart(userId);
}

export async function updateCartItem(userId: string, itemId: string, quantity: number) {
  const item = await db.cartItem.findFirst({
    where: { id: itemId, cart: { userId } },
    include: {
      product: { include: { inventory: { select: { onHand: true, reserved: true } } } },
      variant: { include: { inventory: { select: { onHand: true, reserved: true } } } },
    },
  });
  if (!item) throw notFound("that item");

  if (quantity === 0) {
    await db.cartItem.delete({ where: { id: itemId } });
    return getCart(userId);
  }

  const stock = availableStock(item.variantId ? item.variant?.inventory ?? null : item.product.inventory);
  if (quantity > stock) {
    throw new AppError(`Only ${stock} available.`, 409, "INSUFFICIENT_STOCK", { available: stock });
  }

  await db.cartItem.update({ where: { id: itemId }, data: { quantity } });
  return getCart(userId);
}

export async function removeCartItem(userId: string, itemId: string) {
  const deleted = await db.cartItem.deleteMany({ where: { id: itemId, cart: { userId } } });
  if (deleted.count === 0) throw notFound("that item");
  return getCart(userId);
}
