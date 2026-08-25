import { NextRequest } from "next/server";
import { z } from "zod";
import { route, ok } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { decideRetailer } from "@/server/services/admin";

type Params = { params: Promise<{ id: string }> };

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().max(300).nullable().optional(),
});

/** Approve or reject a retailer registration. Admins only. */
export const POST = route(async (req: NextRequest, { params }: Params) => {
  const actor = await requirePermission("retailer:approve");
  const { id } = await params;
  const input = decisionSchema.parse(await req.json());

  return ok(
    await decideRetailer({
      retailerProfileId: id,
      decision: input.decision,
      reason: input.reason ?? null,
      actor,
    }),
  );
});
