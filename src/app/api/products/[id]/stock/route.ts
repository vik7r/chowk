import { NextRequest } from "next/server";
import { z } from "zod";
import { route, ok } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { restockProduct } from "@/server/services/catalogue";

type Params = { params: Promise<{ id: string }> };

const stockSchema = z.object({
  // Signed: positive restocks, negative writes off damage or a miscount.
  delta: z.number().int().refine((v) => v !== 0, "Nothing to change.")
    .refine((v) => Math.abs(v) <= 100_000, "That's too large a single adjustment."),
  reason: z.enum(["RESTOCK", "MANUAL_ADJUSTMENT", "RETURN", "DAMAGE"]).default("RESTOCK"),
  note: z.string().trim().max(200).optional(),
});

/** Put stock on the shelf, or take it off. Writes a ledger row either way. */
export const POST = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("inventory:adjust:own");
  const { id } = await params;
  const input = stockSchema.parse(await req.json());

  return ok(
    await restockProduct({
      productId: id,
      delta: input.delta,
      reason: input.reason,
      note: input.note,
      actor,
    }),
  );
});
