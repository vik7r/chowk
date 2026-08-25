import { NextRequest } from "next/server";
import { route, ok } from "@/server/http/handler";
import { requireActor } from "@/lib/auth/context";
import { getOrderForActor } from "@/server/services/orders";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export const GET = route(async (_req: NextRequest, { params }: Params) => {
  const actor = await requireActor();
  const { id } = await params;
  return ok(await getOrderForActor(id, actor));
});
