import { z } from "zod";

/**
 * One schema per input, shared by the API route and the form. The client gets
 * instant feedback; the server re-validates the same rules on every request,
 * because a form is a suggestion and a request body is untrusted input.
 */

const paise = z.number().int().min(0).max(100_000_000);
const uuid = z.string().uuid("That doesn't look like a valid id.");

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "That's too long.")
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v), {
    message: "Include an uppercase letter, a lowercase letter and a number.",
  });

export const phoneSchema = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number.");

export const pincodeSchema = z.string().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code.");

export const coordsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

// ------------------------------------------------------------------ auth

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Tell us your name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  phone: phoneSchema.optional(),
  password: passwordSchema,
  role: z.enum(["CUSTOMER", "RETAILER"]).default("CUSTOMER"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: passwordSchema,
});

// --------------------------------------------------------------- address

export const addressSchema = z.object({
  label: z.enum(["HOME", "WORK", "OTHER"]).default("HOME"),
  recipient: z.string().trim().min(2, "Who should we hand this to?").max(80),
  phone: phoneSchema,
  line1: z.string().trim().min(4, "Add a flat, building or street.").max(160),
  line2: z.string().trim().max(160).optional().or(z.literal("")),
  landmark: z.string().trim().max(120).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: pincodeSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().default(false),
  instructions: z.string().trim().max(200).optional().or(z.literal("")),
});

// ----------------------------------------------------------------- store

/**
 * The bare object, exported so a route can `.partial()` it for a PATCH or
 * `.extend()` it. A `.refine()` produces a ZodEffects, which has neither —
 * splitting the shape from the rule keeps one source of truth for both.
 */
export const storeFields = z.object({
  name: z.string().trim().min(2, "Name your shop.").max(80),
  legalName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(80),
  contactPhone: phoneSchema,
  email: z.string().email().optional().or(z.literal("")),
  categoryId: uuid,
  description: z.string().trim().max(600).optional().or(z.literal("")),
  gstin: z
    .string()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "Check the GSTIN format.")
    .optional()
    .or(z.literal("")),
  line1: z.string().trim().min(4).max(160),
  line2: z.string().trim().max(160).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: pincodeSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  deliveryRadiusKm: z.number().min(0.5, "At least 500 m.").max(25, "25 km is the maximum."),
  minOrderPaise: paise,
  deliveryFeePaise: paise,
  freeDeliveryOverPaise: paise.nullable().optional(),
  prepTimeMins: z.number().int().min(5).max(240),
  offersDelivery: z.boolean().default(true),
  offersPickup: z.boolean().default(true),
  hours: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        opensAt: z.number().int().min(0).max(1439),
        closesAt: z.number().int().min(0).max(1439),
        isClosed: z.boolean().default(false),
      }),
    )
    .length(7, "Set hours for every day."),
});

export const storeOnboardingSchema = storeFields.refine(
  (v) => v.offersDelivery || v.offersPickup,
  { message: "Offer delivery, pickup, or both.", path: ["offersDelivery"] },
);

// --------------------------------------------------------------- product

export const productFields = z.object({
  name: z.string().trim().min(2, "Name the product.").max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  brand: z.string().trim().max(60).optional().or(z.literal("")),
  categoryId: uuid,
  pricePaise: paise.refine((v) => v > 0, "Set a price above zero."),
  comparePaise: paise.nullable().optional(),
  taxRateBps: z.number().int().min(0).max(5000).default(0),
  unitLabel: z.string().trim().min(1).max(40).default("unit"),
  sku: z.string().trim().max(40).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  seoTitle: z.string().trim().max(70).optional().or(z.literal("")),
  seoDescription: z.string().trim().max(160).optional().or(z.literal("")),
  stock: z.number().int().min(0).max(1_000_000).default(0),
  lowStockAt: z.number().int().min(0).max(10_000).default(5),
  images: z.array(z.object({ objectKey: z.string().min(1), alt: z.string().max(120).optional() })).max(8),
  variants: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        value: z.string().trim().min(1).max(40),
        priceDeltaPaise: z.number().int().min(-10_000_000).max(10_000_000).default(0),
        sku: z.string().trim().max(40).optional(),
        stock: z.number().int().min(0).max(1_000_000).default(0),
      }),
    )
    .max(20)
    .default([]),
});

/** A struck-through price below the selling price is a fake discount. */
export const comparePriceRule = (v: { comparePaise?: number | null; pricePaise?: number }) =>
  v.comparePaise == null || v.pricePaise == null || v.comparePaise > v.pricePaise;

export const productSchema = productFields.refine(comparePriceRule, {
  message: "The struck-through price should be higher than the selling price.",
  path: ["comparePaise"],
});

