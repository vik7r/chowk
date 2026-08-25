import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { notFound } from "@/server/http/handler";
import { availableStock } from "@/server/services/inventory";
import {
  estimateDeliveryMins, haversineKm, isOpenNow, type Coords,
} from "@/lib/geo/distance";

/**
 * Read models for the storefront pages.
 *
 * These are queries, not operations — nothing here writes, so none of it needs
 * a transaction. They live beside the services rather than in `lib/` for the
 * usual reason: they touch the database, and `lib/` never does.
 */

/** Categories that actually have a live shop behind them. */
export async function listCategories() {
  const categories = await db.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      id: true, name: true, slug: true, icon: true,
      _count: {
        select: {
          stores: { where: { status: "ACTIVE", deletedAt: null } },
          products: { where: { isActive: true, deletedAt: null } },
        },
      },
    },
  });

  return categories.filter((c) => c._count.stores > 0);
}

/**
 * A shop and everything its page shows, with distance and opening state
 * resolved against where the customer is standing.
 */
export async function getStorefront(slug: string, centre: Coords) {
  const store = await db.store.findFirst({
    where: { slug, deletedAt: null, status: "ACTIVE", retailer: { status: "APPROVED" } },
    include: {
      category: { select: { name: true, slug: true, icon: true } },
      hours: { orderBy: { dayOfWeek: "asc" } },
      coupons: {
        where: { isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
        select: {
          code: true, description: true, discountType: true,
          discountValue: true, minOrderPaise: true, maxDiscountPaise: true,
        },
      },
      products: {
        where: { isActive: true, deletedAt: null },
        orderBy: [{ ratingCount: "desc" }, { name: "asc" }],
        include: {
          images: { where: { variantId: null }, orderBy: { position: "asc" }, take: 1 },
          inventory: { select: { onHand: true, reserved: true } },
          category: { select: { name: true, slug: true } },
          _count: { select: { variants: { where: { isActive: true } } } },
          variants: {
            where: { isActive: true },
            include: { inventory: { select: { onHand: true, reserved: true } } },
          },
        },
      },
      reviews: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true, rating: true, title: true, body: true, createdAt: true,
          user: { select: { name: true } },
        },
      },
    },
  });

  if (!store) throw notFound("that shop");

  const distanceKm = haversineKm(store, centre);

  return {
    ...store,
    distanceKm,
    servesYou: distanceKm <= store.deliveryRadiusKm,
    etaMins: estimateDeliveryMins(distanceKm, store.prepTimeMins),
    isOpen: isOpenNow(store.hours, new Date()),
    products: store.products.map((product) => ({
      ...product,
      variantCount: product._count.variants,
      // With options, the sellable count is what the options add up to — the
      // product's own inventory row is unused in that case.
      availableStock:
        product._count.variants > 0
          ? product.variants.reduce((sum, v) => sum + availableStock(v.inventory), 0)
          : availableStock(product.inventory),
    })),
  };
}

/**
 * One product, with its options and both galleries, for the product page.
 * Scoped by shop slug so the URL reads as a shelf position rather than an id.
 */
export async function getProductDetail(storeSlug: string, productSlug: string, centre: Coords) {
  const product = await db.product.findFirst({
    where: {
      slug: productSlug,
      isActive: true,
      deletedAt: null,
      store: { slug: storeSlug, status: "ACTIVE", deletedAt: null, retailer: { status: "APPROVED" } },
    },
    include: {
      images: { where: { variantId: null }, orderBy: { position: "asc" } },
      inventory: { select: { onHand: true, reserved: true } },
      category: { select: { name: true, slug: true } },
      variants: {
        where: { isActive: true },
        orderBy: [{ name: "asc" }, { value: "asc" }],
        include: {
          inventory: { select: { onHand: true, reserved: true } },
          images: { orderBy: { position: "asc" } },
        },
      },
      store: {
        select: {
          id: true, name: true, slug: true, lat: true, lng: true,
          deliveryRadiusKm: true, prepTimeMins: true,
        },
      },
    },
  });

  if (!product) throw notFound("that product");

  const distanceKm = haversineKm(product.store, centre);

  return {
    ...product,
    availableStock: availableStock(product.inventory),
    variants: product.variants.map((variant) => ({
      ...variant,
      availableStock: availableStock(variant.inventory),
    })),
    distanceKm,
    servesYou: distanceKm <= product.store.deliveryRadiusKm,
    etaMins: estimateDeliveryMins(distanceKm, product.store.prepTimeMins),
  };
}

/** Other things on the same shelf, for the bottom of a product page. */
export async function relatedProducts(storeId: string, excludeId: string, take = 6) {
  const products = await db.product.findMany({
    where: { storeId, isActive: true, deletedAt: null, id: { not: excludeId } },
    orderBy: [{ ratingCount: "desc" }, { createdAt: "desc" }],
    take,
    include: {
      images: { where: { variantId: null }, orderBy: { position: "asc" }, take: 1 },
      inventory: { select: { onHand: true, reserved: true } },
      category: { select: { name: true, slug: true } },
      _count: { select: { variants: { where: { isActive: true } } } },
      variants: { where: { isActive: true }, select: { inventory: { select: { onHand: true, reserved: true } } } },
    },
  });

  return products.map((product) => ({
    ...product,
    variantCount: product._count.variants,
    availableStock:
      product._count.variants > 0
        ? product.variants.reduce((sum, v) => sum + availableStock(v.inventory), 0)
        : availableStock(product.inventory),
  }));
}

/** Shops the customer bought from before, newest first. */
export async function listOrdersForUser(userId: string, take = 40) {
  return db.order.findMany({
    where: { userId },
    orderBy: { placedAt: "desc" },
    take,
    select: {
      id: true, orderNumber: true, status: true, fulfilment: true,
      totalPaise: true, placedAt: true,
      store: { select: { name: true, slug: true, logoKey: true } },
      items: { select: { id: true, nameSnapshot: true, quantity: true, imageKeySnapshot: true } },
    },
  });
}

/**
 * Headline figures for the home page and the footer. Real counts, never
 * invented — and cached, because four `COUNT(*)`s on every page render to
 * decorate a footer is a poor trade. A shop count that is a minute stale has
 * never mattered to anyone; the figures customers act on (stock, prices,
 * totals) are never cached.
 */
export const platformPulse = unstable_cache(
  async () => uncachedPulse(),
  ["platform-pulse"],
  { revalidate: 60, tags: ["platform-pulse"] },
);

async function uncachedPulse() {
  const [stores, products, orders, neighbourhoods] = await Promise.all([
    db.store.count({ where: { status: "ACTIVE", deletedAt: null } }),
    db.product.count({ where: { isActive: true, deletedAt: null } }),
    db.order.count(),
    db.store.findMany({
      where: { status: "ACTIVE", deletedAt: null },
      select: { city: true },
      distinct: ["city"],
    }),
  ]);

  return { stores, products, orders, neighbourhoods: neighbourhoods.length };
}

/** Live coupons across every shop, for the offers rail. */
export async function liveOffers(take = 6) {
  const now = new Date();
  return db.coupon.findMany({
    where: {
      isActive: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
      OR: [{ totalUsageLimit: null }, { totalUsageLimit: { gt: 0 } }],
    },
    orderBy: { endsAt: "asc" },
    take,
    select: {
      id: true, code: true, description: true, discountType: true,
      discountValue: true, minOrderPaise: true, endsAt: true,
      store: { select: { name: true, slug: true, logoKey: true } },
    },
  });
}
