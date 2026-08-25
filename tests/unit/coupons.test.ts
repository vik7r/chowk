import { describe, it, expect } from "vitest";
import { evaluateCoupon, normaliseCode, type CouponRecord } from "../../src/lib/pricing/coupons";

const NOW = new Date("2026-08-14T10:00:00Z");

const coupon = (over: Partial<CouponRecord> = {}): CouponRecord => ({
  id: "c1", code: "CHOWK50", scope: "PLATFORM", storeId: null,
  discountType: "PERCENTAGE", discountValue: 50,
  minOrderPaise: 0, maxDiscountPaise: null,
  startsAt: new Date("2026-08-01"), endsAt: new Date("2026-09-01"),
  totalUsageLimit: null, perUserLimit: 1, usedCount: 0, isActive: true, ...over,
});

const ctx = (over = {}) => ({ subtotalPaise: 100_000, storeId: "s1", userUsageCount: 0, now: NOW, ...over });

describe("evaluateCoupon", () => {
  it("applies a percentage discount", () => {
    const r = evaluateCoupon(coupon(), ctx());
    expect(r).toMatchObject({ ok: true, discountPaise: 50_000 });
  });

  it("applies a fixed discount", () => {
    const r = evaluateCoupon(coupon({ discountType: "FIXED", discountValue: 7_500 }), ctx());
    expect(r).toMatchObject({ ok: true, discountPaise: 7_500 });
  });

  it("respects the maximum discount cap", () => {
    const r = evaluateCoupon(coupon({ maxDiscountPaise: 10_000 }), ctx());
    expect(r).toMatchObject({ ok: true, discountPaise: 10_000 });
  });

  it("never discounts more than the subtotal", () => {
    const r = evaluateCoupon(
      coupon({ discountType: "FIXED", discountValue: 999_999 }),
      ctx({ subtotalPaise: 5_000 }),
    );
    expect(r).toMatchObject({ ok: true, discountPaise: 5_000 });
  });

  it("rejects an inactive code", () => {
    expect(evaluateCoupon(coupon({ isActive: false }), ctx())).toMatchObject({ ok: false, reason: "INACTIVE" });
  });

  it("rejects before the start date and after the end date", () => {
    expect(evaluateCoupon(coupon({ startsAt: new Date("2026-09-01") }), ctx()))
      .toMatchObject({ ok: false, reason: "NOT_STARTED" });
    expect(evaluateCoupon(coupon({ endsAt: new Date("2026-08-01") }), ctx()))
      .toMatchObject({ ok: false, reason: "EXPIRED" });
  });

  it("rejects a store coupon used at a different store", () => {
    const r = evaluateCoupon(coupon({ scope: "STORE", storeId: "other" }), ctx());
    expect(r).toMatchObject({ ok: false, reason: "WRONG_STORE" });
  });

  it("accepts a store coupon at its own store", () => {
    const r = evaluateCoupon(coupon({ scope: "STORE", storeId: "s1" }), ctx());
    expect(r).toMatchObject({ ok: true });
  });

  it("rejects below the minimum order and says how much more is needed", () => {
    const r = evaluateCoupon(coupon({ minOrderPaise: 150_000 }), ctx());
    expect(r).toMatchObject({ ok: false, reason: "BELOW_MINIMUM" });
    if (!r.ok) expect(r.message).toContain("500.00");
  });

  it("enforces the global usage limit", () => {
    const r = evaluateCoupon(coupon({ totalUsageLimit: 10, usedCount: 10 }), ctx());
    expect(r).toMatchObject({ ok: false, reason: "USAGE_LIMIT_REACHED" });
  });

  it("enforces the per-user limit", () => {
    const r = evaluateCoupon(coupon({ perUserLimit: 2 }), ctx({ userUsageCount: 2 }));
    expect(r).toMatchObject({ ok: false, reason: "USER_LIMIT_REACHED" });
  });

  it("clamps a nonsense percentage instead of trusting it", () => {
    const r = evaluateCoupon(coupon({ discountValue: 300 }), ctx());
    expect(r).toMatchObject({ ok: true, discountPaise: 100_000 });
  });

  it("normalises user-typed codes", () => {
    expect(normaliseCode("  chowk 50 ")).toBe("CHOWK50");
  });
});
