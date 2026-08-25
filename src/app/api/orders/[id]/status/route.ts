import { NextRequest } from "next/server";
import { route, ok } from "@/server/http/handler";
import { requireActor } from "@/lib/auth/context";
import { orderTransitionSchema } from "@/lib/validations";
import { advanceOrder } from "@/server/services/orders";

type Params = { params: Promise<{ id: string }> };

/**
 * The only status endpoint. It takes a target state, not an arbitrary field
 * update — the state machine decides whether this actor may make that move.
 */
export const POST = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requireActor();
  const { id } = await params;
  const input = orderTransitionSchema.parse(await req.json());

  const order = await advanceOrder({ orderId: id, to: input.to, actor, reason: input.reason });
  return ok({ id: order.id, status: order.status });
});
