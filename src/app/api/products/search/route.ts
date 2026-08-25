import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { route, ok } from "@/server/http/handler";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { searchQuerySchema } from "@/lib/validations";
import { searchProducts, searchSuggestions } from "@/server/services/discovery";
import { getActor, clientMeta } from "@/lib/auth/context";

export const dynamic = "force-dynamic";

export const GET = route(async (req: NextRequest) => {
  const meta = await clientMeta();
  rateLimit(limitKey("search", meta.ip), LIMITS.search);

  const params = req.nextUrl.searchParams;

  // Typeahead is a separate, cheaper path — it fires on every keystroke.
  if (params.get("suggest") === "1") {
    return ok(await searchSuggestions(params.get("q") ?? ""));
  }

  const q = searchQuerySchema.parse(Object.fromEntries(params));
  const centre = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined;

  const result = await searchProducts({
    term: q.q,
    centre,
    radiusKm: q.radiusKm,
    categorySlug: q.category,
    minPricePaise: q.minPrice,
    maxPricePaise: q.maxPrice,
    sort: q.sort,
    page: q.page,
    perPage: q.perPage,
  });

  // Recorded for "recent searches" and for spotting demand the shops nearby
  // aren't meeting. Fire-and-forget: never delays the response.
  if (q.q.length >= 2 && q.page === 1) {
    const actor = await getActor();
    void db.searchQuery
      .create({ data: { userId: actor?.id ?? null, term: q.q.toLowerCase(), resultCount: result.products.length } })
      .catch(() => undefined);
  }

  return ok(result);
});
