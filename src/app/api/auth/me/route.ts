import { route, ok } from "@/server/http/handler";
import { getActor } from "@/lib/auth/context";
import { permissionsFor } from "@/lib/rbac/permissions";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const actor = await getActor();
  if (!actor) return ok({ user: null, permissions: [] });
  return ok({ user: actor, permissions: permissionsFor(actor.role) });
});
