import Link from "next/link";
import { notFound as nextNotFound } from "next/navigation";
import type { Metadata } from "next";
import {
  Bike, Clock, MapPin, Package, Phone, ShoppingBag, Star, Tag,
} from "lucide-react";
import { getStorefront } from "@/server/services/storefront";
import { currentLocation } from "@/lib/location/current";
import { formatDistance } from "@/lib/geo/distance";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { imageUrl } from "@/lib/storage/urls";
import { ProductCard } from "@/components/commerce/ProductCard";
import { Reveal } from "@/components/ui/Motion";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) };
}

export default async function StorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const { highlight, category } = await searchParams;
  const centre = await currentLocation();

  const store = await getStorefront(slug, centre).catch(() => null);
  if (!store) nextNotFound();

  const banner = imageUrl(store.bannerKey, 1400);
  const logo = imageUrl(store.logoKey, 160);

  // Group the shelf by category so a 30-product shop still reads as a shop.
  const groups = new Map<string, typeof store.products>();
  for (const product of store.products) {
    const key = product.category.name;
    groups.set(key, [...(groups.get(key) ?? []), product]);
  }
  const shown = category ? [...groups].filter(([name]) => name === category) : [...groups];

  const inStock = store.products.filter((p) => p.availableStock > 0).length;

  return (
    <>
      {/* ========================================================== banner */}
      <div className="relative h-52 overflow-hidden sm:h-64" style={{ background: "var(--paper-sunken)" }}>
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={banner} alt="" className="h-full w-full object-cover" />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background:
                "radial-gradient(90% 140% at 20% 0%, var(--signal-wash), transparent 60%), radial-gradient(70% 120% at 90% 20%, var(--fresh-wash), transparent 55%)",
            }}
            aria-hidden
          />
        )}
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(180deg, transparent 30%, var(--paper) 100%)" }}
          aria-hidden
        />
      </div>

      {/* ====================================================== identity card */}
      <div className="mx-auto -mt-20 max-w-shell px-4 sm:px-6">
        <div className="glass rise rounded-[var(--radius-xl)] p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-5">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt=""
                className="h-16 w-16 shrink-0 rounded-[var(--radius-lg)] object-cover"
                style={{ boxShadow: "var(--elev-3)" }}
              />
            ) : (
              <span
                className="grid h-16 w-16 shrink-0 place-items-center rounded-[var(--radius-lg)] text-3xl"
                style={{ background: "var(--paper-raised)", boxShadow: "var(--elev-3)" }}
                aria-hidden
              >
                {store.category.icon ?? "🏪"}
              </span>
            )}

            {/* basis, not just flex-1: with min-w-0 this column will shrink to
                nothing rather than trigger the wrap, which on a phone squeezed
                the shop's name into an 85px ribbon one word wide. A basis wide
                enough to be worth reading forces "Call shop" onto its own row
                instead. */}
            <div className="min-w-0 flex-1 basis-[13rem]">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[1.75rem] leading-tight sm:text-[2rem]">{store.name}</h1>
                {store.isOpen ? (
                  <span className="badge badge-open">Open now</span>
                ) : (
                  <span className="badge badge-closed">Closed</span>
                )}
              </div>

              <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
                {store.category.name} · {store.line1}, {store.city}
              </p>

              {store.description && (
                <p className="mt-2.5 max-w-2xl text-[0.9375rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                  {store.description}
                </p>
              )}
            </div>

            <a href={`tel:${store.phone}`} className="btn btn-secondary shrink-0">
              <Phone size={15} /> Call shop
            </a>
          </div>

          {/* Figures strip — every number this shop is judged on, in one row. */}
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border sm:grid-cols-3 lg:grid-cols-6"
              style={{ background: "var(--line)", borderColor: "var(--line)" }}>
            <Figure icon={<Star size={13} />} label="Rating"
                    value={store.ratingCount ? store.ratingAvg.toFixed(1) : "—"}
                    sub={store.ratingCount ? `${store.ratingCount} reviews` : "No reviews yet"} />
            <Figure icon={<MapPin size={13} />} label="Distance"
                    value={formatDistance(store.distanceKm)}
                    sub={store.servesYou ? "Delivers to you" : "Pickup only"} />
            <Figure icon={<Clock size={13} />} label="Ready in"
                    value={`${store.etaMins} min`} sub={`Packs in ${store.prepTimeMins} min`} />
            <Figure icon={<Bike size={13} />} label="Delivery"
                    value={store.deliveryFeePaise === 0 ? "Free" : formatPaise(store.deliveryFeePaise)}
                    sub={store.freeDeliveryOverPaise
                      ? `Free over ${formatPaise(store.freeDeliveryOverPaise)}`
                      : "Flat fee"} />
            <Figure icon={<ShoppingBag size={13} />} label="Minimum"
                    value={store.minOrderPaise === 0 ? "None" : formatPaise(store.minOrderPaise)}
                    sub="Per order" />
            <Figure icon={<Package size={13} />} label="On the shelf"
                    value={String(inStock)} sub={`of ${store.products.length} listed`} />
          </dl>

          {store.coupons.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {store.coupons.map((coupon) => (
                <span
                  key={coupon.code}
                  className="flex items-center gap-2 rounded-[var(--radius)] px-3 py-2 text-[0.8125rem]"
                  style={{ background: "var(--signal-wash)", color: "var(--signal)" }}
                >
                  <Tag size={13} />
                  <span className="num font-semibold">{coupon.code}</span>
                  <span style={{ color: "var(--ink-muted)" }}>
                    {coupon.description ??
                      (coupon.discountType === "PERCENTAGE"
                        ? `${coupon.discountValue}% off`
                        : `${formatPaise(coupon.discountValue)} off`)}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================== shelf */}
      <div className="mx-auto mt-10 grid max-w-shell gap-8 px-4 sm:px-6 lg:grid-cols-[15rem_1fr]">
        {/* Sidebar: categories and hours. Sticky, so the column is never blank. */}
        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-5">
            <nav className="card p-2">
              <p className="eyebrow px-2.5 py-1.5">Aisles</p>
              <Link
                href={`/store/${store.slug}`}
                className="side-link"
                data-active={!category ? "true" : undefined}
              >
                Everything
                <span className="num ml-auto text-xs">{store.products.length}</span>
              </Link>
              {[...groups].map(([name, items]) => (
                <Link
                  key={name}
                  href={`/store/${store.slug}?category=${encodeURIComponent(name)}`}
                  className="side-link"
                  data-active={category === name ? "true" : undefined}
                >
                  <span className="truncate">{name}</span>
                  <span className="num ml-auto text-xs">{items.length}</span>
                </Link>
              ))}
            </nav>

            <div className="card p-4">
              <p className="eyebrow">Opening hours</p>
              <ul className="mt-3 space-y-1.5">
                {store.hours.map((hour) => (
                  <li key={hour.id} className="flex items-baseline justify-between text-[0.8125rem]">
                    <span style={{ color: "var(--ink-muted)" }}>{DAYS[hour.dayOfWeek]}</span>
                    <span className="num" style={{ color: hour.isClosed ? "var(--ink-faint)" : "var(--ink)" }}>
                      {hour.isClosed ? "Closed" : `${clock(hour.opensAt)}–${clock(hour.closesAt)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-4">
              <p className="eyebrow">Fulfilment</p>
              <ul className="mt-3 space-y-2 text-[0.8125rem]">
                <li className="flex items-center gap-2">
                  <Bike size={14} style={{ color: store.offersDelivery ? "var(--fresh)" : "var(--ink-faint)" }} />
                  {store.offersDelivery
                    ? `Delivers within ${store.deliveryRadiusKm} km`
                    : "No delivery"}
                </li>
                <li className="flex items-center gap-2">
                  <ShoppingBag size={14} style={{ color: store.offersPickup ? "var(--fresh)" : "var(--ink-faint)" }} />
                  {store.offersPickup ? "Collect from the counter" : "No pickup"}
                </li>
              </ul>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          {store.products.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<Package size={22} />}
                title="Nothing on the shelf yet"
                description="This shop hasn't listed products. Try another on your lane."
                action={{ label: "Back to discovery", href: "/" }}
              />
            </div>
          ) : (
            shown.map(([name, items], groupIndex) => (
              <section key={name} className={groupIndex > 0 ? "mt-10" : ""}>
                <div className="flex items-end justify-between gap-3">
                  <h2 className="text-[1.25rem]">{name}</h2>
                  <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                    {items.length} {items.length === 1 ? "item" : "items"}
                  </span>
                </div>
                <div className="rule-fade mt-3" />

                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {items.map((product, index) => (
                    <Reveal key={product.id} delay={Math.min(index, 6) * 40}>
                      <ProductCard product={product} storeSlug={store.slug} highlighted={product.id === highlight} />
                    </Reveal>
                  ))}
                </div>
              </section>
            ))
          )}

          {/* ==================================================== reviews */}
          {store.reviews.length > 0 && (
            <Reveal as="section" className="mt-14">
              <div className="flex items-end justify-between gap-3">
                <h2 className="text-[1.25rem]">What the lane says</h2>
                <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                  {store.ratingAvg.toFixed(1)} average · {store.ratingCount} reviews
                </span>
              </div>
              <div className="rule-fade mt-3" />

              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {store.reviews.map((review) => (
                  <figure key={review.id} className="card p-4">
                    <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5`}>
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          size={13}
                          fill={i < review.rating ? "currentColor" : "none"}
                          style={{ color: i < review.rating ? "var(--fresh)" : "var(--line-strong)" }}
                        />
                      ))}
                    </div>
                    {review.title && <figcaption className="mt-2.5 text-sm font-semibold">{review.title}</figcaption>}
                    {review.body && (
                      <blockquote className="mt-1.5 text-[0.8125rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                        {review.body}
                      </blockquote>
                    )}
                    <p className="num mt-3 text-xs" style={{ color: "var(--ink-faint)" }}>
                      {review.user.name} ·{" "}
                      {new Date(review.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric", month: "short", year: "numeric",
                      })}
                    </p>
                  </figure>
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </>
  );
}

function Figure({
  icon, label, value, sub,
}: {
  icon: React.ReactNode; label: string; value: string; sub: string;
}) {
  return (
    <div className="px-3.5 py-3" style={{ background: "var(--paper-raised)" }}>
      <div className="flex items-center gap-1.5" style={{ color: "var(--ink-faint)" }}>
        <span aria-hidden>{icon}</span>
        <dt className="stat-label">{label}</dt>
      </div>
      <dd className="num mt-1 text-[1.0625rem] font-semibold leading-none">{value}</dd>
      <p className="mt-1 truncate text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>{sub}</p>
    </div>
  );
}

/** Minutes from midnight to a readable clock time. */
function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12}${suffix}` : `${hour12}:${String(m).padStart(2, "0")}${suffix}`;
}
