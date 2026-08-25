import { NextRequest } from "next/server";
import { z } from "zod";
import { route, ok } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { saveVariants, saveProductImages } from "@/server/services/catalogue";

type Params = { params: Promise<{ id: string }> };

const imageSchema = z.object({ objectKey: z.string().min(1).max(400) });

const bodySchema = z.object({
  // The product-level gallery: shown whichever option is selected.
  images: z.array(imageSchema).max(8).default([]),
  variants: z
    .array(
      z.object({
        id: z.string().uuid().nullable().optional(),
        name: z.string().trim().min(1, "Name the option, e.g. Size.").max(40),
        value: z.string().trim().min(1, "Give it a value, e.g. 500 g.").max(40),
        priceDeltaPaise: z.number().int().min(-10_000_000).max(10_000_000).default(0),
        sku: z.string().trim().max(40).nullable().optional(),
        stock: z.number().int().min(0).max(1_000_000).default(0),
        images: z.array(imageSchema).max(8).default([]),
      }),
    )
    .max(20, "Twenty options is the limit.")
    .default([]),
});

/** Replace a product's variants and galleries in one write. */
export const PUT = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("product:update:own");
  const { id } = await params;
  const input = bodySchema.parse(await req.json());

  // Sequential, not parallel: both write `product_images`, and one of them
  // deletes variants (cascading to their rows). Two concurrent transactions
  // over the same table for no latency worth measuring is a bad trade.
  const images = await saveProductImages({ productId: id, images: input.images, actor });
  const variants = await saveVariants({ productId: id, variants: input.variants, actor });

  return ok({ images, variants });
});
