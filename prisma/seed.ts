/**
 * Development seed. Realistic enough to exercise every screen: shops at real
 * Mumbai coordinates so distance and radius filtering do something visible,
 * stock levels that trip the low-stock badge, and orders spread across the
 * status graph so the timeline and the retailer queue both have content.
 *
 * Refuses to run against production. Seed data must never be mistaken for
 * real data, so every account here uses an @chowk.local address.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import argon2 from "argon2";

const db = new PrismaClient();

if (process.env.NODE_ENV === "production" && !process.env.ALLOW_PRODUCTION_SEED) {
  throw new Error("Refusing to seed a production database. Set ALLOW_PRODUCTION_SEED=1 to override.");
}

const PASSWORD = "ChowkDemo123";
const rupees = (n: number) => Math.round(n * 100);

/** Real coordinates around Dadar, Matunga and Sion — a walkable cluster. */
const NEIGHBOURHOOD = { lat: 19.0176, lng: 72.8562 };

async function main() {
  console.log("Clearing existing seed data…");
  await db.$transaction([
    db.auditLog.deleteMany(), db.notification.deleteMany(), db.webhookEvent.deleteMany(),
    db.couponUsage.deleteMany(), db.review.deleteMany(), db.dispute.deleteMany(),
    db.delivery.deleteMany(), db.payment.deleteMany(), db.orderEvent.deleteMany(),
    db.orderItem.deleteMany(), db.order.deleteMany(),
    db.cartItem.deleteMany(), db.cart.deleteMany(),
    db.inventoryTransaction.deleteMany(), db.inventory.deleteMany(),
    db.productVariant.deleteMany(), db.productImage.deleteMany(), db.product.deleteMany(),
    db.coupon.deleteMany(), db.storeHour.deleteMany(), db.store.deleteMany(),
    db.retailerDocument.deleteMany(), db.retailerProfile.deleteMany(),
    db.customerProfile.deleteMany(), db.address.deleteMany(),
    db.searchQuery.deleteMany(), db.recentlyViewed.deleteMany(), db.favourite.deleteMany(),
    db.session.deleteMany(), db.verificationToken.deleteMany(), db.user.deleteMany(),
    db.category.deleteMany(), db.platformSetting.deleteMany(),
  ]);

  const passwordHash = await argon2.hash(PASSWORD, {
    type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1,
  });

  // ------------------------------------------------------------ categories
  console.log("Creating categories…");
  const categoryData = [
    { name: "Groceries", slug: "groceries", icon: "🛒" },
    { name: "Fruit & Vegetables", slug: "fruit-veg", icon: "🥬" },
    { name: "Bakery", slug: "bakery", icon: "🥖" },
    { name: "Chemist", slug: "chemist", icon: "💊" },
    { name: "Stationery", slug: "stationery", icon: "✏️" },
    { name: "Hardware", slug: "hardware", icon: "🔧" },
    { name: "Sweets & Snacks", slug: "sweets", icon: "🍬" },
    { name: "Dairy", slug: "dairy", icon: "🥛" },
  ];
  const categories = await Promise.all(
    categoryData.map((c, i) => db.category.create({ data: { ...c, position: i } })),
  );
  const cat = (slug: string) => categories.find((c) => c.slug === slug)!;

  // ----------------------------------------------------------------- users
  console.log("Creating accounts…");
  const superAdmin = await db.user.create({
    data: {
      name: "Platform Owner", email: "owner@chowk.local", passwordHash,
      role: "SUPER_ADMIN", emailVerifiedAt: new Date(),
    },
  });
  await db.user.create({
    data: {
      name: "Ops Admin", email: "admin@chowk.local", passwordHash,
      role: "ADMIN", emailVerifiedAt: new Date(),
    },
  });

  const customers = await Promise.all(
    [
      { name: "Anjali Deshmukh", email: "anjali@chowk.local", phone: "9820011001" },
      { name: "Rohan Kulkarni", email: "rohan@chowk.local", phone: "9820011002" },
      { name: "Sara Pinto", email: "sara@chowk.local", phone: "9820011003" },
      { name: "Imran Shaikh", email: "imran@chowk.local", phone: "9820011004" },
    ].map((c) =>
      db.user.create({
        data: {
          ...c, passwordHash, role: "CUSTOMER", emailVerifiedAt: new Date(),
          customerProfile: { create: { defaultLat: NEIGHBOURHOOD.lat, defaultLng: NEIGHBOURHOOD.lng } },
          addresses: {
            create: {
              label: "HOME", recipient: c.name, phone: c.phone,
              line1: "12 Shivaji Park Road", city: "Mumbai", state: "Maharashtra",
              pincode: "400028",
              lat: NEIGHBOURHOOD.lat + (Math.random() - 0.5) * 0.012,
              lng: NEIGHBOURHOOD.lng + (Math.random() - 0.5) * 0.012,
              isDefault: true,
            },
          },
        },
      }),
    ),
  );

  await db.user.create({
    data: { name: "Delivery Rider", email: "rider@chowk.local", passwordHash, role: "DELIVERY_PARTNER" },
  });

  // ----------------------------------------------------------------- shops
  console.log("Creating shops and stock…");
  const shopBlueprints = [
    {
      name: "Kamat Kirana Stores", owner: "Suresh Kamat", email: "kamat@chowk.local",
      phone: "9820022001", category: "groceries", status: "APPROVED" as const,
      lat: 19.0186, lng: 72.8540, radius: 4, minOrder: 15000, deliveryFee: 2500, freeOver: 60000,
      prep: 20, rating: 4.6, ratingCount: 214,
      description: "Three generations on the same corner. Everything for the month's stocking-up.",
      products: [
        { name: "Toor Dal", brand: "Local Mill", price: 168, mrp: 185, unit: "1 kg", stock: 40, tax: 0 },
        { name: "Basmati Rice", brand: "India Gate", price: 420, mrp: 460, unit: "5 kg", stock: 18, tax: 0 },
        { name: "Sunflower Oil", brand: "Fortune", price: 145, mrp: 160, unit: "1 L", stock: 3, tax: 500 },
        { name: "Amul Butter", brand: "Amul", price: 62, mrp: 64, unit: "100 g", stock: 26, tax: 1200 },
        { name: "Tata Salt", brand: "Tata", price: 28, mrp: 30, unit: "1 kg", stock: 60, tax: 0 },
        { name: "Parle-G Biscuits", brand: "Parle", price: 10, mrp: 10, unit: "pack", stock: 120, tax: 1800 },
        { name: "Wheat Atta", brand: "Aashirvaad", price: 245, mrp: 265, unit: "5 kg", stock: 22, tax: 0 },
        { name: "Detergent Powder", brand: "Surf Excel", price: 118, mrp: 130, unit: "1 kg", stock: 0, tax: 1800 },
      ],
    },
    {
      name: "Matunga Fresh Produce", owner: "Lata Iyer", email: "lata@chowk.local",
      phone: "9820022002", category: "fruit-veg", status: "APPROVED" as const,
      lat: 19.0270, lng: 72.8570, radius: 3, minOrder: 10000, deliveryFee: 2000, freeOver: 40000,
      prep: 15, rating: 4.8, ratingCount: 341,
      description: "Picked at the Dadar market at 5am. If it isn't fresh, we don't stock it.",
      products: [
        { name: "Alphonso Mangoes", brand: null, price: 640, mrp: 750, unit: "dozen", stock: 12, tax: 0 },
        { name: "Tomatoes", brand: null, price: 34, mrp: 40, unit: "500 g", stock: 55, tax: 0 },
        { name: "Coriander Bunch", brand: null, price: 15, mrp: null, unit: "bunch", stock: 4, tax: 0 },
        { name: "Onions", brand: null, price: 46, mrp: 55, unit: "1 kg", stock: 80, tax: 0 },
        { name: "Bananas", brand: null, price: 58, mrp: null, unit: "dozen", stock: 30, tax: 0 },
        { name: "Baby Spinach", brand: null, price: 42, mrp: 50, unit: "250 g", stock: 2, tax: 0 },
      ],
    },
    {
      name: "Yazdani Bakery", owner: "Farid Irani", email: "farid@chowk.local",
      phone: "9820022003", category: "bakery", status: "APPROVED" as const,
      lat: 19.0142, lng: 72.8610, radius: 2.5, minOrder: 8000, deliveryFee: 3000, freeOver: null,
      prep: 25, rating: 4.9, ratingCount: 892,
      description: "Wood-fired since 1953. The brun maska is the reason people cross town.",
      products: [
        { name: "Brun Pav", brand: null, price: 40, mrp: null, unit: "pack of 6", stock: 25, tax: 500 },
        { name: "Mawa Cake", brand: null, price: 90, mrp: 100, unit: "piece", stock: 8, tax: 500 },
        { name: "Khari Biscuit", brand: null, price: 120, mrp: null, unit: "250 g", stock: 15, tax: 500 },
        { name: "Whole Wheat Loaf", brand: null, price: 55, mrp: 60, unit: "400 g", stock: 1, tax: 500 },
        { name: "Chocolate Walnut Brownie", brand: null, price: 75, mrp: null, unit: "piece", stock: 20, tax: 500 },
      ],
    },
    {
      name: "Sion Medical & General", owner: "Dr. Neeta Rao", email: "neeta@chowk.local",
      phone: "9820022004", category: "chemist", status: "APPROVED" as const,
      lat: 19.0400, lng: 72.8620, radius: 5, minOrder: 0, deliveryFee: 2000, freeOver: 50000,
      prep: 12, rating: 4.4, ratingCount: 156,
      description: "Open till midnight. Prescriptions, first aid and everyday essentials.",
      products: [
        { name: "Digital Thermometer", brand: "Dr Trust", price: 299, mrp: 399, unit: "unit", stock: 14, tax: 1200 },
        { name: "Antiseptic Liquid", brand: "Dettol", price: 165, mrp: 180, unit: "550 ml", stock: 30, tax: 1800 },
        { name: "Adhesive Bandages", brand: "Band-Aid", price: 85, mrp: 95, unit: "box of 30", stock: 45, tax: 1200 },
        { name: "Hand Sanitiser", brand: "Lifebuoy", price: 99, mrp: 120, unit: "500 ml", stock: 5, tax: 1800 },
      ],
    },
    {
      name: "Dadar Stationery Mart", owner: "Prakash Jain", email: "prakash@chowk.local",
      phone: "9820022005", category: "stationery", status: "APPROVED" as const,
      lat: 19.0210, lng: 72.8440, radius: 3.5, minOrder: 12000, deliveryFee: 2500, freeOver: null,
      prep: 18, rating: 4.2, ratingCount: 78,
      description: "School lists filled in ten minutes. Bulk rates for offices.",
      products: [
        { name: "A4 Copier Paper", brand: "JK", price: 340, mrp: 380, unit: "500 sheets", stock: 25, tax: 1200 },
        { name: "Gel Pen Set", brand: "Cello", price: 120, mrp: 150, unit: "pack of 10", stock: 40, tax: 1200 },
        { name: "Spiral Notebook", brand: "Classmate", price: 65, mrp: 75, unit: "200 pages", stock: 60, tax: 1200 },
        { name: "Geometry Box", brand: "Camlin", price: 185, mrp: 210, unit: "set", stock: 3, tax: 1800 },
      ],
    },
    {
      name: "Wadala Hardware House", owner: "Anil Gupta", email: "anil@chowk.local",
      phone: "9820022006", category: "hardware", status: "PENDING" as const,
      lat: 19.0170, lng: 72.8600, radius: 4, minOrder: 20000, deliveryFee: 4000, freeOver: null,
      prep: 30, rating: 0, ratingCount: 0,
      description: "Awaiting review — this shop demonstrates the approval queue.",
      products: [
        { name: "LED Bulb 9W", brand: "Philips", price: 130, mrp: 160, unit: "unit", stock: 50, tax: 1200 },
      ],
    },
  ];

  const stores: { id: string; name: string; retailerUserId: string; products: { id: string; price: number }[] }[] = [];

  for (const bp of shopBlueprints) {
    const retailerUser = await db.user.create({
      data: {
        name: bp.owner, email: bp.email, phone: bp.phone, passwordHash,
        role: "RETAILER", emailVerifiedAt: new Date(),
        retailerProfile: {
          create: {
            legalName: `${bp.name} Pvt Ltd`, ownerName: bp.owner, contactPhone: bp.phone,
            status: bp.status,
            ...(bp.status === "APPROVED" ? { reviewedAt: new Date(), reviewedById: superAdmin.id } : {}),
          },
        },
      },
      include: { retailerProfile: true },
    });

    const store = await db.store.create({
      data: {
        retailerId: retailerUser.retailerProfile!.id,
        categoryId: cat(bp.category).id,
        name: bp.name,
        slug: bp.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        description: bp.description,
        phone: bp.phone, email: bp.email,
        status: bp.status === "APPROVED" ? "ACTIVE" : "DRAFT",
        line1: `${Math.floor(Math.random() * 90) + 10}, Main Road`,
        city: "Mumbai", state: "Maharashtra", pincode: "400028",
        lat: bp.lat, lng: bp.lng,
        deliveryRadiusKm: bp.radius,
        minOrderPaise: bp.minOrder,
        deliveryFeePaise: bp.deliveryFee,
        freeDeliveryOverPaise: bp.freeOver,
        prepTimeMins: bp.prep,
        ratingAvg: bp.rating, ratingCount: bp.ratingCount,
        hours: {
          create: Array.from({ length: 7 }, (_, day) => ({
            dayOfWeek: day,
            opensAt: day === 0 ? 9 * 60 : 8 * 60,
            closesAt: bp.category === "chemist" ? 24 * 60 - 1 : day === 0 ? 13 * 60 : 21 * 60 + 30,
            isClosed: false,
          })),
        },
      },
    });

    const created: { id: string; price: number }[] = [];
    for (const p of bp.products) {
      const product = await db.product.create({
        data: {
          storeId: store.id,
          categoryId: cat(bp.category).id,
          name: p.name,
          slug: p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          brand: p.brand,
          description: `${p.name}${p.brand ? ` from ${p.brand}` : ""}. Sold by ${bp.name}.`,
          searchText: [p.name, p.brand, bp.name, cat(bp.category).name].filter(Boolean).join(" ").toLowerCase(),
          pricePaise: rupees(p.price),
          comparePaise: p.mrp ? rupees(p.mrp) : null,
          taxRateBps: p.tax,
          unitLabel: p.unit,
          sku: `${bp.category.slice(0, 3).toUpperCase()}-${Math.floor(Math.random() * 9000) + 1000}`,
          inventory: { create: { onHand: p.stock, reserved: 0, lowStockAt: 5 } },
        },
      });
      created.push({ id: product.id, price: rupees(p.price) });
    }

    stores.push({ id: store.id, name: bp.name, retailerUserId: retailerUser.id, products: created });
    console.log(`  ${bp.name} — ${bp.products.length} products`);
  }

  // --------------------------------------------------------------- coupons
  console.log("Creating offers…");
  const now = new Date();
  const inAMonth = new Date(Date.now() + 30 * 86_400_000);

  await db.coupon.createMany({
    data: [
      {
        code: "CHOWK50", scope: "PLATFORM", storeId: null,
        description: "50% off your first order, up to ₹100",
        discountType: "PERCENTAGE", discountValue: 50,
        minOrderPaise: rupees(150), maxDiscountPaise: rupees(100),
        startsAt: now, endsAt: inAMonth, perUserLimit: 1, totalUsageLimit: 1000,
      },
      {
        code: "FRESH20", scope: "STORE", storeId: stores[1]!.id,
        description: "₹20 off fruit and vegetables",
        discountType: "FIXED", discountValue: rupees(20),
        minOrderPaise: rupees(200), startsAt: now, endsAt: inAMonth, perUserLimit: 3,
      },
      {
        code: "MONSOON10", scope: "PLATFORM", storeId: null,
        description: "10% off, up to ₹60",
        discountType: "PERCENTAGE", discountValue: 10,
        minOrderPaise: rupees(300), maxDiscountPaise: rupees(60),
        startsAt: now, endsAt: inAMonth, perUserLimit: 5,
      },
    ],
  });

  // ---------------------------------------------------------------- orders
  console.log("Creating order history…");
  const statuses = ["DELIVERED", "DELIVERED", "OUT_FOR_DELIVERY", "PROCESSING", "CONFIRMED", "PENDING", "CANCELLED"] as const;

  for (let i = 0; i < 24; i++) {
    const customer = customers[i % customers.length]!;
    const store = stores[i % (stores.length - 1)]!; // skip the unapproved shop
    const status = statuses[i % statuses.length]!;
    const picked = store.products.slice(0, (i % 3) + 1);
    if (picked.length === 0) continue;

    const address = await db.address.findFirst({ where: { userId: customer.id } });
    const subtotal = picked.reduce((s, p) => s + p.price * ((i % 2) + 1), 0);
    const deliveryFee = 2500;
    const platformFee = Math.min(Math.round(subtotal * 0.02), 2000);
    const total = subtotal + deliveryFee + platformFee;
    const placedAt = new Date(Date.now() - (i + 1) * 8 * 3_600_000);

    const order = await db.order.create({
      data: {
        orderNumber: `CK-${(100000 + i * 7919).toString(16).toUpperCase().padStart(6, "0")}`,
        userId: customer.id, storeId: store.id, addressId: address?.id ?? null,
        status, fulfilment: "DELIVERY",
        subtotalPaise: subtotal, deliveryFeePaise: deliveryFee, platformFeePaise: platformFee,
        totalPaise: total,
        commissionPaise: Math.round(subtotal * 0.08),
        payoutPaise: subtotal - Math.round(subtotal * 0.08),
        placedAt, createdAt: placedAt,
        ...(status === "DELIVERED" ? { confirmedAt: placedAt, deliveredAt: new Date(placedAt.getTime() + 45 * 60_000) } : {}),
        ...(status === "CANCELLED" ? { cancelledAt: placedAt, cancelReason: "Changed my mind" } : {}),
        shipRecipient: address?.recipient, shipPhone: address?.phone,
        shipLine1: address?.line1, shipCity: address?.city, shipPincode: address?.pincode,
        shipLat: address?.lat, shipLng: address?.lng,
        items: {
          create: picked.map((p, n) => ({
            productId: p.id,
            nameSnapshot: `Item ${n + 1}`,
            unitPricePaise: p.price,
            quantity: (i % 2) + 1,
            lineTotalPaise: p.price * ((i % 2) + 1),
          })),
        },
        events: { create: { from: null, to: "PENDING", actorId: customer.id, actorRole: "CUSTOMER", createdAt: placedAt } },
        payments: {
          create: {
            method: i % 3 === 0 ? "COD" : "UPI",
            status: status === "DELIVERED" ? "CAPTURED" : status === "CANCELLED" ? "FAILED" : "CREATED",
            amountPaise: total,
          },
        },
      },
    });

    // Names on the snapshot lines should match the real products.
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    for (const item of items) {
      const product = await db.product.findUnique({ where: { id: item.productId }, select: { name: true } });
      if (product) await db.orderItem.update({ where: { id: item.id }, data: { nameSnapshot: product.name } });
    }

    if (status === "DELIVERED" && i % 2 === 0) {
      await db.review.create({
        data: {
          userId: customer.id, target: "STORE", storeId: store.id, orderId: order.id,
          rating: 4 + (i % 2), title: "Quick and correct",
          body: "Everything arrived as ordered and well within the estimate.",
        },
      });
    }
  }

  // ------------------------------------------------------------- settings
  await db.platformSetting.createMany({
    data: [
      { key: "commission_bps", value: 800 },
      { key: "platform_fee_bps", value: 200 },
      { key: "platform_fee_cap_paise", value: 2000 },
      { key: "require_retailer_approval", value: true },
      { key: "default_delivery_radius_km", value: 4 },
    ],
  });

  const counts = {
    users: await db.user.count(),
    stores: await db.store.count(),
    products: await db.product.count(),
    orders: await db.order.count(),
    reviews: await db.review.count(),
  };

  console.log("\nSeed complete:", counts);
  console.log(`
Sign in with any of these — password for all: ${PASSWORD}

  owner@chowk.local    super admin
  admin@chowk.local    admin
  kamat@chowk.local    retailer, approved, has orders waiting
  anil@chowk.local     retailer, pending approval
  anjali@chowk.local   customer, has order history
  rider@chowk.local    delivery partner
`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
