import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Package } from "lucide-react";
import { requireActor } from "@/lib/auth/context";
import { listOrdersForUser } from "@/server/services/storefront";
import { label as statusLabel, isTerminal, type OrderStatus } from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your orders" };

export default async function OrdersPage() {
  const actor = await requireActor();
  const orders = await listOrdersForUser(actor.id);

  const live = orders.filter((o) => !isTerminal(o.status as OrderStatus));
  const past = orders.filter((o) => isTerminal(o.status as OrderStatus));
  const spent = past
    .filter((o) => o.status === "DELIVERED")
    .reduce((sum, o) => sum + o.totalPaise, 0);

  if (orders.length === 0) {
    return (
      <div className="mx-auto max-w-shell px-4 py-16 sm:px-6">
        <div className="card mx-auto max-w-lg">
          <EmptyState
            icon={<Package size={22} />}
            title="No orders yet"
            description="Once you order from a shop on your lane, it shows up here with live tracking."
            action={{ label: "Find shops nearby", href: "/" }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">Your history</span>
          <h1 className="mt-1.5 text-[2rem] leading-tight">Orders</h1>
        </div>

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-lg)] border"
            style={{ background: "var(--line)", borderColor: "var(--line)" }}>
          <Stat label="In progress" value={String(live.length)} />
          <Stat label="Completed" value={String(past.length)} />
          <Stat label="Total spent" value={formatPaise(spent)} />
        </dl>
      </div>

      {live.length > 0 && (
        <section className="mt-9">
          <h2 className="text-[1.25rem]">On the way</h2>
          <div className="rule-fade mt-3" />
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {live.map((order, index) => (
              <Reveal key={order.id} delay={index * 50} className="min-w-0">
                <OrderRow order={order} emphasis />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-11">
          <h2 className="text-[1.25rem]">Earlier</h2>
          <div className="rule-fade mt-3" />
          <div className="mt-5 grid gap-3">
            {past.map((order, index) => (
              <Reveal key={order.id} delay={Math.min(index, 8) * 35} className="min-w-0">
                <OrderRow order={order} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

type OrderSummary = Awaited<ReturnType<typeof listOrdersForUser>>[number];

function OrderRow({ order, emphasis = false }: { order: OrderSummary; emphasis?: boolean }) {
  const status = order.status as OrderStatus;
  const tone = TONE[status] ?? "badge-neutral";

  return (
    <Link
      href={`/orders/${order.id}`}
      className="card spatial flex items-center gap-4 p-4"
    >
      <span
        className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius)] font-display text-lg font-semibold"
        style={{
          background: emphasis ? "var(--signal-wash)" : "var(--paper-sunken)",
          color: emphasis ? "var(--signal)" : "var(--ink-faint)",
        }}
        aria-hidden
      >
        {order.store.name.slice(0, 1)}
      </span>

      <div className="min-w-0 flex-1">
        {/* min-w-0 on both the row and the truncating span: a flex item
            defaults to min-width:auto, so "Matunga Fresh Produce" refuses to
            ellipsis and stretches the whole card past the width of a phone. */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 truncate text-[0.9375rem] font-semibold">{order.store.name}</span>
          <span className={`badge ${tone}`}>{statusLabel(status)}</span>
        </div>
        <p className="num mt-0.5 truncate text-xs" style={{ color: "var(--ink-faint)" }}>
          {order.orderNumber} ·{" "}
          {new Date(order.placedAt).toLocaleString("en-IN", {
            day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
          })}
        </p>
        <p className="mt-1 truncate text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
          {order.items.map((i) => `${i.nameSnapshot} ×${i.quantity}`).join(", ")}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p className="num text-[0.9375rem] font-semibold">{formatPaise(order.totalPaise)}</p>
        <p className="text-xs" style={{ color: "var(--ink-faint)" }}>
          {order.fulfilment === "PICKUP" ? "Pickup" : "Delivery"}
        </p>
      </div>

      <ArrowRight size={16} className="shrink-0" style={{ color: "var(--ink-faint)" }} />
    </Link>
  );
}

const TONE: Partial<Record<OrderStatus, string>> = {
  PENDING: "badge-low",
  CONFIRMED: "badge-offer",
  PROCESSING: "badge-offer",
  READY_FOR_PICKUP: "badge-open",
  OUT_FOR_DELIVERY: "badge-open",
  DELIVERED: "badge-open",
  CANCELLED: "badge-out",
  REFUNDED: "badge-out",
  FAILED: "badge-out",
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat" style={{ background: "var(--paper-raised)" }}>
      <dd className="stat-value text-[1.125rem]">{value}</dd>
      <dt className="stat-label">{label}</dt>
    </div>
  );
}
