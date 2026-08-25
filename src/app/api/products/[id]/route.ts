import { NextRequest } from "next/server";
import { z } from "zod";
import { route, ok } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { productFields } from "@/lib/validations";
import { setProductActive, updateProduct } from "@/server/services/catalogue";

type Params = { params: Promise<{ id: string }> };

// Every field optional: the edit form sends what changed, not the whole row.
// The compare-vs-selling rule is deliberately not re-applied here: a PATCH
// may carry only one of the two, so the check needs both the incoming values
// and the stored ones. `updateProduct` does it against the merged result.
const patchSchema = productFields
  .partial()
  .extend({ iconEmoji: z.string().trim().max(16).nullable().optional() });

export const PATCH = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("product:update:own");
  const { id } = await params;
  const input = patchSchema.parse(await req.json());

  return ok(await updateProduct({ productId: id, input, actor }));
});

/**
 * Hiding, not deleting. Order history references this row, so it has to keep
 * existing — `isActive: false` takes it off the shelf without rewriting what
 * a customer already bought.
 */
export const DELETE = route(async (_req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("product:delete:own");
  const { id } = await params;

  return ok(await setProductActive({ productId: id, isActive: false, actor }));
});
