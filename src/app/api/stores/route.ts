import { NextRequest } from "next/server";
import { route, created } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { storeOnboardingSchema } from "@/lib/validations";
import { createStore } from "@/server/services/onboarding";

/** Open a new shop under an approved retailer profile. */
export const POST = route(async (req: NextRequest) => {
  const actor = await requirePermission("store:create");
  const input = storeOnboardingSchema.parse(await req.json());

  return created(await createStore({ input, actor }));
});
