import Link from "next/link";
import type { Metadata } from "next";
import { ShoppingBag } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { db } from "@/lib/db";
import { storeIdsForActor } from "@/server/services/dashboard";
import { nextStatuses, label as statusLabel, type Fulfilment, type OrderStatus } from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { OrderActions } from "@/components/commerce/OrderActions";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Order queue" };

const TABS = [
  { label: "Needs action", value: "open" },
  { label: "Delivered", value: "delivered" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Everything", value: "all" },
];

const FILTERS: Record<string, OrderStatus[] | undefined> = {
  open: ["PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"],
  delivered: ["DELIVERED"],
  cancelled: ["CANCELLED", "REFUNDED", "FAILED"],
  all: undefined,
};

export default async function DashboardOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const tab = params.tab && tab_valid(params.tab) ? params.tab : "open";
  const actor = await requireRetailerConsole();

  const storeIds = await storeIdsForActor(actor, params.store);
  const statuses = FILTERS[tab];

  const orders = storeIds.length
    ? await db.order.findMany({
        where: {
          storeId: { in: storeIds },
          ...(statuses ? { status: { in: statuses } } : {}),
        },
        orderBy: tab === "open" ? { placedAt: "asc" } : { placedAt: "desc" },
        take: 60,
        select: {
          id: true, orderNumber: true, status: true, fulfilment: true,
          totalPaise: true, payoutPaise: true, placedAt: true,
          user: { select: { name: true } },
          store: { select: { name: true } },
          items: { select: { id: true, nameSnapshot: true, quantity: true } },
        },
      })
    : [];

  return (
    <div>
      <div className="scroll-x">
        {TABS.map((option) => (
          <Link
            key={option.value}
            // Carry the shop filter across tabs, or switching to "Delivered"
            // silently widens the view back to every counter.
            href={`/dashboard/orders?tab=${option.value}${params.store ? `&store=${params.store}` : ""}`}
            className="chip"
            data-active={tab === option.value ? "true" : undefined}
          >
            {option.label}
          </Link>
        ))}

        {params.store && (
          <Link href={`/dashboard/orders?tab=${tab}`} className="chip" data-active="true">
            {orders[0]?.store.name ?? "One shop"} — show all
          </Link>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="card mt-6">
          <EmptyState
            icon={<ShoppingBag size={22} />}
            title="Nothing here"
            description={
              tab === "open"
                ? "The queue is clear — every order has been dealt with."
                : "No orders match this filter yet."
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {orders.map((order, index) => {
            const moves = nextStatuses(
              order.status as OrderStatus,
              actor.role,
              order.fulfilment as Fulfilment,
            );
            return (
              <Reveal key={order.id} delay={Math.min(index, 8) * 30}>
                <article className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/orders/${order.id}`} className="num text-sm font-semibold hover:underline">
                          {order.orderNumber}
                        </Link>
                        <span className={`badge ${TONE[order.status as OrderStatus] ?? "badge-neutral"}`}>
                          {statusLabel(order.status as OrderStatus)}
                        </span>
                        <span className="badge badge-neutral">
                          {order.fulfilment === "PICKUP" ? "Pickup" : "Delivery"}
                        </span>
                        <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                          {new Date(order.placedAt).toLocaleString("en-IN", {
                            day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <p className="mt-1.5 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                        <span className="font-medium" style={{ color: "var(--ink)" }}>{order.user.name}</span>
                        {" · "}
                        {order.items.map((i) => `${i.nameSnapshot} ×${i.quantity}`).join(", ")}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="num text-[0.9375rem] font-semibold">{formatPaise(order.totalPaise)}</p>
                      <p className="num text-xs" style={{ color: "var(--fresh)" }}>
                        payout {formatPaise(order.payoutPaise)}
                      </p>
                    </div>
                  </div>

                  {moves.length > 0 && (
                    <div className="mt-3.5 border-t pt-3.5" style={{ borderColor: "var(--line)" }}>
                      <OrderActions orderId={order.id} moves={moves} compact />
                    </div>
                  )}
                </article>
              </Reveal>
            );
          })}
        </div>
      )}
    </div>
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

function tab_valid(value: string): value is keyof typeof FILTERS {
  return value in FILTERS;
}
