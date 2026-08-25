import { route, ok } from "@/server/http/handler";
import { destroySession } from "@/lib/auth/session";

export const POST = route(async () => {
  await destroySession();
  return ok({ signedOut: true });
});
