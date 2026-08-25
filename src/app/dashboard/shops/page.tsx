import Link from "next/link";
import type { Metadata } from "next";
import { ExternalLink, MapPin, Package, Plus, Star, Store as StoreIcon } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { storesForRetailer } from "@/server/services/dashboard";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your shops" };

export default async function DashboardShopsPage() {
  const actor = await requireRetailerConsole();

  const stores = actor.retailerProfileId
    ? await storesForRetailer(actor.retailerProfileId)
    : await db.store.findMany({
        where: { deletedAt: null },
        select: {
          id: true, name: true, slug: true, status: true, logoKey: true,
          ratingAvg: true, ratingCount: true, city: true,
          minOrderPaise: true, deliveryFeePaise: true, prepTimeMins: true,
          _count: { select: { products: { where: { isActive: true, deletedAt: null } } } },
        },
      });

  // Open order counts per shop, so the list says where the work is.
  const openCounts = stores.length
    ? await db.order.groupBy({
        by: ["storeId"],
        where: {
          storeId: { in: stores.map((s) => s.id) },
          status: { in: ["PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"] },
        },
        _count: true,
      })
    : [];
  const openByStore = new Map(openCounts.map((row) => [row.storeId, row._count]));

  if (stores.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<StoreIcon size={22} />}
          title="No shops yet"
          description="Your retailer registration is approved. Open a counter and it goes live on the storefront immediately."
          action={{ label: "Open a shop", href: "/dashboard/shops/new" }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          <span className="num">{stores.length}</span>{" "}
          {stores.length === 1 ? "counter" : "counters"} under your registration. Each has its
          own shelf, its own queue and its own address.
        </p>
        <Link href="/dashboard/shops/new" className="btn btn-primary btn-sm">
          <Plus size={14} /> Open another shop
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stores.map((store, index) => {
          const open = openByStore.get(store.id) ?? 0;
          return (
            <Reveal key={store.id} delay={index * 50}>
              <article className="card spatial flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-[0.9375rem] font-semibold">{store.name}</h2>
                    <p className="flex items-center gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                      <MapPin size={11} /> {store.city}
                    </p>
                  </div>
                  <span className={`badge ${store.status === "ACTIVE" ? "badge-open" : "badge-neutral"}`}>
                    {store.status.toLowerCase()}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <MiniStat label="Products" value={String(store._count.products)} />
                  <MiniStat
                    label="Rating"
                    value={store.ratingCount ? store.ratingAvg.toFixed(1) : "—"}
                    icon={store.ratingCount ? <Star size={10} fill="currentColor" /> : undefined}
                  />
                  <MiniStat label="In queue" value={String(open)} tone={open > 0 ? "signal" : undefined} />
                </dl>

                <dl className="mt-3 space-y-1 text-[0.75rem]" style={{ color: "var(--ink-muted)" }}>
                  <div className="flex justify-between">
                    <dt>Minimum order</dt>
                    <dd className="num">{store.minOrderPaise === 0 ? "None" : formatPaise(store.minOrderPaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Delivery fee</dt>
                    <dd className="num">{store.deliveryFeePaise === 0 ? "Free" : formatPaise(store.deliveryFeePaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Packs in</dt>
                    <dd className="num">{store.prepTimeMins} min</dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap gap-2 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                  <Link href={`/dashboard/orders?store=${store.id}`} className="btn btn-secondary btn-sm">
                    Queue{open > 0 ? ` (${open})` : ""}
                  </Link>
                  <Link href={`/dashboard/products?store=${store.id}`} className="btn btn-secondary btn-sm">
                    <Package size={13} /> Shelf
                  </Link>
                  <Link href={`/store/${store.slug}`} className="btn btn-ghost btn-sm">
                    <ExternalLink size={13} /> View
                  </Link>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}

function MiniStat({
  label, value, icon, tone,
}: {
  label: string; value: string; icon?: React.ReactNode; tone?: "signal";
}) {
  return (
    <div className="rounded-[var(--radius-sm)] py-2" style={{ background: "var(--paper-sunken)" }}>
      <dd
        className="num flex items-center justify-center gap-1 text-sm font-semibold"
        style={{ color: tone === "signal" ? "var(--signal)" : undefined }}
      >
        {icon}{value}
      </dd>
      <dt className="text-[0.625rem]" style={{ color: "var(--ink-faint)" }}>{label}</dt>
    </div>
  );
}
