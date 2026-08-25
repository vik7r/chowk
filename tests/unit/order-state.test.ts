import { describe, it, expect } from "vitest";
import {
  canTransition, nextStatuses, releasesInventory, consumesInventory,
  isTerminal, timelineFor, type OrderStatus,
} from "../../src/lib/orders/state-machine";

describe("order state machine", () => {
  it("lets a retailer confirm a pending order", () => {
    expect(canTransition("PENDING", "CONFIRMED", "RETAILER", "DELIVERY").allowed).toBe(true);
  });

  it("stops a customer confirming their own order", () => {
    expect(canTransition("PENDING", "CONFIRMED", "CUSTOMER", "DELIVERY").allowed).toBe(false);
  });

  it("blocks skipping straight from placed to delivered", () => {
    expect(canTransition("PENDING", "DELIVERED", "RETAILER", "DELIVERY").allowed).toBe(false);
  });

  it("routes pickup and delivery down different branches", () => {
    expect(canTransition("PROCESSING", "READY_FOR_PICKUP", "RETAILER", "PICKUP").allowed).toBe(true);
    expect(canTransition("PROCESSING", "READY_FOR_PICKUP", "RETAILER", "DELIVERY").allowed).toBe(false);
    expect(canTransition("PROCESSING", "OUT_FOR_DELIVERY", "RETAILER", "DELIVERY").allowed).toBe(true);
    expect(canTransition("PROCESSING", "OUT_FOR_DELIVERY", "RETAILER", "PICKUP").allowed).toBe(false);
  });

  it("lets a customer cancel only before the shop starts preparing", () => {
    expect(canTransition("PENDING", "CANCELLED", "CUSTOMER", "DELIVERY").allowed).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED", "CUSTOMER", "DELIVERY").allowed).toBe(true);
    expect(canTransition("PROCESSING", "CANCELLED", "CUSTOMER", "DELIVERY").allowed).toBe(false);
    expect(canTransition("OUT_FOR_DELIVERY", "CANCELLED", "CUSTOMER", "DELIVERY").allowed).toBe(false);
  });

  it("allows a delivery partner to close out only the last leg", () => {
    expect(canTransition("OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_PARTNER", "DELIVERY").allowed).toBe(true);
    expect(canTransition("CONFIRMED", "PROCESSING", "DELIVERY_PARTNER", "DELIVERY").allowed).toBe(false);
  });

  it("treats refunded as a dead end", () => {
    const all: OrderStatus[] = [
      "PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP",
      "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "FAILED", "REFUNDED",
    ];
    for (const to of all) {
      expect(canTransition("REFUNDED", to, "SUPER_ADMIN", "DELIVERY").allowed).toBe(false);
    }
  });

  it("only lets admins issue a refund", () => {
    expect(canTransition("DELIVERED", "REFUNDED", "ADMIN", "DELIVERY").allowed).toBe(true);
    expect(canTransition("DELIVERED", "REFUNDED", "RETAILER", "DELIVERY").allowed).toBe(false);
  });

  it("offers a retailer exactly the steps available right now", () => {
    expect(nextStatuses("PENDING", "RETAILER", "DELIVERY").sort()).toEqual(["CANCELLED", "CONFIRMED"]);
    expect(nextStatuses("PROCESSING", "RETAILER", "PICKUP").sort()).toEqual(["CANCELLED", "READY_FOR_PICKUP"]);
    expect(nextStatuses("DELIVERED", "RETAILER", "DELIVERY")).toEqual([]);
  });

  it("names the transitions that move stock", () => {
    expect(releasesInventory("CANCELLED")).toBe(true);
    expect(releasesInventory("FAILED")).toBe(true);
    expect(releasesInventory("DELIVERED")).toBe(false);
    expect(consumesInventory("DELIVERED")).toBe(true);
  });

  it("marks terminal states", () => {
    expect(isTerminal("DELIVERED")).toBe(true);
    expect(isTerminal("PROCESSING")).toBe(false);
  });

  it("shows a customer the right timeline for each fulfilment type", () => {
    expect(timelineFor("PICKUP")).toContain("READY_FOR_PICKUP");
    expect(timelineFor("PICKUP")).not.toContain("OUT_FOR_DELIVERY");
    expect(timelineFor("DELIVERY")).toContain("OUT_FOR_DELIVERY");
  });
});
