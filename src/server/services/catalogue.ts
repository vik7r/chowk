import { db } from "@/lib/db";
import { AppError, notFound } from "@/server/http/handler";
import { audit } from "@/server/services/audit";
import { adjustStock } from "@/server/services/inventory";
import { requireStoreAccess, type Actor } from "@/lib/auth/context";
import type { ProductInput } from "@/lib/validations";

/**
 * Retailer catalogue operations: list a product, change it, restock it.
 *
 * Every entry point re-checks that this actor owns the shop the product hangs
 * off. The dashboard only renders your own shops, but that is the UI hiding
 * what you can't do — this is what stops a swapped id in a request body.
 */

/** URL-safe slug, unique within the shop (the DB enforces `[storeId, slug]`). */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "item";
}

async function uniqueSlug(storeId: string, name: string, ignoreId?: string) {
  const base = slugify(name);
  for (let attempt = 0; attempt < 40; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const clash = await db.product.findFirst({
      where: { storeId, slug, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
      select: { id: true },
    });
    if (!clash) return slug;
  }
  // Fall back to something guaranteed free rather than looping forever.
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * The denormalised blob the trigram indexes sit on. Rebuilt on every write —
 * a stale search blob is how a renamed product becomes unfindable.
 */
function searchTextFor(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ").toLowerCase().slice(0, 2000);
}

export async function createProduct(params: {
  storeId: string;
  input: ProductInput & { iconEmoji?: string | null };
  actor: Actor;
}) {
  await requireStoreAccess(params.storeId, params.actor);

  const { input } = params;
  const category = await db.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true, name: true },
  });
  if (!category) throw notFound("that category");

  if (input.comparePaise != null && input.comparePaise <= input.pricePaise) {
    throw new AppError(
      "A compare-at price has to be above the selling price, or it reads as a fake discount.",
      400,
      "BAD_COMPARE_PRICE",
    );
  }

  const slug = await uniqueSlug(params.storeId, input.name);

  const product = await db.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        storeId: params.storeId,
        categoryId: input.categoryId,
        name: input.name,
        slug,
        description: input.description || null,
        brand: input.brand || null,
        iconEmoji: params.input.iconEmoji || null,
        searchText: searchTextFor([input.name, input.brand, input.description, category.name]),
        pricePaise: input.pricePaise,
        comparePaise: input.comparePaise ?? null,
        taxRateBps: input.taxRateBps,
        unitLabel: input.unitLabel,
        sku: input.sku || null,
        isActive: input.isActive,
        images: input.images?.length
          ? {
              create: input.images.map((image, position) => ({
                objectKey: image.objectKey,
                alt: image.alt ?? null,
                position,
              })),
            }
          : undefined,
      },
    });

    // Stock is a separate row so the ledger can hang off it. Opening stock is
    // written as a RESTOCK transaction, not a bare number, so the shelf count
    // stays reconstructable from history from the very first unit.
    const inventory = await tx.inventory.create({
      data: { productId: created.id, onHand: 0, reserved: 0, lowStockAt: input.lowStockAt },
    });

    if (input.stock > 0) {
      await tx.inventory.update({ where: { id: inventory.id }, data: { onHand: input.stock } });
      await tx.inventoryTransaction.create({
        data: {
          inventoryId: inventory.id,
          delta: input.stock,
          reason: "RESTOCK",
          actorId: params.actor.id,
          note: "Opening stock",
        },
      });
    }

    return created;
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "product.create",
    entity: "Product",
    entityId: product.id,
    after: { name: product.name, pricePaise: product.pricePaise, storeId: params.storeId },
  });

  return product;
}

