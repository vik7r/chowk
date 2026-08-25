import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, hashToken } from "@/lib/auth/session";
import { UnauthorisedError, ForbiddenError, can, type Permission, type Role } from "@/lib/rbac/permissions";

export type Actor = {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  avatarKey: string | null;
  retailerProfileId: string | null;
  retailerStatus: string | null;
};

/**
 * Resolves the current user from the session cookie. Returns null rather than
 * throwing, so public pages can render for signed-out visitors.
 */
export async function getActor(): Promise<Actor | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { retailerProfile: { select: { id: true, status: true } } } } },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const user = session.user;
  if (!user || user.deletedAt || user.status !== "ACTIVE") return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
    status: user.status as Actor["status"],
    avatarKey: user.avatarKey,
    retailerProfileId: user.retailerProfile?.id ?? null,
    retailerStatus: user.retailerProfile?.status ?? null,
  };
}

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new UnauthorisedError();
  return actor;
}

export async function requirePermission(permission: Permission): Promise<Actor> {
  const actor = await requireActor();
  if (!can(actor.role, permission)) throw new ForbiddenError();
  return actor;
}

/** A retailer only gets shop tools once an admin has approved them. */
export async function requireApprovedRetailer(): Promise<Actor & { retailerProfileId: string }> {
  const actor = await requireActor();
  if (actor.role !== "RETAILER" || !actor.retailerProfileId) throw new ForbiddenError();
  if (actor.retailerStatus !== "APPROVED") {
    throw new ForbiddenError("Your shop is still being reviewed.");
  }
  return actor as Actor & { retailerProfileId: string };
}

/** Confirms this retailer owns this store before any write touches it. */
export async function requireStoreAccess(storeId: string, actor: Actor): Promise<void> {
  if (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") return;
  const store = await db.store.findFirst({
    where: { id: storeId, deletedAt: null },
    select: { retailer: { select: { userId: true } } },
  });
  if (!store || store.retailer.userId !== actor.id) {
    throw new ForbiddenError("We couldn't find that shop.");
  }
}

export async function clientMeta() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? undefined,
    userAgent: h.get("user-agent") ?? undefined,
  };
}
