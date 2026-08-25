import { describe, it, expect } from "vitest";
import { can, assertCan, assertOwnership, isAdmin, permissionsFor, ForbiddenError } from "../../src/lib/rbac/permissions";

describe("capability matrix", () => {
  it("gives customers cart and their own orders, nothing more", () => {
    expect(can("CUSTOMER", "cart:manage")).toBe(true);
    expect(can("CUSTOMER", "order:read:own")).toBe(true);
    expect(can("CUSTOMER", "product:create")).toBe(false);
    expect(can("CUSTOMER", "analytics:read:platform")).toBe(false);
    expect(can("CUSTOMER", "retailer:approve")).toBe(false);
  });

  it("gives retailers their own shop but not the platform", () => {
    expect(can("RETAILER", "product:create")).toBe(true);
    expect(can("RETAILER", "order:advance:store")).toBe(true);
    expect(can("RETAILER", "analytics:read:own")).toBe(true);
    expect(can("RETAILER", "product:update:any")).toBe(false);
    expect(can("RETAILER", "retailer:approve")).toBe(false);
    expect(can("RETAILER", "payment:refund")).toBe(false);
    expect(can("RETAILER", "audit:read")).toBe(false);
  });

  it("keeps role changes and settings for super admins only", () => {
    expect(can("ADMIN", "user:role:change")).toBe(false);
    expect(can("SUPER_ADMIN", "user:role:change")).toBe(true);
    expect(can("ADMIN", "settings:manage")).toBe(false);
    expect(can("SUPER_ADMIN", "settings:manage")).toBe(true);
  });

  it("limits delivery partners to the delivery leg", () => {
    expect(can("DELIVERY_PARTNER", "delivery:advance")).toBe(true);
    expect(can("DELIVERY_PARTNER", "cart:manage")).toBe(false);
    expect(can("DELIVERY_PARTNER", "order:read:any")).toBe(false);
  });

  it("throws on a denied capability", () => {
    expect(() => assertCan("CUSTOMER", "retailer:approve")).toThrow(ForbiddenError);
    expect(() => assertCan("ADMIN", "retailer:approve")).not.toThrow();
  });
});

describe("assertOwnership", () => {
  const alice = { id: "u-alice", role: "CUSTOMER" as const };
  const admin = { id: "u-admin", role: "ADMIN" as const };

  it("lets a user reach their own record", () => {
    expect(() => assertOwnership(alice, "u-alice")).not.toThrow();
  });

  it("stops a user reaching someone else's record by id", () => {
    expect(() => assertOwnership(alice, "u-bob")).toThrow(ForbiddenError);
  });

  it("refuses a null owner rather than defaulting open", () => {
    expect(() => assertOwnership(alice, null)).toThrow(ForbiddenError);
    expect(() => assertOwnership(alice, undefined)).toThrow(ForbiddenError);
  });

  it("does not leak whether the record exists", () => {
    try { assertOwnership(alice, "u-bob"); } catch (e) {
      expect((e as Error).message).toBe("We couldn't find that.");
    }
  });

  it("lets admins through", () => {
    expect(() => assertOwnership(admin, "u-alice")).not.toThrow();
    expect(isAdmin("ADMIN")).toBe(true);
    expect(isAdmin("RETAILER")).toBe(false);
  });
});

describe("permissionsFor", () => {
  it("returns a stable sorted list per role", () => {
    const p = permissionsFor("RETAILER");
    expect(p).toEqual([...p].sort());
    expect(p.length).toBeGreaterThan(0);
  });
});
