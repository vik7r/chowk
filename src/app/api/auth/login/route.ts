import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { route, ok, AppError } from "@/server/http/handler";
import { rateLimit, LIMITS, limitKey } from "@/server/http/rate-limit";
import { loginSchema } from "@/lib/validations";
import { verifyPassword, fakeVerify } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { clientMeta } from "@/lib/auth/context";
import { logger } from "@/lib/logger";

export const POST = route(async (req: NextRequest) => {
  const meta = await clientMeta();
  const input = loginSchema.parse(await req.json());

  // Limited per IP and per account, so one attacker can't lock out a user by
  // hammering their email, and can't spread attempts across many accounts.
  rateLimit(limitKey("login-ip", meta.ip), LIMITS.login);
  rateLimit(limitKey("login-email", input.email), LIMITS.login);

  const user = await db.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, email: true, role: true, status: true, passwordHash: true, deletedAt: true },
  });

  // Same message and comparable timing whether the email exists or not.
  const invalid = new AppError("That email and password don't match.", 401, "INVALID_CREDENTIALS");

  if (!user || user.deletedAt) {
    await fakeVerify();
    throw invalid;
  }
  if (!(await verifyPassword(user.passwordHash, input.password))) {
    logger.warn("login_failed", { email: input.email, ip: meta.ip });
    throw invalid;
  }
  if (user.status !== "ACTIVE") {
    throw new AppError("This account is suspended. Contact support.", 403, "ACCOUNT_SUSPENDED");
  }

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id, meta);

  const home =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN" ? "/admin"
    : user.role === "RETAILER" ? "/dashboard"
    : "/";

  return ok({
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    next: home,
  });
});
