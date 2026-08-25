import { NextRequest } from "next/server";
import { route, created } from "@/server/http/handler";
import { requireActor } from "@/lib/auth/context";
import { addToCartSchema } from "@/lib/validations";
import { addToCart } from "@/server/services/cart";

export const POST = route(async (req: NextRequest) => {
  const actor = await requireActor();
  const input = addToCartSchema.parse(await req.json());
  return created(await addToCart(actor.id, input));
});
