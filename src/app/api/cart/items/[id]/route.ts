import { NextRequest } from "next/server";
import { route, ok } from "@/server/http/handler";
import { requireActor } from "@/lib/auth/context";
import { updateCartItemSchema } from "@/lib/validations";
import { updateCartItem, removeCartItem } from "@/server/services/cart";

type Params = { params: Promise<{ id: string }> };

export const PATCH = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requireActor();
  const { id } = await params;
  const { quantity } = updateCartItemSchema.parse(await req.json());
  return ok(await updateCartItem(actor.id, id, quantity));
});

export const DELETE = route(async (_req: NextRequest, { params }: Params) => {
  const actor = await requireActor();
  const { id } = await params;
  return ok(await removeCartItem(actor.id, id));
});
