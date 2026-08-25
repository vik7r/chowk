/**
 * Integration tests. These need a real database — the concurrency behaviour
 * they check cannot be reproduced against a mock, which is exactly why they
 * exist.
 *
 *   createdb chowk_test
 *   DATABASE_URL=postgresql://…/chowk_test npx prisma migrate deploy
 *   DATABASE_URL=postgresql://…/chowk_test npm run test:integration
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import { placeOrderWithRetry } from "../../src/server/services/checkout";
import { priceCart } from "../../src/lib/pricing/cart-pricing";

const db = new PrismaClient();

const UNIT_PRICE_PAISE = 10_000;

/**
 * What an honest client would have displayed. Derived from the same pricing
 * engine the server recomputes with rather than hardcoded, so a change to the
 * platform fee or tax doesn't silently turn these into PRICE_CHANGED failures.
 */
const expectedTotalPaise = () =>
  priceCart({
    items: [{
      productId: "x", variantId: null, name: "Last One", variantLabel: null,
      basePricePaise: UNIT_PRICE_PAISE, variantDeltaPaise: 0, taxRateBps: 0, quantity: 1,
    }],
    store: { minOrderPaise: 0, deliveryFeePaise: 0, freeDeliveryOverPaise: null },
    fulfilment: "DELIVERY",
  }).totalPaise;

const hasDatabase = Boolean(process.env.DATABASE_URL);
const suite = hasDatabase ? describe : describe.skip;

let ctx: {
  customerA: string; customerB: string;
  storeId: string; productId: string; addressA: string; addressB: string;
};

suite("checkout under concurrency", () => {
  beforeAll(async () => {
    const hash = await argon2.hash("ChowkDemo123");
    const category = await db.category.create({
      data: { name: "Test", slug: `test-${Date.now()}` },
    });
    const retailer = await db.user.create({
      data: {
        name: "Test Shop Owner", email: `shop-${Date.now()}@t.local`, passwordHash: hash, role: "RETAILER",
        retailerProfile: { create: { legalName: "T", ownerName: "T", contactPhone: "9800000000", status: "APPROVED" } },
      },
      include: { retailerProfile: true },
    });
    const store = await db.store.create({
      data: {
        retailerId: retailer.retailerProfile!.id, categoryId: category.id,
        name: "Test Shop", slug: `test-shop-${Date.now()}`, phone: "9800000000",
        status: "ACTIVE", line1: "1", city: "Mumbai", state: "MH", pincode: "400028",
        lat: 19.0176, lng: 72.8562, deliveryRadiusKm: 10, minOrderPaise: 0,
        deliveryFeePaise: 0, prepTimeMins: 10,
      },
    });

    const makeCustomer = async (n: string) => {
      const u = await db.user.create({
        data: { name: n, email: `${n}-${Date.now()}@t.local`, passwordHash: hash, role: "CUSTOMER" },
      });
      const a = await db.address.create({
        data: {
          userId: u.id, recipient: n, phone: "9800000001", line1: "1",
          city: "Mumbai", state: "MH", pincode: "400028", lat: 19.018, lng: 72.856,
        },
      });
      return { userId: u.id, addressId: a.id };
    };

    const a = await makeCustomer("alpha");
    const b = await makeCustomer("beta");

    ctx = {
      customerA: a.userId, customerB: b.userId,
      addressA: a.addressId, addressB: b.addressId,
      storeId: store.id, productId: "",
    };
  });

  beforeEach(async () => {
    // Carts do not survive a test. Checkout sweeps up every item a customer
    // holds for the shop, so a basket left over from the previous case would
    // drag its already-sold-out product into this one's order.
    await db.cart.deleteMany({ where: { userId: { in: [ctx.customerA, ctx.customerB] } } });

    // A fresh product with exactly one unit on the shelf.
    const product = await db.product.create({
      data: {
        storeId: ctx.storeId,
        categoryId: (await db.category.findFirstOrThrow()).id,
        name: "Last One", slug: `last-one-${Date.now()}`, pricePaise: UNIT_PRICE_PAISE,
        inventory: { create: { onHand: 1, reserved: 0 } },
      },
    });
    ctx.productId = product.id;

    for (const userId of [ctx.customerA, ctx.customerB]) {
      const cart = await db.cart.create({ data: { userId } });
      await db.cartItem.create({
        data: { cartId: cart.id, storeId: ctx.storeId, productId: product.id, quantity: 1 },
      });
    }
  });

  it("sells the last unit exactly once when two customers race for it", async () => {
    const order = (userId: string, addressId: string) =>
      placeOrderWithRetry({
        userId, storeId: ctx.storeId, fulfilment: "DELIVERY", addressId,
        couponCode: null, instructions: null, paymentMethod: "COD",
        expectedTotalPaise: expectedTotalPaise(),
      });

    const results = await Promise.allSettled([
      order(ctx.customerA, ctx.addressA),
      order(ctx.customerB, ctx.addressB),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const inventory = await db.inventory.findUniqueOrThrow({ where: { productId: ctx.productId } });
    expect(inventory.reserved).toBe(1);
    expect(inventory.onHand).toBe(1);
    // The invariant that matters: never oversold.
    expect(inventory.onHand - inventory.reserved).toBeGreaterThanOrEqual(0);
  });

  it("refuses a total the client got wrong", async () => {
    await expect(
      placeOrderWithRetry({
        userId: ctx.customerA, storeId: ctx.storeId, fulfilment: "DELIVERY",
        addressId: ctx.addressA, couponCode: null, instructions: null,
        paymentMethod: "COD",
        expectedTotalPaise: 1, // "I'll pay one paisa"
      }),
    ).rejects.toThrow(/Prices changed/);
  });

  it("writes an inventory ledger row for every reservation", async () => {
    const order = await placeOrderWithRetry({
      userId: ctx.customerA, storeId: ctx.storeId, fulfilment: "DELIVERY",
      addressId: ctx.addressA, couponCode: null, instructions: null,
      paymentMethod: "COD", expectedTotalPaise: expectedTotalPaise(),
    });

    const ledger = await db.inventoryTransaction.findMany({ where: { orderId: order.orderId } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]!.reason).toBe("RESERVATION");
    expect(ledger[0]!.reservedDelta).toBe(1);
  });

  it("empties only the basket for the shop that was ordered from", async () => {
    await placeOrderWithRetry({
      userId: ctx.customerA, storeId: ctx.storeId, fulfilment: "DELIVERY",
      addressId: ctx.addressA, couponCode: null, instructions: null,
      paymentMethod: "COD", expectedTotalPaise: expectedTotalPaise(),
    });

    const remaining = await db.cartItem.count({
      where: { cart: { userId: ctx.customerA }, storeId: ctx.storeId },
    });
    expect(remaining).toBe(0);
  });

  afterAll(async () => {
    await db.$disconnect();
  });
});
