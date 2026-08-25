import { NextRequest } from "next/server";
import { z } from "zod";
import { route, ok } from "@/server/http/handler";
import { requirePermission, requireStoreAccess } from "@/lib/auth/context";
import { storeFields } from "@/lib/validations";
import { updateStore } from "@/server/services/onboarding";

type Params = { params: Promise<{ id: string }> };

const patchSchema = storeFields
  .partial()
  .extend({ status: z.enum(["ACTIVE", "PAUSED"]).optional() });

export const PATCH = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("store:update:own");
  const { id } = await params;
  // The ownership check is separate from the capability one: "may edit a shop"
  // is not "may edit this shop".
  await requireStoreAccess(id, actor);
  const input = patchSchema.parse(await req.json());

  return ok(await updateStore({ storeId: id, input, actor }));
});
