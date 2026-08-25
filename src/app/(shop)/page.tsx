import Link from "next/link";
import {
  ArrowRight, Bike, Clock, PackageCheck, Receipt, ShieldCheck, Sparkles, Store as StoreIcon, Tag,
} from "lucide-react";
import { findNearbyStores, searchProducts } from "@/server/services/discovery";
import { listCategories, liveOffers, platformPulse } from "@/server/services/storefront";
import { getActor } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { currentLocation } from "@/lib/location/current";
import {
  isTerminal, label as statusLabel, timelineFor, type Fulfilment, type OrderStatus,
} from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { StoreCard } from "@/components/commerce/StoreCard";
import { ProductCard } from "@/components/commerce/ProductCard";
import { FilterBar } from "@/components/commerce/FilterBar";
import { SearchBar } from "@/components/chrome/SearchBar";
import { CountUp, Reveal, Spotlight } from "@/components/ui/Motion";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

const SORTS = [
  { label: "Nearest first", value: "distance" },
  { label: "Best rated", value: "rating" },
  { label: "Fastest", value: "delivery_time" },
  { label: "Lowest minimum", value: "min_order" },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const centre = await currentLocation();
  const actor = await getActor();

  // The hero panels show a real order when the visitor has one. They are
  // labelled as a sample when they don't, because a made-up order number
  // under the words "your last basket" is a lie, not a placeholder.
  const lastOrder = actor
    ? await db.order.findFirst({
        where: { userId: actor.id },
        orderBy: { placedAt: "desc" },
        select: {
          orderNumber: true, status: true, fulfilment: true, totalPaise: true,
          subtotalPaise: true, deliveryFeePaise: true, taxPaise: true,
          platformFeePaise: true, discountPaise: true,
          store: { select: { name: true, prepTimeMins: true } },
        },
      })
    : null;

  const [nearby, categories, offers, pulse, popular] = await Promise.all([
    findNearbyStores(centre, {
      categorySlug: params.category,
      openNow: params.open === "1",
      hasOffers: params.offers === "1",
      sort: (params.sort as "distance" | undefined) ?? "distance",
      radiusKm: 10,
      perPage: 12,
    }),
    listCategories(),
    liveOffers(4),
    platformPulse(),
    searchProducts({ term: "", centre, radiusKm: 10, perPage: 10, sort: "rating" }),
  ]);

  const openCount = nearby.stores.filter((s) => s.isOpen).length;
  const fastest = nearby.stores.reduce(
    (best, s) => (best === null || s.etaMins < best ? s.etaMins : best),
    null as number | null,
  );

  return (
    <>
      {/* ============================================================ hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-shell gap-10 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-16 lg:pt-20">
          <div className="flex flex-col justify-center">
            <span className="badge badge-offer w-fit gap-1.5 rise">
              <Sparkles size={12} />
              <span className="num">{pulse.stores}</span> shops live in{" "}
              <span className="num">{pulse.neighbourhoods}</span>{" "}
              {pulse.neighbourhoods === 1 ? "neighbourhood" : "neighbourhoods"}
            </span>

            <h1 className="rise rise-delay-1 mt-5 text-[2.5rem] leading-[1.05] sm:text-[3.25rem] lg:text-[3.75rem]">
              The shops on your street,{" "}
              <span className="text-gradient">open on your screen</span>.
            </h1>

            <p
              className="rise rise-delay-2 mt-5 max-w-lg text-[1.0625rem] leading-relaxed"
              style={{ color: "var(--ink-muted)" }}
            >
              Real kirana, bakery and chemist counters within walking distance of{" "}
              <span className="font-medium" style={{ color: "var(--ink)" }}>{centre.label}</span>.
              Delivered in minutes, or kept aside for you to collect on the way home.
            </p>

            <div className="rise rise-delay-3 mt-7 max-w-lg">
              <SearchBar />
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link href="#nearby" className="btn btn-primary btn-lg press sheen">
                Browse {nearby.total} shops nearby <ArrowRight size={16} />
              </Link>
              <Link href="/sign-up?role=RETAILER" className="btn btn-glass btn-lg press">
                <StoreIcon size={16} /> List your shop
              </Link>
            </div>

            {/* Pulse strip — real counts, so the page never opens on a void. */}
            <dl className="mt-9 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border sm:grid-cols-4"
                style={{ background: "var(--line)", borderColor: "var(--line)" }}>
              {[
                { label: "Shops", value: pulse.stores, suffix: "" },
                { label: "Products", value: pulse.products, suffix: "" },
                { label: "Orders placed", value: pulse.orders, suffix: "" },
                { label: "Open right now", value: openCount, suffix: "" },
              ].map((stat) => (
                <div key={stat.label} className="stat" style={{ background: "var(--paper-raised)" }}>
                  <dd className="stat-value">
                    <CountUp value={stat.value} />{stat.suffix}
                  </dd>
                  <dt className="stat-label">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          {/* Floating glass stack. Three panes at different depths, which is
              what makes the hero read as space rather than as a picture. */}
          <div className="relative hidden min-h-[30rem] lg:block">
            <Spotlight className="glass absolute inset-x-6 top-2 rounded-[var(--radius-xl)] p-5">
              <div className="flex items-center justify-between">
                <span className="eyebrow">Nearest to you</span>
                <span className="badge badge-open">Live</span>
              </div>

              <div className="mt-4 space-y-3">
                {nearby.stores.slice(0, 3).map((store) => (
                  <Link
                    key={store.id}
                    href={`/store/${store.slug}`}
                    className="flex items-center gap-3 rounded-[var(--radius)] p-2 transition-colors"
                    style={{ background: "var(--paper-raised)" }}
                  >
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-xl"
                      style={{ background: "var(--paper-sunken)" }}
                      aria-hidden
                    >
                      {store.category.icon ?? "🏪"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{store.name}</span>
                      <span className="block truncate text-xs" style={{ color: "var(--ink-muted)" }}>
                        {store.category.name}
                      </span>
                    </span>
                    <span className="num shrink-0 text-right text-xs" style={{ color: "var(--ink-muted)" }}>
                      <span className="block font-semibold" style={{ color: "var(--ink)" }}>
                        {store.etaMins} min
                      </span>
                      {store.distanceKm < 1
                        ? `${Math.round(store.distanceKm * 1000)} m`
                        : `${store.distanceKm.toFixed(1)} km`}
                    </span>
                  </Link>
                ))}
              </div>
            </Spotlight>

            {/* A docket at a lower depth, rotated. Real figures when we have
                them; otherwise honestly framed as what one looks like. */}
            <div
              className="glass absolute bottom-8 left-0 w-64 rounded-[var(--radius-xl)] p-4"
              style={{ transform: "rotate(-3.5deg)", boxShadow: "var(--elev-4)" }}
            >
              <span className="eyebrow">
                {lastOrder ? "Your last basket" : "What a docket looks like"}
              </span>
              <div className="mt-3 space-y-1.5 text-[0.8125rem]">
                <Row label="Items" value={formatPaise(lastOrder?.subtotalPaise ?? 18600)} />
                <Row label="Delivery" value={formatPaise(lastOrder?.deliveryFeePaise ?? 2500)} />
                <Row label="GST" value={formatPaise(lastOrder?.taxPaise ?? 2232)} />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between border-t pt-2.5"
                   style={{ borderColor: "var(--ink)" }}>
                <span className="font-display text-sm font-semibold">Total</span>
                <span className="num text-base font-semibold">
                  {formatPaise(lastOrder?.totalPaise ?? 23704)}
                </span>
              </div>
            </div>

            {lastOrder ? (
              <Link
                href="/orders"
                className="glass absolute bottom-24 right-0 w-52 rounded-[var(--radius-xl)] p-4"
                style={{ transform: "rotate(2.5deg)", boxShadow: "var(--elev-3)" }}
              >
                <span className={`badge ${isTerminal(lastOrder.status as OrderStatus) ? "badge-neutral" : "badge-open"}`}>
                  {statusLabel(lastOrder.status as OrderStatus)}
                </span>
                <p className="mt-2.5 text-sm font-semibold">
                  {isTerminal(lastOrder.status as OrderStatus)
                    ? `${lastOrder.store.name}`
                    : `Ready in about ${lastOrder.store.prepTimeMins} minutes`}
                </p>
                <p className="mt-1 truncate text-xs" style={{ color: "var(--ink-muted)" }}>
                  {lastOrder.store.name} · <span className="num">{lastOrder.orderNumber}</span>
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--paper-sunken)" }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${progressFor(lastOrder.status as OrderStatus)}%`,
                      background: "var(--fresh)",
                    }}
                  />
                </div>
              </Link>
            ) : (
              <div
                className="glass absolute bottom-24 right-0 w-52 rounded-[var(--radius-xl)] p-4"
                style={{ transform: "rotate(2.5deg)", boxShadow: "var(--elev-3)" }}
              >
                <span className="badge badge-open">Live tracking</span>
                <p className="mt-2.5 text-sm font-semibold">
                  Fastest nearby: {fastest ?? 18} minutes
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                  Every order shows its stage as the shop moves it.
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--paper-sunken)" }}>
                  <div className="h-full rounded-full" style={{ width: "68%", background: "var(--fresh)" }} />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ====================================================== categories */}
      <Reveal as="section" className="mx-auto max-w-shell px-4 sm:px-6">
        <SectionHead
          eyebrow="Browse by counter"
          title="What are you after?"
          hint={`${categories.length} categories`}
        />

        <div className="scroll-x mt-5 pb-1">
          {categories.map((category) => (
            <Link
              key={category.id}
              href={`/?category=${category.slug}#nearby`}
              className="card spatial flex w-40 flex-col gap-2 p-4"
            >
              <span
                className="grid h-12 w-12 place-items-center rounded-[var(--radius)] text-2xl"
                style={{ background: "var(--paper-sunken)" }}
                aria-hidden
              >
                {category.icon ?? "🏪"}
              </span>
              <span className="text-sm font-semibold leading-tight">{category.name}</span>
              <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                {category._count.stores} {category._count.stores === 1 ? "shop" : "shops"}
                {" · "}
                {category._count.products} {category._count.products === 1 ? "item" : "items"}
              </span>
            </Link>
          ))}
        </div>
      </Reveal>

      {/* ========================================================== offers */}
      {offers.length > 0 && (
        <Reveal as="section" className="mx-auto mt-14 max-w-shell px-4 sm:px-6">
          <SectionHead
            eyebrow="Running now"
            title="Offers on your lane"
            hint="Applied at checkout"
          />

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {offers.map((offer) => (
              <Link
                key={offer.id}
                href={`/store/${offer.store?.slug ?? ""}`}
                className="card spatial relative overflow-hidden p-4"
              >
                <span
                  className="absolute -right-6 -top-6 h-20 w-20 rounded-full"
                  style={{ background: "var(--signal-wash)" }}
                  aria-hidden
                />
                <Tag size={16} style={{ color: "var(--signal)" }} />
                <p className="num mt-3 text-2xl font-semibold" style={{ letterSpacing: "-0.03em" }}>
                  {offer.discountType === "PERCENTAGE"
                    ? `${offer.discountValue}%`
                    : formatPaise(offer.discountValue)}
                  <span className="ml-1 text-sm font-medium" style={{ color: "var(--ink-muted)" }}>off</span>
                </p>
                <p className="mt-1 truncate text-sm font-medium">{offer.store?.name ?? "Platform-wide"}</p>
                <p className="mt-2 line-clamp-2 text-xs" style={{ color: "var(--ink-muted)" }}>
                  {offer.description ?? "No minimum on this one."}
                </p>
                <span className="badge badge-offer mt-3 num">{offer.code}</span>
              </Link>
            ))}
          </div>
        </Reveal>
      )}

      {/* ========================================================== nearby */}
      <section id="nearby" className="mx-auto mt-14 max-w-shell px-4 sm:px-6">
        <SectionHead
          eyebrow={`Within 10 km of ${centre.label}`}
          title="Shops near you"
          hint={`${nearby.total} found · ${openCount} open`}
        />

        <div className="mt-5">
          <FilterBar
            categories={categories.map((c) => ({ label: c.name, value: c.slug }))}
            sorts={SORTS}
          />
        </div>

        {nearby.stores.length === 0 ? (
          <div className="card mt-6">
            <EmptyState
              icon={<StoreIcon size={22} />}
              title="No shops match that"
              description="Try clearing a filter, or move your pin to a nearby neighbourhood."
              action={{ label: "Clear filters", href: "/#nearby" }}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {nearby.stores.map((store, index) => (
              <Reveal key={store.id} delay={Math.min(index, 7) * 45}>
                <StoreCard store={store} />
              </Reveal>
            ))}
          </div>
        )}
      </section>

      {/* ======================================================= products */}
      {popular.products.length > 0 && (
        <Reveal as="section" className="mx-auto mt-16 max-w-shell px-4 sm:px-6">
          <SectionHead
            eyebrow="Moving fast"
            title="Popular on the lane"
            hint="Priced by the shop, not by us"
            action={{ label: "See everything", href: "/search" }}
          />

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {popular.products.slice(0, 10).map((product, index) => (
              <Reveal key={product.id} delay={Math.min(index, 5) * 40}>
                <ProductCard product={product} showStore />
              </Reveal>
            ))}
          </div>
        </Reveal>
      )}

      {/* ========================================================== trust */}
      <Reveal as="section" className="mx-auto mt-16 max-w-shell px-4 sm:px-6">
        <div className="grid-hairline sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: <Clock size={18} />,
              title: "Minutes, not days",
              body: "Your order travels a lane, not a logistics network. Most baskets land inside half an hour.",
            },
            {
              icon: <Receipt size={18} />,
              title: "The price you were shown",
              body: "Totals are recomputed on our side at checkout. If a shelf price moved, you see the new number before you pay — never after.",
            },
            {
              icon: <PackageCheck size={18} />,
              title: "Stock that is really there",
              body: "Shops reserve your items the moment you order, so nothing is sold twice while your basket is open.",
            },
            {
              icon: <ShieldCheck size={18} />,
              title: "Money handled properly",
              body: "Payments confirm through signed webhooks from the provider. The browser never gets to declare an order paid.",
            },
          ].map((item) => (
            <div key={item.title} className="p-5">
              <span
                className="grid h-10 w-10 place-items-center rounded-[var(--radius)]"
                style={{ background: "var(--signal-wash)", color: "var(--signal)" }}
                aria-hidden
              >
                {item.icon}
              </span>
              <h3 className="mt-3.5 text-[0.9375rem] font-semibold">{item.title}</h3>
              <p className="mt-1.5 text-[0.8125rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* ===================================================== retailer CTA */}
      <Reveal as="section" className="mx-auto mt-16 max-w-shell px-4 sm:px-6">
        <Spotlight className="card relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(80% 120% at 85% 0%, var(--signal-wash), transparent 60%)",
            }}
            aria-hidden
          />
          <div className="relative grid gap-8 p-7 sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:items-center">
            <div>
              <span className="eyebrow">For retailers</span>
              <h2 className="mt-2 text-[1.75rem] leading-tight sm:text-[2rem]">
                Your counter, with a queue that manages itself.
              </h2>
              <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Take orders, watch stock reserve itself, move a docket through its stages,
                and see what the day actually earned. No commission on pickup.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link href="/sign-up?role=RETAILER" className="btn btn-primary btn-lg press sheen">
                  Register your shop <ArrowRight size={16} />
                </Link>
                <Link href="/dashboard" className="btn btn-secondary btn-lg press">
                  Open the dashboard
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {[
                { icon: <Bike size={15} />, label: "Delivery and pickup, per order" },
                { icon: <PackageCheck size={15} />, label: "Reserved stock, never oversold" },
                { icon: <Receipt size={15} />, label: "Payout figures on every docket" },
              ].map((row) => (
                <div
                  key={row.label}
                  className="glass flex items-center gap-3 rounded-[var(--radius)] p-3.5"
                >
                  <span style={{ color: "var(--signal)" }} aria-hidden>{row.icon}</span>
                  <span className="text-[0.8125rem] font-medium">{row.label}</span>
                </div>
              ))}
            </div>
          </div>
        </Spotlight>
      </Reveal>
    </>
  );
}

function SectionHead({
  eyebrow, title, hint, action,
}: {
  eyebrow: string; title: string; hint?: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2 className="mt-1.5 text-[1.5rem] sm:text-[1.75rem]">{title}</h2>
      </div>
      <div className="flex items-center gap-4">
        {hint && <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>{hint}</span>}
        {action && (
          <Link href={action.href} className="btn btn-secondary btn-sm">
            {action.label} <ArrowRight size={14} />
          </Link>
        )}
      </div>
    </div>
  );
}

/** How far along the rail an order is, as a percentage of its own timeline. */
function progressFor(status: OrderStatus, fulfilment: Fulfilment = "DELIVERY"): number {
  if (isTerminal(status)) return 100;
  const steps = timelineFor(fulfilment);
  const index = steps.indexOf(status);
  if (index < 0) return 8;
  return Math.round(((index + 1) / steps.length) * 100);
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <span style={{ color: "var(--ink-muted)" }}>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}
