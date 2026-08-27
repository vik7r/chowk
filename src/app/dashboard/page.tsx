import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Bike, PackageX, ShoppingBag, Star, TrendingUp } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { dailyRevenue, retailerOverview, storesForRetailer } from "@/server/services/dashboard";
import { db } from "@/lib/db";
import { nextStatuses, label as statusLabel, type Fulfilment, type OrderStatus } from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { OrderActions } from "@/components/commerce/OrderActions";
import { RevenueChart } from "@/components/console/RevenueChart";
import { Reveal } from "@/components/ui/Motion";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const actor = await requireRetailerConsole();

  // Admins looking at this page see every shop; a retailer sees only theirs.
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

  const storeIds = stores.map((s) => s.id);
  const [overview, revenue] = await Promise.all([
    retailerOverview(storeIds),
    dailyRevenue(storeIds, 14),
  ]);

  if (stores.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<ShoppingBag size={22} />}
          title="No shop registered yet"
          description="Once an admin approves your registration and a shop is created, your queue appears here."
          action={{ label: "Back to the shop", href: "/" }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* --------------------------------------------------------- figures */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border lg:grid-cols-4"
          style={{ background: "var(--line)", borderColor: "var(--line)" }}>
        <Stat
          label="In the queue"
          value={String(overview.openCount)}
          note={overview.openCount === 0 ? "All clear" : "Needs your attention"}
          tone={overview.openCount > 0 ? "signal" : undefined}
        />
        <Stat label="Orders today" value={String(overview.today.orders)}
              note={formatPaise(overview.today.revenuePaise) + " taken"} />
        <Stat label="Your payout today" value={formatPaise(overview.today.payoutPaise)}
              note="After platform commission" tone="fresh" />
        <Stat label="Delivered all time" value={String(overview.allTime.orders)}
              note={formatPaise(overview.allTime.payoutPaise) + " earned"} />
      </dl>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* ----------------------------------------------------- the queue */}
        <Reveal className="min-w-0">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b p-4"
                 style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
              <h2 className="text-[0.9375rem] font-semibold">Order queue</h2>
              <span className="num ml-auto text-xs" style={{ color: "var(--ink-faint)" }}>
                oldest first
              </span>
              <Link href="/dashboard/orders" className="btn btn-secondary btn-sm">
                See all <ArrowRight size={13} />
              </Link>
            </div>

            {overview.queue.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag size={20} />}
                title="Nothing waiting"
                description="Every order that came in has been dealt with. New ones land here."
              />
            ) : (
              <ul>
                {overview.queue.slice(0, 6).map((order) => (
                  <li key={order.id} className="border-b p-4 last:border-b-0" style={{ borderColor: "var(--line)" }}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/orders/${order.id}`} className="num text-sm font-semibold hover:underline">
                            {order.orderNumber}
                          </Link>
                          <span className="badge badge-low">{statusLabel(order.status as OrderStatus)}</span>
                          <span className="badge badge-neutral">
                            {order.fulfilment === "PICKUP" ? "Pickup" : <><Bike size={11} /> Delivery</>}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                          {order.user.name} ·{" "}
                          {order.items.map((i) => `${i.nameSnapshot} ×${i.quantity}`).join(", ")}
                        </p>
                        <p className="num mt-0.5 text-xs" style={{ color: "var(--ink-faint)" }}>
                          {waitedFor(order.placedAt)} ago
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="num text-sm font-semibold">{formatPaise(order.totalPaise)}</p>
                        <p className="num text-xs" style={{ color: "var(--fresh)" }}>
                          +{formatPaise(order.payoutPaise)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <OrderActions
                        orderId={order.id}
                        moves={nextStatuses(
                          order.status as OrderStatus,
                          actor.role,
                          order.fulfilment as Fulfilment,
                        )}
                        compact
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Reveal>

        <div className="min-w-0 space-y-6">
          <Reveal delay={80}>
            <RevenueChart days={revenue} />
          </Reveal>

          {/* --------------------------------------------------- low stock */}
          <Reveal delay={140}>
            <section className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b p-4"
                   style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
                <PackageX size={16} style={{ color: "var(--amber)" }} />
                <h2 className="text-[0.9375rem] font-semibold">Running low</h2>
                <span className="num ml-auto text-xs" style={{ color: "var(--ink-faint)" }}>
                  {overview.lowStock.length}
                </span>
              </div>

              {overview.lowStock.length === 0 ? (
                <p className="p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
                  Every shelf is above its reorder mark.
                </p>
              ) : (
                <ul>
                  {overview.lowStock.map((row) => (
                    <li key={row.product.id}
                        className="flex items-center justify-between gap-3 border-b p-3.5 last:border-b-0"
                        style={{ borderColor: "var(--line)" }}>
                      <div className="min-w-0">
                        <p className="truncate text-[0.8125rem] font-medium">{row.product.name}</p>
                        <p className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                          {row.product.unitLabel} · {formatPaise(row.product.pricePaise)}
                        </p>
                      </div>
                      <span className={`badge ${row.available === 0 ? "badge-out" : "badge-low"}`}>
                        <span className="num">{row.available}</span> left
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </Reveal>
        </div>
      </div>

      {/* ---------------------------------------------------------- shops */}
      <Reveal>
        <section>
          <h2 className="text-[1.125rem]">Your shops</h2>
          <div className="rule-fade mt-3" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <div key={store.id} className="card spatial p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/store/${store.slug}`} className="truncate font-semibold hover:underline">
                      {store.name}
                    </Link>
                    <p className="text-xs" style={{ color: "var(--ink-muted)" }}>{store.city}</p>
                  </div>
                  <span className={`badge ${store.status === "ACTIVE" ? "badge-open" : "badge-neutral"}`}>
                    {store.status.toLowerCase()}
                  </span>
                </div>

                <dl className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                  <MiniStat label="Products" value={String(store._count.products)} />
                  <MiniStat
                    label="Rating"
                    value={store.ratingCount ? store.ratingAvg.toFixed(1) : "—"}
                    icon={store.ratingCount ? <Star size={10} fill="currentColor" /> : undefined}
                  />
                  <MiniStat label="Packs in" value={`${store.prepTimeMins}m`} />
                </dl>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------------- recent */}
      {overview.recent.length > 0 && (
        <Reveal>
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b p-4"
                 style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
              <TrendingUp size={16} style={{ color: "var(--ink-faint)" }} />
              <h2 className="text-[0.9375rem] font-semibold">Recently closed</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th><th>Customer</th><th>Status</th><th>Placed</th>
                    <th>Total</th><th>Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recent.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link href={`/orders/${order.id}`} className="num font-medium hover:underline">
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td>{order.user.name}</td>
                      <td>
                        <span className={`badge ${order.status === "DELIVERED" ? "badge-open" : "badge-out"}`}>
                          {statusLabel(order.status as OrderStatus)}
                        </span>
                      </td>
                      <td className="num" style={{ color: "var(--ink-muted)" }}>
                        {new Date(order.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      </td>
                      <td className="num">{formatPaise(order.totalPaise)}</td>
                      <td className="num" style={{ color: "var(--fresh)" }}>
                        {formatPaise(order.payoutPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </Reveal>
      )}
    </div>
  );
}

function Stat({
  label, value, note, tone,
}: {
  label: string; value: string; note: string; tone?: "signal" | "fresh";
}) {
  return (
    <div className="stat" style={{ background: "var(--paper-raised)" }}>
      <dd
        className="stat-value"
        style={{ color: tone === "signal" ? "var(--signal)" : tone === "fresh" ? "var(--fresh)" : undefined }}
      >
        {value}
      </dd>
      <dt className="stat-label">{label}</dt>
      <p className="num text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>{note}</p>
    </div>
  );
}

function MiniStat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-sm)] py-2" style={{ background: "var(--paper-sunken)" }}>
      <dd className="num flex items-center justify-center gap-1 text-sm font-semibold">
        {icon}{value}
      </dd>
      <dt className="text-[0.625rem]" style={{ color: "var(--ink-faint)" }}>{label}</dt>
    </div>
  );
}

/** How long a docket has been sitting on the spike. */
function waitedFor(placedAt: Date): string {
  const minutes = Math.max(Math.round((Date.now() - new Date(placedAt).getTime()) / 60000), 0);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr`;
  return `${Math.floor(hours / 24)} d`;
}
