/**
 * Role-based access control.
 *
 * Two layers, both server-side:
 *  1. `can()` — coarse capability check by role.
 *  2. `assertOwnership()` — the fine-grained check that stops a customer from
 *     reading someone else's order by swapping the id in the URL.
 *
 * The UI hides what a user can't do. This module is what actually stops them.
 */

export type Role = "CUSTOMER" | "RETAILER" | "ADMIN" | "SUPER_ADMIN" | "DELIVERY_PARTNER";

export type Permission =
  | "store:create" | "store:update:own" | "store:update:any" | "store:suspend"
  | "product:create" | "product:update:own" | "product:update:any" | "product:delete:own" | "product:delete:any"
  | "inventory:adjust:own" | "inventory:adjust:any"
  | "order:read:own" | "order:read:store" | "order:read:any"
  | "order:advance:store" | "order:cancel:own" | "order:modify:any"
  | "delivery:advance"
  | "cart:manage"
  | "review:create" | "review:respond:own" | "review:moderate"
  | "coupon:create:store" | "coupon:create:platform"
  | "retailer:approve" | "user:suspend" | "user:role:change"
  | "analytics:read:own" | "analytics:read:platform"
  | "payment:refund" | "dispute:resolve"
  | "audit:read" | "settings:manage";

const CUSTOMER: Permission[] = [
  "cart:manage", "order:read:own", "order:cancel:own", "review:create",
];

const DELIVERY_PARTNER: Permission[] = ["order:read:own", "delivery:advance"];

const RETAILER: Permission[] = [
  "store:create", "store:update:own",
  "product:create", "product:update:own", "product:delete:own",
  "inventory:adjust:own",
  "order:read:store", "order:advance:store",
  "review:respond:own",
  "coupon:create:store",
  "analytics:read:own",
];

const ADMIN: Permission[] = [
  ...RETAILER.filter((p) => !p.endsWith(":own")),
  "store:update:any", "store:suspend",
  "product:update:any", "product:delete:any",
  "inventory:adjust:any",
  "order:read:any", "order:modify:any",
  "review:moderate",
  "coupon:create:platform",
  "retailer:approve", "user:suspend",
  "analytics:read:platform",
  "payment:refund", "dispute:resolve",
  "audit:read",
];

const SUPER_ADMIN: Permission[] = [...ADMIN, "user:role:change", "settings:manage"];

const MATRIX: Record<Role, Set<Permission>> = {
  CUSTOMER: new Set(CUSTOMER),
  DELIVERY_PARTNER: new Set(DELIVERY_PARTNER),
  RETAILER: new Set([...CUSTOMER, ...RETAILER]),
  ADMIN: new Set(ADMIN),
  SUPER_ADMIN: new Set(SUPER_ADMIN),
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role]?.has(permission) ?? false;
}

export function permissionsFor(role: Role): Permission[] {
  return [...(MATRIX[role] ?? [])].sort();
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "You don't have access to that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class UnauthorisedError extends Error {
  readonly status = 401;
  constructor(message = "Sign in to continue.") {
    super(message);
    this.name = "UnauthorisedError";
  }
}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new ForbiddenError();
}

/**
 * Resource-level authorisation. Admins pass; everyone else must own the row.
 * `ownerId` is the user id the resource belongs to (order.userId,
 * store.retailer.userId, and so on).
 */
export function assertOwnership(
  actor: { id: string; role: Role },
  ownerId: string | null | undefined,
): void {
  if (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") return;
  if (!ownerId || ownerId !== actor.id) {
    // Deliberately the same message as a missing record, so probing an id
    // can't be used to discover which orders exist.
    throw new ForbiddenError("We couldn't find that.");
  }
}

export function isAdmin(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}
