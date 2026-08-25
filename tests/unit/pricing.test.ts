import { describe, it, expect } from "vitest";
import {
  priceCart, formatPaise, applyBps, roundPaise,
  PLATFORM_FEE_CAP_PAISE, type PriceableItem,
} from "../../src/lib/pricing/cart-pricing";

const item = (over: Partial<PriceableItem> = {}): PriceableItem => ({
  productId: "p1", variantId: null, name: "Item", variantLabel: null,
  basePricePaise: 10_000, variantDeltaPaise: 0, taxRateBps: 0, quantity: 1, ...over,
});

const store = { minOrderPaise: 0, deliveryFeePaise: 3000, freeDeliveryOverPaise: null };

describe("priceCart", () => {
  it("totals lines and applies the variant delta to unit price", () => {
    const r = priceCart({
      items: [item({ basePricePaise: 10_000, variantDeltaPaise: 2_500, quantity: 3 })],
      store, fulfilment: "PICKUP",
    });
    expect(r.lines[0]!.unitPricePaise).toBe(12_500);
    expect(r.subtotalPaise).toBe(37_500);
  });

  it("charges no delivery fee on pickup", () => {
    const r = priceCart({ items: [item()], store, fulfilment: "PICKUP" });
    expect(r.deliveryFeePaise).toBe(0);
  });

  it("charges the delivery fee on delivery", () => {
    const r = priceCart({ items: [item()], store, fulfilment: "DELIVERY" });
    expect(r.deliveryFeePaise).toBe(3000);
  });

  it("waives delivery once the post-discount subtotal clears the threshold", () => {
    const s = { ...store, freeDeliveryOverPaise: 50_000 };
    const under = priceCart({ items: [item({ quantity: 4 })], store: s, fulfilment: "DELIVERY" });
    const over = priceCart({ items: [item({ quantity: 5 })], store: s, fulfilment: "DELIVERY" });
    expect(under.deliveryFeePaise).toBe(3000);
    expect(over.deliveryFeePaise).toBe(0);
  });

  it("does not waive delivery when a discount drops the basket below the threshold", () => {
    const s = { ...store, freeDeliveryOverPaise: 50_000 };
    const r = priceCart({
      items: [item({ quantity: 5 })], store: s, fulfilment: "DELIVERY", discountPaise: 10_000,
    });
    expect(r.deliveryFeePaise).toBe(3000);
  });

  it("caps the platform fee", () => {
    const r = priceCart({
      items: [item({ basePricePaise: 500_000, quantity: 10 })], store, fulfilment: "PICKUP",
    });
    expect(r.platformFeePaise).toBe(PLATFORM_FEE_CAP_PAISE);
  });

  it("never lets a discount exceed the subtotal", () => {
    const r = priceCart({
      items: [item()], store, fulfilment: "PICKUP", discountPaise: 999_999,
    });
    expect(r.discountPaise).toBe(10_000);
    expect(r.totalPaise).toBeGreaterThanOrEqual(0);
  });

  it("taxes the post-discount value, pro rata across mixed rates", () => {
    const r = priceCart({
      items: [
        item({ productId: "a", basePricePaise: 10_000, taxRateBps: 500 }),
        item({ productId: "b", basePricePaise: 10_000, taxRateBps: 1800 }),
      ],
      store, fulfilment: "PICKUP", discountPaise: 10_000,
    });
    // ₹100 discount on ₹200 halves each line's taxable base to ₹50.
    // 5% of 5000 = 250; 18% of 5000 = 900.
    expect(r.taxPaise).toBe(1150);
  });

  it("keeps subtotal, discount, tax, fees and total internally consistent", () => {
    const r = priceCart({
      items: [item({ taxRateBps: 500, quantity: 3 })],
      store: { ...store, deliveryFeePaise: 2500 },
      fulfilment: "DELIVERY", discountPaise: 5_000,
    });
    expect(r.totalPaise).toBe(
      r.subtotalPaise - r.discountPaise + r.taxPaise + r.deliveryFeePaise + r.platformFeePaise,
    );
  });

  it("splits commission and payout without losing a paisa", () => {
    const r = priceCart({
      items: [item({ basePricePaise: 12_345, quantity: 7, taxRateBps: 500 })],
      store, fulfilment: "PICKUP",
    });
    expect(r.commissionPaise + r.payoutPaise).toBe(
      r.subtotalPaise - r.discountPaise + r.taxPaise,
    );
  });

  it("reports the shortfall against a store minimum", () => {
    const r = priceCart({
      items: [item({ basePricePaise: 8_000 })],
      store: { ...store, minOrderPaise: 20_000 }, fulfilment: "DELIVERY",
    });
    expect(r.meetsMinimum).toBe(false);
    expect(r.shortfallPaise).toBe(12_000);
  });

  it("rejects fractional and non-positive quantities", () => {
    expect(() => priceCart({ items: [item({ quantity: 0 })], store, fulfilment: "PICKUP" })).toThrow();
    expect(() => priceCart({ items: [item({ quantity: 1.5 })], store, fulfilment: "PICKUP" })).toThrow();
    expect(() => priceCart({ items: [item({ quantity: -2 })], store, fulfilment: "PICKUP" })).toThrow();
  });

  it("handles an empty cart without dividing by zero", () => {
    const r = priceCart({ items: [], store, fulfilment: "DELIVERY" });
    expect(r.subtotalPaise).toBe(0);
    expect(r.taxPaise).toBe(0);
    expect(r.platformFeePaise).toBe(0);
    expect(Number.isNaN(r.totalPaise)).toBe(false);
  });

  it("returns whole paise everywhere", () => {
    const r = priceCart({
      items: [item({ basePricePaise: 3_333, quantity: 7, taxRateBps: 1800 })],
      store, fulfilment: "DELIVERY", discountPaise: 777,
    });
    for (const v of [r.subtotalPaise, r.taxPaise, r.platformFeePaise, r.totalPaise, r.commissionPaise, r.payoutPaise]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe("money helpers", () => {
  it("rounds half up", () => {
    expect(roundPaise(10.5)).toBe(11);
    expect(roundPaise(10.4)).toBe(10);
  });
  it("applies basis points", () => {
    expect(applyBps(10_000, 500)).toBe(500);
    expect(applyBps(10_000, 1800)).toBe(1800);
  });
  it("formats paise in the Indian numbering system", () => {
    expect(formatPaise(123_456)).toBe("₹1,234.56");
    expect(formatPaise(100)).toBe("₹1.00");
    expect(formatPaise(0)).toBe("₹0.00");
    expect(formatPaise(1_23_45_678)).toBe("₹1,23,456.78");
  });
});
