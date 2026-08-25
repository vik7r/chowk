import { NextRequest } from "next/server";
import { z } from "zod";
import { route, created } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { comparePriceRule, productFields } from "@/lib/validations";
import { createProduct } from "@/server/services/catalogue";

const createSchema = productFields
  .extend({
    storeId: z.string().uuid(),
    iconEmoji: z.string().trim().max(16).nullable().optional(),
  })
  .refine(comparePriceRule, {
    message: "The struck-through price should be higher than the selling price.",
    path: ["comparePaise"],
  });

/** List a new product on one of your shops. */
export const POST = route(async (req: NextRequest) => {
  const actor = await requirePermission("product:create");
  const { storeId, ...input } = createSchema.parse(await req.json());

  return created(await createProduct({ storeId, input, actor }));
});
