import { NextRequest } from "next/server";
import { route, ok } from "@/server/http/handler";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { nearbyQuerySchema } from "@/lib/validations";
import { findNearbyStores } from "@/server/services/discovery";
import { clientMeta } from "@/lib/auth/context";

export const dynamic = "force-dynamic";

export const GET = route(async (req: NextRequest) => {
  const meta = await clientMeta();
  rateLimit(limitKey("search", meta.ip), LIMITS.search);

  const q = nearbyQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));

  const result = await findNearbyStores(
    { lat: q.lat, lng: q.lng },
    {
      categorySlug: q.category,
      minRating: q.minRating,
      deliveryOnly: q.deliveryOnly,
      openNow: q.openNow,
      hasOffers: q.hasOffers,
      maxDeliveryMins: q.maxDeliveryMins,
      sort: q.sort,
      radiusKm: q.radiusKm,
      page: q.page,
      perPage: q.perPage,
    },
  );

  return ok(result, { headers: { "cache-control": "private, max-age=30" } });
});
