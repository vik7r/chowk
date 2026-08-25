import { db } from "@/lib/db";
import { AppError, notFound } from "@/server/http/handler";
import { audit } from "@/server/services/audit";
import { notifyAdmins } from "@/server/services/notifications";
import type { Actor } from "@/lib/auth/context";
import type { StoreOnboardingInput } from "@/lib/validations";

/**
 * Opening a shop.
 *
 * A retailer profile is the licence; a store is a physical counter under it.
 * One approved retailer may run several — a kirana and the dairy next door are
 * two shops with two addresses, two shelves and two order queues.
 */

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "shop";
}

async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let attempt = 0; attempt < 40; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    // Store slugs are globally unique — they are the public URL.
    const clash = await db.store.findUnique({ where: { slug }, select: { id: true } });
    if (!clash) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

const DEFAULT_HOURS = [
  // 0 = Sunday. A shorter Sunday is the norm on these streets.
  { dayOfWeek: 0, opensAt: 9 * 60, closesAt: 13 * 60, isClosed: false },
  ...[1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    opensAt: 8 * 60,
    closesAt: 21 * 60 + 30,
    isClosed: false,
  })),
];

export async function createStore(params: {
  input: StoreOnboardingInput;
  actor: Actor;
}) {
  const { input, actor } = params;

  const profile = actor.retailerProfileId
    ? await db.retailerProfile.findUnique({
        where: { id: actor.retailerProfileId },
        select: { id: true, status: true },
      })
    : null;

  if (!profile) {
    throw new AppError(
      "Register as a retailer before opening a shop.",
      403,
      "NO_RETAILER_PROFILE",
    );
  }

  // The approval gate lives here as well as in the console guard: a shop that
  // appeared while its owner was still pending would be live on the storefront
  // before anyone had checked who they are.
  if (profile.status !== "APPROVED") {
    throw new AppError(
      "Your retailer registration is still being reviewed. You can open a shop once it's approved.",
      403,
      "RETAILER_NOT_APPROVED",
    );
  }

  const category = await db.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (!category) throw notFound("that category");

  const slug = await uniqueSlug(input.name);

  const store = await db.$transaction(async (tx) => {
    const created = await tx.store.create({
      data: {
        retailerId: profile.id,
        categoryId: input.categoryId,
        name: input.name,
        slug,
        description: input.description || null,
        phone: input.contactPhone,
        email: input.email || null,
        // Live immediately: the retailer behind it is already approved, and a
        // second review step for the same licence helps nobody.
        status: "ACTIVE",
        line1: input.line1,
        line2: input.line2 || null,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        lat: input.lat,
        lng: input.lng,
        deliveryRadiusKm: input.deliveryRadiusKm,
        minOrderPaise: input.minOrderPaise,
        deliveryFeePaise: input.deliveryFeePaise,
        hours: { create: DEFAULT_HOURS },
      },
    });

    return created;
  });

  await audit({
    actorId: actor.id,
    actorRole: actor.role,
    action: "store.create",
    entity: "Store",
    entityId: store.id,
    after: { name: store.name, slug: store.slug, city: store.city },
  });

  await notifyAdmins({
    type: "SYSTEM_ALERT",
    title: "A new shop is live",
    body: `${store.name} opened in ${store.city}.`,
    href: `/store/${store.slug}`,
  }).catch(() => {
    // The shop exists and is audited; a failed notification is not a rollback.
  });

  return store;
}

/** Change a shop's own settings. Ownership is checked by the caller's route. */
export async function updateStore(params: {
  storeId: string;
  input: Partial<StoreOnboardingInput> & { status?: "ACTIVE" | "PAUSED" };
  actor: Actor;
}) {
  const existing = await db.store.findFirst({
    where: { id: params.storeId, deletedAt: null },
    select: { id: true, name: true, status: true },
  });
  if (!existing) throw notFound("that shop");

  const { input } = params;
  const updated = await db.store.update({
    where: { id: existing.id },
    data: {
      name: input.name ?? undefined,
      description: input.description === undefined ? undefined : input.description || null,
      phone: input.contactPhone ?? undefined,
      line1: input.line1 ?? undefined,
      city: input.city ?? undefined,
      state: input.state ?? undefined,
      pincode: input.pincode ?? undefined,
      lat: input.lat ?? undefined,
      lng: input.lng ?? undefined,
      deliveryRadiusKm: input.deliveryRadiusKm ?? undefined,
      minOrderPaise: input.minOrderPaise ?? undefined,
      deliveryFeePaise: input.deliveryFeePaise ?? undefined,
      // PAUSED keeps the shop and its history but takes it off discovery.
      status: input.status ?? undefined,
    },
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "store.update",
    entity: "Store",
    entityId: existing.id,
    before: { name: existing.name, status: existing.status },
    after: { name: updated.name, status: updated.status },
  });

  return updated;
}