export async function updateProduct(params: {
  productId: string;
  input: Partial<ProductInput> & { iconEmoji?: string | null };
  actor: Actor;
}) {
  const existing = await db.product.findFirst({
    where: { id: params.productId, deletedAt: null },
    include: { category: { select: { name: true } } },
  });
  if (!existing) throw notFound("that product");
  await requireStoreAccess(existing.storeId, params.actor);

  const { input } = params;
  const price = input.pricePaise ?? existing.pricePaise;
  const compare = input.comparePaise === undefined ? existing.comparePaise : input.comparePaise;

  if (compare != null && compare <= price) {
    throw new AppError(
      "A compare-at price has to be above the selling price, or it reads as a fake discount.",
      400,
      "BAD_COMPARE_PRICE",
    );
  }

  const name = input.name ?? existing.name;
  const categoryName = input.categoryId
    ? (await db.category.findUnique({ where: { id: input.categoryId }, select: { name: true } }))?.name
    : existing.category.name;

  const updated = await db.product.update({
    where: { id: existing.id },
    data: {
      name,
      // Renaming re-slugs; the old URL stops resolving, which is the correct
      // trade for a shop's own catalogue that no one has linked to yet.
      slug: name !== existing.name ? await uniqueSlug(existing.storeId, name, existing.id) : existing.slug,
      description: input.description === undefined ? existing.description : input.description || null,
      brand: input.brand === undefined ? existing.brand : input.brand || null,
      iconEmoji: input.iconEmoji === undefined ? existing.iconEmoji : input.iconEmoji || null,
      categoryId: input.categoryId ?? existing.categoryId,
      pricePaise: price,
      comparePaise: compare,
      taxRateBps: input.taxRateBps ?? existing.taxRateBps,
      unitLabel: input.unitLabel ?? existing.unitLabel,
      sku: input.sku === undefined ? existing.sku : input.sku || null,
      isActive: input.isActive ?? existing.isActive,
      searchText: searchTextFor([
        name,
        input.brand === undefined ? existing.brand : input.brand,
        input.description === undefined ? existing.description : input.description,
        categoryName,
      ]),
    },
  });

  if (input.lowStockAt !== undefined) {
    await db.inventory.updateMany({
      where: { productId: existing.id },
      data: { lowStockAt: input.lowStockAt },
    });
  }

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "product.update",
    entity: "Product",
    entityId: existing.id,
    before: { name: existing.name, pricePaise: existing.pricePaise, isActive: existing.isActive },
    after: { name: updated.name, pricePaise: updated.pricePaise, isActive: updated.isActive },
  });

  return updated;
}

/**
 * Restock, or correct a miscount.
 *
 * Delegates to `adjustStock`, which locks the row and refuses to take stock
 * below what open orders have already reserved.
 */
export async function restockProduct(params: {
  productId: string;
  delta: number;
  reason: "RESTOCK" | "MANUAL_ADJUSTMENT" | "RETURN" | "DAMAGE";
  note?: string;
  actor: Actor;
}) {
  const product = await db.product.findFirst({
    where: { id: params.productId, deletedAt: null },
    select: { id: true, name: true, storeId: true, inventory: { select: { id: true } } },
  });
  if (!product) throw notFound("that product");
  await requireStoreAccess(product.storeId, params.actor);

  // Products predating the inventory row still need somewhere to count from.
  const inventoryId =
    product.inventory?.id ??
    (await db.inventory.create({ data: { productId: product.id } })).id;

  const updated = await adjustStock({
    inventoryId,
    delta: params.delta,
    reason: params.reason,
    actorId: params.actor.id,
    note: params.note,
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "inventory.adjust",
    entity: "Product",
    entityId: product.id,
    after: { delta: params.delta, reason: params.reason, onHand: updated.onHand },
  });

  return updated;
}

/** Hide a product without destroying its order history. */
export async function setProductActive(params: {
  productId: string;
  isActive: boolean;
  actor: Actor;
}) {
  const product = await db.product.findFirst({
    where: { id: params.productId, deletedAt: null },
    select: { id: true, storeId: true, isActive: true },
  });
  if (!product) throw notFound("that product");
  await requireStoreAccess(product.storeId, params.actor);

  const updated = await db.product.update({
    where: { id: product.id },
    data: { isActive: params.isActive },
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: params.isActive ? "product.publish" : "product.hide",
    entity: "Product",
    entityId: product.id,
    before: { isActive: product.isActive },
    after: { isActive: updated.isActive },
  });

  return updated;
}

export type VariantInput = {
  id?: string | null;
  name: string;
  value: string;
  priceDeltaPaise: number;
  sku?: string | null;
  stock: number;
  images: { objectKey: string }[];
};

/**
 * Replace a product's variants with the set the form submitted.
 *
 * Variants the customer has already ordered are never destroyed — order items
 * reference them, and deleting one would rewrite history. Those are
 * deactivated instead, so they vanish from the shelf while the old docket
 * still reads correctly. Only variants nobody has touched are removed.
 */
