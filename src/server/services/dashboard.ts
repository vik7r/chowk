import { db } from "@/lib/db";
import { availableStock } from "@/server/services/inventory";
import { TERMINAL, type OrderStatus } from "@/lib/orders/state-machine";

/**
 * Read models for the retailer dashboard and the admin console.
 *
 * Every figure here is derived from order rows, never from a running counter,
 * so a number on a dashboard can always be traced back to the dockets that
 * produced it.
 */

const OPEN_STATUSES: OrderStatus[] = [
  "PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY",
];

/**
 * The shops an actor may see figures for: a retailer's own, or — for staff
 * looking at the same screens — every live shop on the platform.
 */
export async function storeIdsForActor(
  actor: { role: string; retailerProfileId: string | null },
  /**
   * Narrow to one shop. Passed straight from a query string, so it is applied
   * as an extra filter on top of ownership rather than replacing it — asking
   * for someone else's shop id yields an empty list, never their orders.
   */
  onlyStoreId?: string,
): Promise<string[]> {
  const stores = await db.store.findMany({
    where: {
      ...(actor.retailerProfileId
        ? { retailerId: actor.retailerProfileId, deletedAt: null }
        : { deletedAt: null }),
      ...(onlyStoreId ? { id: onlyStoreId } : {}),
    },
    select: { id: true },
  });
  return stores.map((store) => store.id);
}

/** Every shop belonging to one retailer profile. */
export async function storesForRetailer(retailerProfileId: string) {
  return db.store.findMany({
    where: { retailerId: retailerProfileId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, name: true, slug: true, status: true, logoKey: true,
      ratingAvg: true, ratingCount: true, city: true,
      minOrderPaise: true, deliveryFeePaise: true, prepTimeMins: true,
      _count: { select: { products: { where: { isActive: true, deletedAt: null } } } },
    },
  });
}

export async function retailerOverview(storeIds: string[]) {
  if (storeIds.length === 0) {
    return {
      queue: [], recent: [], lowStock: [],
      today: { orders: 0, revenuePaise: 0, payoutPaise: 0 },
      allTime: { orders: 0, revenuePaise: 0, payoutPaise: 0 },
      openCount: 0,
    };
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [queue, recent, todayAgg, allTimeAgg, inventory] = await Promise.all([
    // The queue: anything still moving, oldest first — that is the order a
    // counter actually works through.
    db.order.findMany({
      where: { storeId: { in: storeIds }, status: { in: OPEN_STATUSES } },
      orderBy: { placedAt: "asc" },
      take: 25,
      select: {
        id: true, orderNumber: true, status: true, fulfilment: true,
        totalPaise: true, payoutPaise: true, placedAt: true,
        user: { select: { name: true } },
        items: { select: { id: true, nameSnapshot: true, quantity: true } },
      },
    }),

    db.order.findMany({
      where: { storeId: { in: storeIds }, status: { in: TERMINAL } },
      orderBy: { placedAt: "desc" },
      take: 8,
      select: {
        id: true, orderNumber: true, status: true, totalPaise: true,
        payoutPaise: true, placedAt: true,
        user: { select: { name: true } },
      },
    }),

    db.order.aggregate({
      where: { storeId: { in: storeIds }, placedAt: { gte: startOfToday }, status: { not: "CANCELLED" } },
      _count: true,
      _sum: { totalPaise: true, payoutPaise: true },
    }),

    db.order.aggregate({
      where: { storeId: { in: storeIds }, status: "DELIVERED" },
      _count: true,
      _sum: { totalPaise: true, payoutPaise: true },
    }),

    db.inventory.findMany({
      where: { product: { storeId: { in: storeIds }, isActive: true, deletedAt: null } },
      select: {
        onHand: true, reserved: true, lowStockAt: true,
        product: { select: { id: true, name: true, unitLabel: true, pricePaise: true } },
      },
    }),
  ]);

  // Inventory hangs off either a product or a variant, so `product` is
  // nullable; variant rows are surfaced under their parent elsewhere.
  const lowStock = inventory
    .flatMap((row) =>
      row.product
        ? [{ ...row, product: row.product, available: availableStock(row) }]
        : [],
    )
    .filter((row) => row.available <= row.lowStockAt)
    .sort((a, b) => a.available - b.available)
    .slice(0, 8);

  return {
    queue,
    recent,
    lowStock,
    today: {
      orders: todayAgg._count,
      revenuePaise: todayAgg._sum.totalPaise ?? 0,
      payoutPaise: todayAgg._sum.payoutPaise ?? 0,
    },
    allTime: {
      orders: allTimeAgg._count,
      revenuePaise: allTimeAgg._sum.totalPaise ?? 0,
      payoutPaise: allTimeAgg._sum.payoutPaise ?? 0,
    },
    openCount: queue.length,
  };
}

/** Products for the retailer's catalogue table, with live shelf counts. */
export async function productsForStores(storeIds: string[]) {
  if (storeIds.length === 0) return [];

  const products = await db.product.findMany({
    where: { storeId: { in: storeIds }, deletedAt: null },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true, name: true, brand: true, unitLabel: true, pricePaise: true,
      comparePaise: true, isActive: true, ratingAvg: true, ratingCount: true,
      iconEmoji: true,
      images: { orderBy: { position: "asc" }, take: 1, select: { objectKey: true } },
      inventory: { select: { onHand: true, reserved: true, lowStockAt: true } },
      category: { select: { name: true } },
      store: { select: { name: true, slug: true } },
    },
  });

  return products.map((product) => ({
    ...product,
    available: availableStock(product.inventory),
  }));
}

