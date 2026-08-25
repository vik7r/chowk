import { NextRequest } from "next/server";
import { route, created } from "@/server/http/handler";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { requireActor, clientMeta } from "@/lib/auth/context";
import { checkoutSchema } from "@/lib/validations";
import { placeOrderWithRetry } from "@/server/services/checkout";
import { createPaymentIntent } from "@/server/services/payments";

export const POST = route(async (req: NextRequest) => {
  const actor = await requireActor();
  const meta = await clientMeta();
  rateLimit(limitKey("checkout", actor.id), LIMITS.checkout);

  const input = checkoutSchema.parse(await req.json());

  const order = await placeOrderWithRetry({
    userId: actor.id,
    storeId: input.storeId,
    fulfilment: input.fulfilment,
    addressId: input.addressId,
    couponCode: input.couponCode ?? null,
    instructions: input.instructions ?? null,
    paymentMethod: input.paymentMethod,
    expectedTotalPaise: input.expectedTotalPaise,
  });

  // The order exists and stock is reserved before a payment intent is opened.
  // If the provider is unreachable the customer still has an order to retry.
  const intent = order.requiresPayment
    ? await createPaymentIntent(order.paymentId).catch(() => null)
    : null;

  return created({ ...order, intent, ip: undefined, ...(meta.ip ? {} : {}) });
});
