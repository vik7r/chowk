/**
 * Coupon validation and discount calculation. Runs only on the server —
 * the client sends a code, never a discount amount.
 */

export type CouponRecord = {
  id: string;
  code: string;
  scope: "PLATFORM" | "STORE";
  storeId: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  startsAt: Date;
  endsAt: Date;
  totalUsageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
};

export type CouponContext = {
  subtotalPaise: number;
  storeId: string;
  userUsageCount: number;
  now: Date;
};

export type CouponResult =
  | { ok: true; discountPaise: number; couponId: string; code: string }
  | { ok: false; reason: CouponRejection; message: string };

export type CouponRejection =
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "WRONG_STORE"
  | "BELOW_MINIMUM"
  | "USAGE_LIMIT_REACHED"
  | "USER_LIMIT_REACHED";

export function evaluateCoupon(coupon: CouponRecord, ctx: CouponContext): CouponResult {
  const reject = (reason: CouponRejection, message: string): CouponResult => ({
    ok: false,
    reason,
    message,
  });

  if (!coupon.isActive) {
    return reject("INACTIVE", "This code is no longer available.");
  }
  if (ctx.now < coupon.startsAt) {
    return reject("NOT_STARTED", "This code isn't active yet.");
  }
  if (ctx.now > coupon.endsAt) {
    return reject("EXPIRED", "This code has expired.");
  }
  if (coupon.scope === "STORE" && coupon.storeId !== ctx.storeId) {
    return reject("WRONG_STORE", "This code only works at another store.");
  }
  if (ctx.subtotalPaise < coupon.minOrderPaise) {
    const short = ((coupon.minOrderPaise - ctx.subtotalPaise) / 100).toFixed(2);
    return reject("BELOW_MINIMUM", `Add ₹${short} more to use this code.`);
  }
  if (coupon.totalUsageLimit !== null && coupon.usedCount >= coupon.totalUsageLimit) {
    return reject("USAGE_LIMIT_REACHED", "This code has been fully claimed.");
  }
  if (ctx.userUsageCount >= coupon.perUserLimit) {
    return reject("USER_LIMIT_REACHED", "You've already used this code.");
  }

  let discountPaise: number;
  if (coupon.discountType === "PERCENTAGE") {
    const pct = Math.min(Math.max(coupon.discountValue, 0), 100);
    discountPaise = Math.floor((ctx.subtotalPaise * pct) / 100);
  } else {
    discountPaise = Math.max(coupon.discountValue, 0);
  }

  if (coupon.maxDiscountPaise !== null) {
    discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
  }
  discountPaise = Math.min(discountPaise, ctx.subtotalPaise);

  return { ok: true, discountPaise, couponId: coupon.id, code: coupon.code };
}

export function normaliseCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
