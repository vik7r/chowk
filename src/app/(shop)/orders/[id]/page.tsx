import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowLeft, CheckCircle2, MapPin, Phone, Receipt, Store as StoreIcon,
} from "lucide-react";
import { requireActor } from "@/lib/auth/context";
import { getOrderForActor } from "@/server/services/orders";
import { nextStatuses, label as statusLabel, type Fulfilment, type OrderStatus } from "@/lib/orders/state-machine";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { ProductThumb } from "@/components/commerce/ProductThumb";
import { OrderTimeline } from "@/components/commerce/OrderTimeline";
import { OrderActions } from "@/components/commerce/OrderActions";
import { Docket } from "@/components/commerce/Docket";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Order" };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const { placed } = await searchParams;
  const actor = await requireActor();

  // A forbidden order and a missing one answer identically, so changing the
  // id in the URL tells a prober nothing.
  const order = await getOrderForActor(id, actor).catch(() => null);
  if (!order) notFound();

  const status = order.status as OrderStatus;
  const fulfilment = order.fulfilment as Fulfilment;
  const moves = nextStatuses(status, actor.role, fulfilment);
  const address = order.addressId
    ? await import("@/lib/db").then(({ db }) =>
        db.address.findUnique({ where: { id: order.addressId! } }))
    : null;

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      <Link href="/orders" className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft size={15} /> All orders
      </Link>

      {placed === "1" && (
        <div
          className="rise mt-4 flex items-center gap-3 rounded-[var(--radius-lg)] p-4"
          style={{ background: "var(--fresh-wash)", color: "var(--fresh)" }}
        >
          <CheckCircle2 size={20} className="shrink-0" />
          <div>
            <p className="text-sm font-semibold">Order placed — the shop has it now.</p>
            <p className="text-[0.8125rem]">
              Your items are reserved. You'll see each stage below as it happens.
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="eyebrow num">{order.orderNumber}</span>
          {/* The state machine's labels are lowercase for use mid-sentence. */}
          <h1 className="mt-1.5 text-[2rem] capitalize leading-tight">
            {statusLabel(status)}
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
            Placed{" "}
            <span className="num">
              {new Date(order.placedAt).toLocaleString("en-IN", {
                day: "numeric", month: "short", year: "numeric",
                hour: "numeric", minute: "2-digit",
              })}
            </span>{" "}
            · {fulfilment === "PICKUP" ? "Collect from the shop" : "Delivery"}
          </p>
        </div>

        {moves.length > 0 && (
          <div className="min-w-[16rem]">
            <p className="eyebrow mb-2">Actions</p>
            <OrderActions orderId={order.id} moves={moves} compact />
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_21rem]">
        <div className="space-y-5">
          {/* ------------------------------------------------------ progress */}
          <section className="card p-5">
            <h2 className="text-[1.0625rem]">Progress</h2>
            <div className="mt-5">
              <OrderTimeline status={status} fulfilment={fulfilment} events={order.events} />
            </div>
          </section>

          {/* --------------------------------------------------------- items */}
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b p-4"
                 style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
              <Receipt size={16} style={{ color: "var(--ink-faint)" }} />
              <h2 className="text-[0.9375rem] font-semibold">
                {order.items.length} {order.items.length === 1 ? "item" : "items"}
              </h2>
            </div>

            <ul>
              {order.items.map((item) => {
                return (
                  <li key={item.id} className="flex items-center gap-4 border-b p-4 last:border-b-0"
                      style={{ borderColor: "var(--line)" }}>
                    <div className="h-14 w-14 shrink-0">
                      <ProductThumb
                        product={{
                          id: item.productId,
                          name: item.nameSnapshot,
                          imageKey: item.imageKeySnapshot,
                        }}
                        size={120}
                        emojiScale={0.45}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-[0.9375rem] font-medium">{item.nameSnapshot}</p>
                      {item.variantSnapshot && (
                        <p className="text-xs" style={{ color: "var(--ink-faint)" }}>{item.variantSnapshot}</p>
                      )}
                      <p className="num mt-0.5 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                        {formatPaise(item.unitPricePaise)} × {item.quantity}
                      </p>
                    </div>

                    <span className="num shrink-0 text-[0.9375rem] font-semibold">
                      {formatPaise(item.lineTotalPaise)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* ------------------------------------------------------ logistics */}
          <div className="grid gap-5 sm:grid-cols-2">
            <section className="card p-5">
              <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">
                <StoreIcon size={15} style={{ color: "var(--ink-faint)" }} /> The shop
              </h2>
              <Link href={`/store/${order.store.slug}`} className="mt-3 block font-semibold hover:underline">
                {order.store.name}
              </Link>
              <p className="mt-1 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                {order.store.line1}, {order.store.city}
              </p>
              <a href={`tel:${order.store.phone}`} className="btn btn-secondary btn-sm mt-3.5">
                <Phone size={14} /> <span className="num">{order.store.phone}</span>
              </a>
            </section>

            <section className="card p-5">
              <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">
                <MapPin size={15} style={{ color: "var(--ink-faint)" }} />
                {fulfilment === "PICKUP" ? "Collection" : "Delivering to"}
              </h2>

              {fulfilment === "PICKUP" ? (
                <p className="mt-3 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                  Collect from the counter once the shop marks it ready. Quote{" "}
                  <span className="num font-medium" style={{ color: "var(--ink)" }}>
                    {order.orderNumber}
                  </span>.
                </p>
              ) : address ? (
                <>
                  <p className="mt-3 font-semibold">{address.recipient}</p>
                  <p className="mt-1 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                    {address.line1}{address.line2 ? `, ${address.line2}` : ""}
                    <br />
                    {address.city}, {address.state} <span className="num">{address.pincode}</span>
                  </p>
                  <p className="num mt-1.5 text-[0.8125rem]" style={{ color: "var(--ink-faint)" }}>
                    {address.phone}
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                  Address no longer on file.
                </p>
              )}

              {order.instructions && (
                <p className="mt-3 rounded-[var(--radius)] p-2.5 text-[0.8125rem]"
                   style={{ background: "var(--paper-sunken)", color: "var(--ink-muted)" }}>
                  “{order.instructions}”
                </p>
              )}
            </section>
          </div>
        </div>

        {/* ---------------------------------------------------------- docket */}
        <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
          <Docket
            pricing={order}
            fulfilment={fulfilment}
            heading="What you paid"
          />

          <div className="card mt-8 p-4">
            <p className="eyebrow">Payment</p>
            {order.payments.length === 0 ? (
              <p className="mt-2 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                No payment record.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.8125rem] font-medium">{payment.method}</p>
                      <p className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                        {new Date(payment.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric", month: "short",
                        })}
                      </p>
                    </div>
                    <span
                      className={`badge ${
                        payment.status === "CAPTURED" ? "badge-open"
                        : payment.status === "FAILED" ? "badge-out"
                        : "badge-low"
                      }`}
                    >
                      {payment.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(actor.role === "RETAILER" || actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") && (
            <div className="card mt-5 p-4">
              <p className="eyebrow">Shop economics</p>
              <dl className="mt-2.5 space-y-1.5 text-[0.8125rem]">
                <div className="flex justify-between">
                  <dt style={{ color: "var(--ink-muted)" }}>Platform commission</dt>
                  <dd className="num">{formatPaise(order.commissionPaise)}</dd>
                </div>
                <div className="flex justify-between font-semibold">
                  <dt>Your payout</dt>
                  <dd className="num" style={{ color: "var(--fresh)" }}>
                    {formatPaise(order.payoutPaise)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
