/**
 * Server-side pricing engine.
 *
 * The browser never computes a total that the server trusts. Checkout calls
 * `priceCart` with rows read fresh from the database, and compares the result
 * against the amount the client believed it was paying. Any mismatch aborts.
 *
 * All amounts are integer paise. Rounding is applied once, at each boundary,
 * using half-up — the same rule Indian invoicing uses.
 */

export const PLATFORM_FEE_BPS = 200; // 2% of subtotal, capped
export const PLATFORM_FEE_CAP_PAISE = 2000; // ₹20
export const COMMISSION_BPS = 800; // 8% of subtotal is the platform's cut

export type PricedLine = {
  productId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  unitPricePaise: number;
  quantity: number;
  taxRateBps: number;
  lineTotalPaise: number;
};

export type PriceableItem = {
  productId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  basePricePaise: number;
  variantDeltaPaise: number;
  taxRateBps: number;
  quantity: number;
};

export type StorePricingConfig = {
  minOrderPaise: number;
  deliveryFeePaise: number;
  freeDeliveryOverPaise: number | null;
};

export type PriceCartInput = {
  items: PriceableItem[];
  store: StorePricingConfig;
  fulfilment: "DELIVERY" | "PICKUP";
  discountPaise?: number;
};

export type CartPricing = {
  lines: PricedLine[];
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  totalPaise: number;
  commissionPaise: number;
  payoutPaise: number;
  meetsMinimum: boolean;
  shortfallPaise: number;
};

/** Half-up rounding on a rational amount. Keeps every total an exact integer. */
export function roundPaise(value: number): number {
  return Math.floor(value + 0.5);
}

export function applyBps(amountPaise: number, bps: number): number {
  return roundPaise((amountPaise * bps) / 10_000);
}

export function priceCart(input: PriceCartInput): CartPricing {
  const { items, store, fulfilment } = input;

  if (items.some((i) => i.quantity <= 0 || !Number.isInteger(i.quantity))) {
    throw new Error("Quantity must be a positive whole number");
  }

  const lines: PricedLine[] = items.map((item) => {
    const unitPricePaise = item.basePricePaise + item.variantDeltaPaise;
    if (unitPricePaise < 0) throw new Error("Unit price cannot be negative");
    return {
      productId: item.productId,
      variantId: item.variantId,
      name: item.name,
      variantLabel: item.variantLabel,
      unitPricePaise,
      quantity: item.quantity,
      taxRateBps: item.taxRateBps,
      lineTotalPaise: unitPricePaise * item.quantity,
    };
  });

  const subtotalPaise = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);

  // A discount never exceeds the subtotal, and never turns a total negative.
  const discountPaise = Math.min(Math.max(input.discountPaise ?? 0, 0), subtotalPaise);
  const discountedSubtotal = subtotalPaise - discountPaise;

  // Tax is charged on the post-discount value of each line, pro rata, so a
  // ₹100 discount on a mixed-rate basket reduces each rate's base fairly.
  const taxPaise = lines.reduce((sum, line) => {
    if (line.taxRateBps === 0 || subtotalPaise === 0) return sum;
    const lineShare = (line.lineTotalPaise / subtotalPaise) * discountedSubtotal;
    return sum + applyBps(lineShare, line.taxRateBps);
  }, 0);

  const meetsMinimum = subtotalPaise >= store.minOrderPaise;
  const shortfallPaise = Math.max(store.minOrderPaise - subtotalPaise, 0);

  let deliveryFeePaise = 0;
  if (fulfilment === "DELIVERY") {
    const qualifiesFree =
      store.freeDeliveryOverPaise !== null &&
      store.freeDeliveryOverPaise !== undefined &&
      discountedSubtotal >= store.freeDeliveryOverPaise;
    deliveryFeePaise = qualifiesFree ? 0 : store.deliveryFeePaise;
  }

  const platformFeePaise =
    subtotalPaise === 0
      ? 0
      : Math.min(applyBps(discountedSubtotal, PLATFORM_FEE_BPS), PLATFORM_FEE_CAP_PAISE);

  const totalPaise = discountedSubtotal + taxPaise + deliveryFeePaise + platformFeePaise;

  // Commission is taken on merchandise value only — never on tax or the
  // delivery fee, which are pass-through.
  const commissionPaise = applyBps(discountedSubtotal, COMMISSION_BPS);
  const payoutPaise = discountedSubtotal + taxPaise - commissionPaise;

  return {
    lines,
    subtotalPaise,
    discountPaise,
    deliveryFeePaise,
    platformFeePaise,
    taxPaise,
    totalPaise,
    commissionPaise,
    payoutPaise,
    meetsMinimum,
    shortfallPaise,
  };
}

/** Formats paise for display. 123456 -> "₹1,234.56" */
export function formatPaise(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const fraction = String(abs % 100).padStart(2, "0");
  return `${sign}₹${rupees.toLocaleString("en-IN")}.${fraction}`;
}
