import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, Clock, Store as StoreIcon, Users } from "lucide-react";
import { requireAdminConsole } from "@/lib/auth/console";
import { adminOverview } from "@/server/services/dashboard";
import { label as statusLabel, type OrderStatus } from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { ApprovalActions } from "@/components/console/ApprovalActions";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  await requireAdminConsole();
  const overview = await adminOverview();

  const statusTotal = overview.byStatus.reduce((sum, row) => sum + row.count, 0) || 1;

  return (
    <div className="space-y-7">
      {/* --------------------------------------------------------- figures */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border lg:grid-cols-4"
          style={{ background: "var(--line)", borderColor: "var(--line)" }}>
        <Stat
          label="Awaiting approval"
          value={String(overview.pending.length)}
          note={overview.pending.length ? "Retailers blocked on you" : "Queue is clear"}
          tone={overview.pending.length > 0 ? "amber" : undefined}
        />
        <Stat label="GMV delivered" value={formatPaise(overview.gmv.totalPaise)}
              note={`${overview.gmv.orders} orders`} />
        <Stat label="Platform commission" value={formatPaise(overview.gmv.commissionPaise)}
              note="Our cut of delivered orders" tone="fresh" />
        <Stat label="Accounts" value={String(overview.users)}
              note={`${overview.stores} shops registered`} />
      </dl>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.35fr_1fr]">
        {/* ------------------------------------------------ approval queue */}
        <Reveal>
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b p-4"
                 style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
              <Clock size={16} style={{ color: "var(--amber)" }} />
              <h2 className="text-[0.9375rem] font-semibold">Approval queue</h2>
              <span className="num ml-auto text-xs" style={{ color: "var(--ink-faint)" }}>
                oldest first
              </span>
            </div>

            {overview.pending.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center">
                <CheckCircle2 size={26} style={{ color: "var(--fresh)" }} />
                <p className="text-sm font-medium">Nothing waiting</p>
                <p className="text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                  Every retailer registration has been decided.
                </p>
              </div>
            ) : (
              <ul>
                {overview.pending.map((retailer) => (
                  <li key={retailer.id} className="border-b p-4 last:border-b-0" style={{ borderColor: "var(--line)" }}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{retailer.legalName}</p>
                        <p className="mt-0.5 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                          {retailer.ownerName} · {retailer.user.email}
                        </p>
                        <p className="num mt-1 text-xs" style={{ color: "var(--ink-faint)" }}>
                          {retailer.contactPhone}
                          {retailer.gstin ? ` · GSTIN ${retailer.gstin}` : " · no GSTIN"}
                          {" · "}
                          registered{" "}
                          {new Date(retailer.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric", month: "short", year: "numeric",
                          })}
                        </p>
                      </div>

                      <ApprovalActions retailerId={retailer.id} name={retailer.legalName} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Reveal>

        <div className="min-w-0 space-y-6">
          {/* ----------------------------------------------- retailer mix */}
          <Reveal delay={80}>
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <Users size={16} style={{ color: "var(--ink-faint)" }} />
                <h2 className="text-[0.9375rem] font-semibold">Retailers by state</h2>
              </div>
              <dl className="mt-4 space-y-2.5">
                {["APPROVED", "PENDING", "REJECTED", "SUSPENDED"].map((state) => {
                  const count = overview.retailers[state] ?? 0;
                  return (
                    <div key={state} className="flex items-center gap-3">
                      <dt className="w-24 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                        {state.toLowerCase()}
                      </dt>
                      <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "var(--paper-sunken)" }}>
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${Math.min((count / Math.max(overview.stores, 1)) * 100, 100)}%`,
                            background: STATE_TONE[state] ?? "var(--signal)",
                          }}
                        />
                      </div>
                      <dd className="num w-6 text-right text-[0.8125rem] font-semibold">{count}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          </Reveal>

          {/* ------------------------------------------------- order mix */}
          <Reveal delay={140}>
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <StoreIcon size={16} style={{ color: "var(--ink-faint)" }} />
                <h2 className="text-[0.9375rem] font-semibold">Orders by state</h2>
              </div>

              {/* One stacked bar: the platform's whole order book at a glance. */}
              <div className="mt-4 flex h-3 overflow-hidden rounded-full" style={{ background: "var(--paper-sunken)" }}>
                {overview.byStatus.map((row) => (
                  <div
                    key={row.status}
                    style={{
                      width: `${(row.count / statusTotal) * 100}%`,
                      background: ORDER_TONE[row.status as OrderStatus] ?? "var(--line-strong)",
                    }}
                    title={`${statusLabel(row.status as OrderStatus)}: ${row.count}`}
                  />
                ))}
              </div>

              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
                {overview.byStatus.map((row) => (
                  <li key={row.status} className="flex items-center gap-2 text-[0.8125rem]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: ORDER_TONE[row.status as OrderStatus] ?? "var(--line-strong)" }}
                      aria-hidden
                    />
                    <span className="truncate" style={{ color: "var(--ink-muted)" }}>
                      {statusLabel(row.status as OrderStatus)}
                    </span>
                    <span className="num ml-auto font-semibold">{row.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          </Reveal>
        </div>
      </div>

      {/* ------------------------------------------------------ order feed */}
      <Reveal>
        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b p-4"
               style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
            <h2 className="text-[0.9375rem] font-semibold">Latest orders across the platform</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Order</th><th>Shop</th><th>Customer</th><th>Status</th><th>Placed</th><th>Total</th></tr>
              </thead>
              <tbody>
                {overview.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link href={`/orders/${order.id}`} className="num font-medium hover:underline">
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td>{order.store.name}</td>
                    <td style={{ color: "var(--ink-muted)" }}>{order.user.name}</td>
                    <td>
                      <span className="badge badge-neutral">{statusLabel(order.status as OrderStatus)}</span>
                    </td>
                    <td className="num" style={{ color: "var(--ink-muted)" }}>
                      {new Date(order.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </td>
                    <td className="num">{formatPaise(order.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </Reveal>
    </div>
  );
}

const STATE_TONE: Record<string, string> = {
  APPROVED: "var(--fresh)",
  PENDING: "var(--amber)",
  REJECTED: "var(--alert)",
  SUSPENDED: "var(--ink-faint)",
};

const ORDER_TONE: Partial<Record<OrderStatus, string>> = {
  PENDING: "var(--amber)",
  CONFIRMED: "var(--signal)",
  PROCESSING: "var(--signal)",
  READY_FOR_PICKUP: "var(--violet)",
  OUT_FOR_DELIVERY: "var(--violet)",
  DELIVERED: "var(--fresh)",
  CANCELLED: "var(--alert)",
  REFUNDED: "var(--alert)",
  FAILED: "var(--alert)",
};

function Stat({
  label, value, note, tone,
}: {
  label: string; value: string; note: string; tone?: "amber" | "fresh";
}) {
  return (
    <div className="stat" style={{ background: "var(--paper-raised)" }}>
      <dd
        className="stat-value"
        style={{ color: tone === "amber" ? "var(--amber)" : tone === "fresh" ? "var(--fresh)" : undefined }}
      >
        {value}
      </dd>
      <dt className="stat-label">{label}</dt>
      <p className="text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>{note}</p>
    </div>
  );
}
