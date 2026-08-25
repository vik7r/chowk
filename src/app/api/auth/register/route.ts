import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { route, created, AppError } from "@/server/http/handler";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { registerSchema } from "@/lib/validations";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { clientMeta } from "@/lib/auth/context";
import { notifyAdmins } from "@/server/services/notifications";
import { audit } from "@/server/services/audit";

export const POST = route(async (req: NextRequest) => {
  const meta = await clientMeta();
  rateLimit(limitKey("register", meta.ip), LIMITS.register);

  const input = registerSchema.parse(await req.json());

  const existing = await db.user.findFirst({
    where: { OR: [{ email: input.email }, ...(input.phone ? [{ phone: input.phone }] : [])] },
    select: { id: true, email: true },
  });
  if (existing) {
    throw new AppError(
      existing.email === input.email
        ? "An account already uses that email. Sign in instead."
        : "An account already uses that number.",
      409,
      "ACCOUNT_EXISTS",
    );
  }

  const user = await db.user.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      ...(input.role === "CUSTOMER"
        ? { customerProfile: { create: {} } }
        : {
            retailerProfile: {
              create: {
                legalName: input.name,
                ownerName: input.name,
                contactPhone: input.phone ?? "",
                status: "PENDING",
              },
            },
          }),
    },
    select: { id: true, name: true, email: true, role: true },
  });

  await createSession(user.id, meta);

  if (input.role === "RETAILER") {
    await notifyAdmins({
      type: "RETAILER_REGISTERED",
      title: "New shop application",
      body: `${user.name} has applied to sell.`,
      href: "/admin/retailers",
    });
  }
  await audit({
    actorId: user.id, actorRole: user.role, action: "USER_REGISTERED",
    entity: "User", entityId: user.id, after: { role: user.role }, ip: meta.ip,
  });

  return created({ user, next: input.role === "RETAILER" ? "/onboarding/shop" : "/" });
});
