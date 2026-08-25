import { route, ok } from "@/server/http/handler";
import { requireActor } from "@/lib/auth/context";
import { getCart } from "@/server/services/cart";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const actor = await requireActor();
  return ok(await getCart(actor.id));
});
