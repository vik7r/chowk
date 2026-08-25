import { db } from "@/lib/db";
import { boundingBox, haversineKm, estimateDeliveryMins, isOpenNow, type Coords } from "@/lib/geo/distance";

/**
 * Nearby store discovery.
 *
 * Two-stage: a bounding-box range scan on the (lat, lng) index cuts the
 * candidate set to a neighbourhood, then exact haversine ranks what survives.
 * Filtering by exact distance in SQL alone would force a sequential scan of
 * every store on the platform.
 */

export type NearbyFilters = {
  categorySlug?: string;
  minRating?: number;
  deliveryOnly?: boolean;
  openNow?: boolean;
  maxDeliveryMins?: number;
  hasOffers?: boolean;
  sort?: "distance" | "rating" | "delivery_time" | "min_order";
  radiusKm?: number;
  page?: number;
  perPage?: number;
};

export async function findNearbyStores(centre: Coords, filters: NearbyFilters = {}) {
  const radiusKm = Math.min(filters.radiusKm ?? 8, 25);
  const perPage = Math.min(filters.perPage ?? 20, 50);
  const page = Math.max(filters.page ?? 1, 1);
  const box = boundingBox(centre, radiusKm);

  const candidates = await db.store.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      retailer: { status: "APPROVED" },
      lat: { gte: box.minLat, lte: box.maxLat },
      lng: { gte: box.minLng, lte: box.maxLng },
      ...(filters.categorySlug ? { category: { slug: filters.categorySlug } } : {}),
      ...(filters.minRating ? { ratingAvg: { gte: filters.minRating } } : {}),
      ...(filters.deliveryOnly ? { offersDelivery: true } : {}),
    },
    include: {
      category: { select: { name: true, slug: true, icon: true } },
      hours: true,
      coupons: {
        where: { isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
        select: { code: true, discountType: true, discountValue: true, maxDiscountPaise: true },
        take: 1,
      },
      _count: { select: { products: { where: { isActive: true, deletedAt: null } } } },
    },
    // Cap the candidate set so a dense city centre can't pull thousands of rows.
    take: 400,
  });

  const now = new Date();

  let results = candidates
    .map((store) => {
      const distanceKm = haversineKm(store, centre);
      const open = isOpenNow(store.hours, now);
      return {
        id: store.id,
        name: store.name,
        slug: store.slug,
        logoKey: store.logoKey,
        bannerKey: store.bannerKey,
        category: store.category,
        ratingAvg: store.ratingAvg,
        ratingCount: store.ratingCount,
        distanceKm,
        // A store is "reachable" only if the customer sits inside its radius.
        servesYou: distanceKm <= store.deliveryRadiusKm,
        deliveryRadiusKm: store.deliveryRadiusKm,
        etaMins: estimateDeliveryMins(distanceKm, store.prepTimeMins),
        minOrderPaise: store.minOrderPaise,
        deliveryFeePaise: store.deliveryFeePaise,
        freeDeliveryOverPaise: store.freeDeliveryOverPaise,
        offersDelivery: store.offersDelivery,
        offersPickup: store.offersPickup,
        isOpen: open,
        productCount: store._count.products,
        offer: store.coupons[0] ?? null,
        city: store.city,
      };
    })
    .filter((s) => s.distanceKm <= radiusKm);

  if (filters.openNow) results = results.filter((s) => s.isOpen);
  if (filters.hasOffers) results = results.filter((s) => s.offer !== null);
  if (filters.maxDeliveryMins) results = results.filter((s) => s.etaMins <= filters.maxDeliveryMins!);

  const sorters: Record<string, (a: typeof results[number], b: typeof results[number]) => number> = {
    distance: (a, b) => a.distanceKm - b.distanceKm,
    rating: (a, b) => b.ratingAvg - a.ratingAvg || a.distanceKm - b.distanceKm,
    delivery_time: (a, b) => a.etaMins - b.etaMins,
    min_order: (a, b) => a.minOrderPaise - b.minOrderPaise,
  };
  // Open shops always outrank closed ones, whatever the secondary sort.
  const secondary = sorters[filters.sort ?? "distance"] ?? sorters.distance!;
  results.sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || secondary(a, b));

  const total = results.length;
  return {
    stores: results.slice((page - 1) * perPage, page * perPage),
    total,
    page,
    perPage,
    hasMore: page * perPage < total,
  };
}

/**
 * Trigram candidates for a misspelled term.
 *
 * Substring matching cannot forgive a typo, so ask Postgres which rows are
 * close enough. Both operators are index-backed by the GIN trigram indexes:
 * `%` compares the whole product name, while `<%` (word similarity) matches
 * the term against its closest word-boundary extent inside the long
 * `searchText` blob — plain `%` there would be diluted to nothing by length.
 */