// ------------------------------------------------------------------ cart

export const addToCartSchema = z.object({
  productId: uuid,
  variantId: uuid.nullable().optional(),
  quantity: z.number().int().min(1, "Add at least one.").max(50, "50 is the per-item limit."),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

// -------------------------------------------------------------- checkout

export const checkoutSchema = z.object({
  storeId: uuid,
  fulfilment: z.enum(["DELIVERY", "PICKUP"]),
  addressId: uuid.nullable(),
  couponCode: z.string().trim().max(32).nullable().optional(),
  instructions: z.string().trim().max(300).nullable().optional(),
  paymentMethod: z.enum(["CARD", "UPI", "NETBANKING", "WALLET", "COD"]),
  expectedTotalPaise: paise,
}).refine((v) => v.fulfilment === "PICKUP" || v.addressId !== null, {
  message: "Choose a delivery address.",
  path: ["addressId"],
});

// ---------------------------------------------------------------- orders

export const orderTransitionSchema = z.object({
  to: z.enum([
    "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "REFUNDED", "FAILED",
  ]),
  reason: z.string().trim().max(300).optional(),
});

// --------------------------------------------------------------- reviews

export const reviewSchema = z.object({
  orderId: uuid,
  target: z.enum(["PRODUCT", "STORE"]),
  productId: uuid.nullable().optional(),
  storeId: uuid.nullable().optional(),
  rating: z.number().int().min(1, "Pick a rating.").max(5),
  title: z.string().trim().max(80).optional().or(z.literal("")),
  body: z.string().trim().max(1500).optional().or(z.literal("")),
  imageKeys: z.array(z.string()).max(4).default([]),
}).refine((v) => (v.target === "PRODUCT" ? !!v.productId : !!v.storeId), {
  message: "We couldn't tell what you're reviewing.",
  path: ["target"],
});

// --------------------------------------------------------------- coupons

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(24).regex(/^[A-Z0-9]+$/, "Letters and numbers only."),
  scope: z.enum(["PLATFORM", "STORE"]),
  storeId: uuid.nullable().optional(),
  description: z.string().trim().max(160).optional().or(z.literal("")),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().int().min(1),
  minOrderPaise: paise.default(0),
  maxDiscountPaise: paise.nullable().optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  totalUsageLimit: z.number().int().min(1).nullable().optional(),
  perUserLimit: z.number().int().min(1).max(100).default(1),
  isActive: z.boolean().default(true),
})
  .refine((v) => v.endsAt > v.startsAt, { message: "The end date must come after the start.", path: ["endsAt"] })
  .refine((v) => v.discountType !== "PERCENTAGE" || v.discountValue <= 100, {
    message: "A percentage can't exceed 100.",
    path: ["discountValue"],
  })
  .refine((v) => v.scope !== "STORE" || !!v.storeId, { message: "Pick a shop.", path: ["storeId"] });

// ------------------------------------------------------------- inventory

export const stockAdjustmentSchema = z.object({
  inventoryId: uuid,
  delta: z.number().int().refine((v) => v !== 0, "Enter a change other than zero."),
  reason: z.enum(["RESTOCK", "MANUAL_ADJUSTMENT", "RETURN", "DAMAGE"]),
  note: z.string().trim().max(200).optional(),
});

// ------------------------------------------------------------ admin ops

export const retailerDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "UNDER_REVIEW", "SUSPENDED"]),
  reason: z.string().trim().max(300).optional(),
}).refine((v) => v.decision !== "REJECTED" || !!v.reason, {
  message: "Tell the applicant why.",
  path: ["reason"],
});

// ---------------------------------------------------------------- upload

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const uploadRequestSchema = z.object({
  filename: z.string().min(1).max(200),
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_IMAGE_BYTES),
  purpose: z.enum(["PRODUCT", "STORE_LOGO", "STORE_BANNER", "AVATAR", "REVIEW", "DOCUMENT"]),
});

// --------------------------------------------------------------- queries

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(50).default(20),
});

export const nearbyQuerySchema = paginationSchema.extend({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(0.5).max(25).default(8),
  category: z.string().max(60).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  deliveryOnly: z.coerce.boolean().optional(),
  openNow: z.coerce.boolean().optional(),
  hasOffers: z.coerce.boolean().optional(),
  maxDeliveryMins: z.coerce.number().int().min(5).max(240).optional(),
  sort: z.enum(["distance", "rating", "delivery_time", "min_order"]).default("distance"),
});

export const searchQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(120).default(""),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.5).max(25).default(8),
  category: z.string().max(60).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(["relevance", "price_asc", "price_desc", "rating"]).default("relevance"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type StoreOnboardingInput = z.infer<typeof storeOnboardingSchema>;
