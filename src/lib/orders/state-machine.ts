/**
 * Order state machine.
 *
 * Status is never set from a request body. A caller names a transition, and
 * this module decides whether that actor may make it from the current state.
 */

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "READY_FOR_PICKUP"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED"
  | "FAILED";

export type Role = "CUSTOMER" | "RETAILER" | "ADMIN" | "SUPER_ADMIN" | "DELIVERY_PARTNER";
export type Fulfilment = "DELIVERY" | "PICKUP";

type Edge = { to: OrderStatus; roles: Role[]; fulfilment?: Fulfilment };

const GRAPH: Record<OrderStatus, Edge[]> = {
  PENDING: [
    { to: "CONFIRMED", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"] },
    { to: "CANCELLED", roles: ["CUSTOMER", "RETAILER", "ADMIN", "SUPER_ADMIN"] },
    { to: "FAILED", roles: ["ADMIN", "SUPER_ADMIN"] },
  ],
  CONFIRMED: [
    { to: "PROCESSING", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"] },
    { to: "CANCELLED", roles: ["CUSTOMER", "RETAILER", "ADMIN", "SUPER_ADMIN"] },
  ],
  PROCESSING: [
    { to: "READY_FOR_PICKUP", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"], fulfilment: "PICKUP" },
    { to: "OUT_FOR_DELIVERY", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"], fulfilment: "DELIVERY" },
    { to: "CANCELLED", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"] },
  ],
  READY_FOR_PICKUP: [
    { to: "DELIVERED", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"], fulfilment: "PICKUP" },
    { to: "CANCELLED", roles: ["RETAILER", "ADMIN", "SUPER_ADMIN"] },
  ],
  OUT_FOR_DELIVERY: [
    {
      to: "DELIVERED",
      roles: ["DELIVERY_PARTNER", "RETAILER", "ADMIN", "SUPER_ADMIN"],
      fulfilment: "DELIVERY",
    },
    { to: "FAILED", roles: ["DELIVERY_PARTNER", "ADMIN", "SUPER_ADMIN"] },
  ],
  DELIVERED: [{ to: "REFUNDED", roles: ["ADMIN", "SUPER_ADMIN"] }],
  CANCELLED: [{ to: "REFUNDED", roles: ["ADMIN", "SUPER_ADMIN"] }],
  REFUNDED: [],
  FAILED: [{ to: "REFUNDED", roles: ["ADMIN", "SUPER_ADMIN"] }],
};

export const TERMINAL: OrderStatus[] = ["DELIVERED", "CANCELLED", "REFUNDED", "FAILED"];

export type TransitionCheck = { allowed: true } | { allowed: false; reason: string };

export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  role: Role,
  fulfilment: Fulfilment,
): TransitionCheck {
  const edge = (GRAPH[from] ?? []).find((e) => e.to === to);

  if (!edge) {
    return { allowed: false, reason: `An order that is ${label(from)} can't move to ${label(to)}.` };
  }
  if (edge.fulfilment && edge.fulfilment !== fulfilment) {
    return {
      allowed: false,
      reason:
        edge.fulfilment === "PICKUP"
          ? "That step applies to pickup orders."
          : "That step applies to delivery orders.",
    };
  }
  if (!edge.roles.includes(role)) {
    return { allowed: false, reason: "Your account can't make that change." };
  }
  return { allowed: true };
}

export function nextStatuses(from: OrderStatus, role: Role, fulfilment: Fulfilment): OrderStatus[] {
  return (GRAPH[from] ?? [])
    .filter((e) => e.roles.includes(role) && (!e.fulfilment || e.fulfilment === fulfilment))
    .map((e) => e.to);
}

/** Stock returns to the shelf on these transitions. */
export function releasesInventory(to: OrderStatus): boolean {
  return to === "CANCELLED" || to === "FAILED";
}

/** Reserved stock converts to a real decrement on these transitions. */
export function consumesInventory(to: OrderStatus): boolean {
  return to === "DELIVERED";
}

export function isTerminal(status: OrderStatus): boolean {
  return TERMINAL.includes(status);
}

export function label(status: OrderStatus): string {
  const map: Record<OrderStatus, string> = {
    PENDING: "placed",
    CONFIRMED: "confirmed",
    PROCESSING: "being prepared",
    READY_FOR_PICKUP: "ready for pickup",
    OUT_FOR_DELIVERY: "out for delivery",
    DELIVERED: "delivered",
    CANCELLED: "cancelled",
    REFUNDED: "refunded",
    FAILED: "failed",
  };
  return map[status];
}

/** The timeline a customer sees, given how the order will be fulfilled. */
export function timelineFor(fulfilment: Fulfilment): OrderStatus[] {
  return fulfilment === "PICKUP"
    ? ["PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP", "DELIVERED"]
    : ["PENDING", "CONFIRMED", "PROCESSING", "OUT_FOR_DELIVERY", "DELIVERED"];
}