async function fuzzyProductIds(term: string, limit: number): Promise<string[]> {
  // Under three characters trigrams carry no signal and everything matches.
  if (term.length < 3) return [];

  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM products
    WHERE "isActive" = true
      AND "deletedAt" IS NULL
      AND (name % ${term} OR ${term} <% "searchText")
    ORDER BY GREATEST(similarity(name, ${term}), word_similarity(${term}, "searchText")) DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => r.id);
}

/**
 * Product search across nearby stores. Ranking is done in Postgres via
 * full-text search on the denormalised `searchText` column (GIN indexed),
 * with a trigram fallback so "amul buter" still finds Amul Butter.
 */
export async function searchProducts(params: {
  term: string;
  centre?: Coords;
  radiusKm?: number;
  categorySlug?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  sort?: "relevance" | "price_asc" | "price_desc" | "rating";
  page?: number;
  perPage?: number;
}) {
  const perPage = Math.min(params.perPage ?? 24, 48);
  const page = Math.max(params.page ?? 1, 1);
  const term = params.term.trim();

  const box = params.centre ? boundingBox(params.centre, Math.min(params.radiusKm ?? 8, 25)) : null;

  // Candidate ids widen the OR below; the store, category and price filters
  // still apply on top, so a fuzzy hit never escapes the caller's constraints.
  const fuzzyIds = term ? await fuzzyProductIds(term, 500) : [];

  const rows = await db.product.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      store: {
        status: "ACTIVE",
        deletedAt: null,
        retailer: { status: "APPROVED" },
        ...(box ? { lat: { gte: box.minLat, lte: box.maxLat }, lng: { gte: box.minLng, lte: box.maxLng } } : {}),
      },
      ...(params.categorySlug ? { category: { slug: params.categorySlug } } : {}),
      ...(params.minPricePaise !== undefined || params.maxPricePaise !== undefined
        ? { pricePaise: { gte: params.minPricePaise ?? 0, lte: params.maxPricePaise ?? 99_999_999 } }
        : {}),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { description: { contains: term, mode: "insensitive" } },
              { brand: { contains: term, mode: "insensitive" } },
              { searchText: { contains: term.toLowerCase() } },
              { store: { name: { contains: term, mode: "insensitive" } } },
              { category: { name: { contains: term, mode: "insensitive" } } },
              ...(fuzzyIds.length ? [{ id: { in: fuzzyIds } }] : []),
            ],
          }
        : {}),
    },
    include: {
      images: { where: { variantId: null }, orderBy: { position: "asc" }, take: 1 },
      inventory: { select: { onHand: true, reserved: true } },
      category: { select: { name: true, slug: true } },
      _count: { select: { variants: { where: { isActive: true } } } },
      store: {
        select: { id: true, name: true, slug: true, lat: true, lng: true, deliveryRadiusKm: true, prepTimeMins: true },
      },
    },
    orderBy:
      params.sort === "price_asc" ? { pricePaise: "asc" }
      : params.sort === "price_desc" ? { pricePaise: "desc" }
      : params.sort === "rating" ? { ratingAvg: "desc" }
      : [{ ratingCount: "desc" }, { createdAt: "desc" }],
    skip: (page - 1) * perPage,
    take: perPage + 1, // one extra row tells us whether another page exists
  });

  const hasMore = rows.length > perPage;
  const products = rows.slice(0, perPage).map((p) => {
    const distanceKm = params.centre ? haversineKm(p.store, params.centre) : null;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      brand: p.brand,
      unitLabel: p.unitLabel,
      pricePaise: p.pricePaise,
      comparePaise: p.comparePaise,
      iconEmoji: p.iconEmoji,
      variantCount: p._count.variants,
      imageKey: p.images[0]?.objectKey ?? null,
      ratingAvg: p.ratingAvg,
      ratingCount: p.ratingCount,
      category: p.category,
      store: { id: p.store.id, name: p.store.name, slug: p.store.slug },
      distanceKm,
      etaMins: distanceKm === null ? null : estimateDeliveryMins(distanceKm, p.store.prepTimeMins),
      availableStock: Math.max((p.inventory?.onHand ?? 0) - (p.inventory?.reserved ?? 0), 0),
    };
  });

  return { products, page, perPage, hasMore };
}

/** Typeahead. Deliberately capped and cheap — this fires on every keystroke. */
export async function searchSuggestions(term: string, limit = 6) {
  if (term.trim().length < 2) return { products: [], stores: [] };

  const [products, stores] = await Promise.all([
    db.product.findMany({
      where: {
        isActive: true, deletedAt: null,
        name: { contains: term, mode: "insensitive" },
        store: { status: "ACTIVE", deletedAt: null },
      },
      select: { id: true, name: true, slug: true, store: { select: { slug: true, name: true } } },
      take: limit,
      orderBy: { ratingCount: "desc" },
    }),
    db.store.findMany({
      where: { status: "ACTIVE", deletedAt: null, name: { contains: term, mode: "insensitive" } },
      select: { id: true, name: true, slug: true, category: { select: { name: true } } },
      take: 4,
      orderBy: { ratingAvg: "desc" },
    }),
  ]);

  return { products, stores };
}