export async function saveVariants(params: {
  productId: string;
  variants: VariantInput[];
  actor: Actor;
}) {
  const product = await db.product.findFirst({
    where: { id: params.productId, deletedAt: null },
    select: { id: true, storeId: true },
  });
  if (!product) throw notFound("that product");
  await requireStoreAccess(product.storeId, params.actor);

  // Two variants with the same option pair collide on [productId, name, value].
  const seen = new Set<string>();
  for (const variant of params.variants) {
    const key = `${variant.name.trim().toLowerCase()}::${variant.value.trim().toLowerCase()}`;
    if (seen.has(key)) {
      throw new AppError(
        `You have two "${variant.name}: ${variant.value}" options. Each combination can only appear once.`,
        400,
        "DUPLICATE_VARIANT",
      );
    }
    seen.add(key);
  }

  await db.$transaction(async (tx) => {
    const existing = await tx.productVariant.findMany({
      where: { productId: product.id },
      select: { id: true, _count: { select: { orderItems: true } } },
    });

    const keptIds = new Set(params.variants.map((v) => v.id).filter(Boolean) as string[]);

    for (const old of existing) {
      if (keptIds.has(old.id)) continue;
      if (old._count.orderItems > 0) {
        await tx.productVariant.update({ where: { id: old.id }, data: { isActive: false } });
      } else {
        await tx.productVariant.delete({ where: { id: old.id } });
      }
    }

    for (const [position, variant] of params.variants.entries()) {
      const data = {
        productId: product.id,
        name: variant.name.trim(),
        value: variant.value.trim(),
        priceDeltaPaise: variant.priceDeltaPaise,
        sku: variant.sku?.trim() || null,
        isActive: true,
      };

      const saved = variant.id
        ? await tx.productVariant.update({ where: { id: variant.id }, data })
        : await tx.productVariant.create({ data });

      // Stock rides with the variant. An opening count is written through the
      // ledger like any other movement, so history stays complete.
      const inventory = await tx.inventory.findUnique({ where: { variantId: saved.id } });
      if (!inventory) {
        const fresh = await tx.inventory.create({
          data: { variantId: saved.id, onHand: 0 },
        });
        if (variant.stock > 0) {
          await tx.inventory.update({ where: { id: fresh.id }, data: { onHand: variant.stock } });
          await tx.inventoryTransaction.create({
            data: {
              inventoryId: fresh.id,
              delta: variant.stock,
              reason: "RESTOCK",
              actorId: params.actor.id,
              note: `Opening stock for ${saved.name}: ${saved.value}`,
            },
          });
        }
      }

      // Images are declarative: whatever the form sent is the gallery now.
      await tx.productImage.deleteMany({ where: { variantId: saved.id } });
      if (variant.images.length > 0) {
        await tx.productImage.createMany({
          data: variant.images.map((image, index) => ({
            productId: product.id,
            variantId: saved.id,
            objectKey: image.objectKey,
            position: position * 100 + index,
          })),
        });
      }
    }
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "product.variants.save",
    entity: "Product",
    entityId: product.id,
    after: { count: params.variants.length },
  });

  return db.productVariant.findMany({
    where: { productId: product.id },
    include: { inventory: true, images: { orderBy: { position: "asc" } } },
    orderBy: { value: "asc" },
  });
}

/** Replace the product-level gallery (the images shown for every variant). */
export async function saveProductImages(params: {
  productId: string;
  images: { objectKey: string }[];
  actor: Actor;
}) {
  const product = await db.product.findFirst({
    where: { id: params.productId, deletedAt: null },
    select: { id: true, storeId: true },
  });
  if (!product) throw notFound("that product");
  await requireStoreAccess(product.storeId, params.actor);

  await db.$transaction(async (tx) => {
    // Only the product-level ones — a variant's gallery is its own business.
    await tx.productImage.deleteMany({ where: { productId: product.id, variantId: null } });
    if (params.images.length > 0) {
      await tx.productImage.createMany({
        data: params.images.map((image, position) => ({
          productId: product.id,
          objectKey: image.objectKey,
          position,
        })),
      });
    }
  });

  return db.productImage.findMany({
    where: { productId: product.id },
    orderBy: { position: "asc" },
  });
}

/** One product plus everything its edit form needs. */
export async function getProductForEdit(productId: string, actor: Actor) {
  const product = await db.product.findFirst({
    where: { id: productId, deletedAt: null },
    include: {
      images: { orderBy: { position: "asc" } },
      inventory: true,
      variants: {
        where: { isActive: true },
        orderBy: { value: "asc" },
        include: {
          inventory: true,
          images: { orderBy: { position: "asc" } },
        },
      },
      category: { select: { id: true, name: true, slug: true } },
      store: { select: { id: true, name: true, slug: true } },
    },
  });
  if (!product) throw notFound("that product");
  await requireStoreAccess(product.storeId, actor);
  return product;
}