/** Daily takings for the last N days, oldest first — the dashboard chart. */
export async function dailyRevenue(storeIds: string[], days = 14) {
  if (storeIds.length === 0) return [];

  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));

  const orders = await db.order.findMany({
    where: { storeId: { in: storeIds }, placedAt: { gte: since }, status: { not: "CANCELLED" } },
    select: { placedAt: true, totalPaise: true },
  });

  // Seed every day so a quiet day is a zero bar, not a missing one.
  const buckets = new Map<string, { date: string; revenuePaise: number; orders: number }>();
  for (let i = 0; i < days; i++) {
    const day = new Date(since);
    day.setDate(since.getDate() + i);
    const key = day.toISOString().slice(0, 10);
    buckets.set(key, { date: key, revenuePaise: 0, orders: 0 });
  }

  for (const order of orders) {
    const key = order.placedAt.toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.revenuePaise += order.totalPaise;
    bucket.orders += 1;
  }

  return [...buckets.values()];
}

// ------------------------------------------------------------------- admin

export async function adminOverview() {
  const [pending, retailers, stores, users, gmv, recentOrders, byStatus] = await Promise.all([
    db.retailerProfile.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, legalName: true, ownerName: true, contactPhone: true,
        gstin: true, createdAt: true,
        user: { select: { name: true, email: true } },
        _count: { select: { stores: true } },
      },
    }),
    db.retailerProfile.groupBy({ by: ["status"], _count: true }),
    db.store.count({ where: { deletedAt: null } }),
    db.user.count({ where: { deletedAt: null } }),
    db.order.aggregate({
      where: { status: "DELIVERED" },
      _count: true,
      _sum: { totalPaise: true, commissionPaise: true },
    }),
    db.order.findMany({
      orderBy: { placedAt: "desc" },
      take: 10,
      select: {
        id: true, orderNumber: true, status: true, totalPaise: true, placedAt: true,
        store: { select: { name: true } },
        user: { select: { name: true } },
      },
    }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);

  return {
    pending,
    retailers: Object.fromEntries(retailers.map((r) => [r.status, r._count])),
    stores,
    users,
    gmv: {
      orders: gmv._count,
      totalPaise: gmv._sum.totalPaise ?? 0,
      commissionPaise: gmv._sum.commissionPaise ?? 0,
    },
    recentOrders,
    byStatus: byStatus.map((row) => ({ status: row.status, count: row._count })),
  };
}
