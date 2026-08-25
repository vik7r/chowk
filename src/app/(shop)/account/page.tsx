import Link from "next/link";
import type { Metadata } from "next";
import { Bell, LayoutDashboard, MapPin, Package, Shield, Star } from "lucide-react";
import { requireActor } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { unreadCount } from "@/server/services/notifications";
import { permissionsFor } from "@/lib/rbac/permissions";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const actor = await requireActor();

  const [addresses, orderStats, unread, notifications, reviews] = await Promise.all([
    db.address.findMany({
      where: { userId: actor.id, deletedAt: null },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    }),
    db.order.aggregate({
      where: { userId: actor.id, status: "DELIVERED" },
      _count: true,
      _sum: { totalPaise: true },
    }),
    unreadCount(actor.id),
    db.notification.findMany({
      where: { userId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    db.review.count({ where: { userId: actor.id } }),
  ]);

  const permissions = permissionsFor(actor.role);
  const isRetailer = actor.role === "RETAILER";
  const isStaff = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      {/* -------------------------------------------------------- identity */}
      <div className="glass rounded-[var(--radius-xl)] p-6">
        <div className="flex flex-wrap items-center gap-5">
          <span
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full font-display text-xl font-semibold text-white"
            style={{
              background: "linear-gradient(135deg, var(--signal), var(--violet))",
              boxShadow: "var(--glow-signal)",
            }}
            aria-hidden
          >
            {actor.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
          </span>

          <div className="min-w-0 flex-1">
            <h1 className="text-[1.75rem] leading-tight">{actor.name}</h1>
            <p className="mt-0.5 text-sm" style={{ color: "var(--ink-muted)" }}>{actor.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="badge badge-offer">{actor.role.replace("_", " ").toLowerCase()}</span>
              <span className="badge badge-open">{actor.status.toLowerCase()}</span>
              {actor.retailerStatus && (
                <span className={`badge ${actor.retailerStatus === "APPROVED" ? "badge-open" : "badge-low"}`}>
                  Shop {actor.retailerStatus.toLowerCase()}
                </span>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            {isRetailer && (
              <Link href="/dashboard" className="btn btn-primary">
                <LayoutDashboard size={15} /> Dashboard
              </Link>
            )}
            {isStaff && (
              <Link href="/admin" className="btn btn-primary">
                <Shield size={15} /> Admin console
              </Link>
            )}
            <Link href="/orders" className="btn btn-secondary">
              <Package size={15} /> Orders
            </Link>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border sm:grid-cols-4"
            style={{ background: "var(--line)", borderColor: "var(--line)" }}>
          <Stat label="Orders delivered" value={String(orderStats._count)} />
          <Stat label="Lifetime spend" value={formatPaise(orderStats._sum.totalPaise ?? 0)} />
          <Stat label="Saved addresses" value={String(addresses.length)} />
          <Stat label="Reviews written" value={String(reviews)} />
        </dl>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* ------------------------------------------------------ addresses */}
        <Reveal>
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b p-4"
                 style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
              <MapPin size={16} style={{ color: "var(--ink-faint)" }} />
              <h2 className="text-[0.9375rem] font-semibold">Delivery addresses</h2>
              <span className="num ml-auto text-xs" style={{ color: "var(--ink-faint)" }}>
                {addresses.length}
              </span>
            </div>

            {addresses.length === 0 ? (
              <p className="p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
                No saved addresses. Pickup orders work without one.
              </p>
            ) : (
              <ul>
                {addresses.map((address) => (
                  <li key={address.id} className="border-b p-4 last:border-b-0" style={{ borderColor: "var(--line)" }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-semibold">
                          {address.recipient}
                          <span className="badge badge-neutral">{address.label}</span>
                          {address.isDefault && <span className="badge badge-offer">Default</span>}
                        </p>
                        <p className="mt-1 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                          {address.line1}{address.line2 ? `, ${address.line2}` : ""}
                          {address.landmark ? ` (${address.landmark})` : ""}
                          <br />
                          {address.city}, {address.state} <span className="num">{address.pincode}</span>
                        </p>
                      </div>
                      <span className="num shrink-0 text-xs" style={{ color: "var(--ink-faint)" }}>
                        {address.phone}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Reveal>

        <div className="space-y-6">
          {/* --------------------------------------------------- notifications */}
          <Reveal delay={80}>
            <section className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b p-4"
                   style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
                <Bell size={16} style={{ color: "var(--ink-faint)" }} />
                <h2 className="text-[0.9375rem] font-semibold">Recent activity</h2>
                {unread > 0 && <span className="badge badge-offer ml-auto num">{unread} new</span>}
              </div>

              {notifications.length === 0 ? (
                <p className="p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
                  Nothing yet. Order updates land here.
                </p>
              ) : (
                <ul>
                  {notifications.map((notification) => (
                    <li key={notification.id} className="border-b p-3.5 last:border-b-0"
                        style={{ borderColor: "var(--line)" }}>
                      <div className="flex items-start gap-2.5">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: notification.readAt ? "var(--line-strong)" : "var(--signal)" }}
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <p className="text-[0.8125rem] font-medium">{notification.title}</p>
                          <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                            {notification.body}
                          </p>
                          <p className="num mt-1 text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
                            {new Date(notification.createdAt).toLocaleString("en-IN", {
                              day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </Reveal>

          {/* ------------------------------------------------- capabilities */}
          <Reveal delay={140}>
            <section className="card p-4">
              <div className="flex items-center gap-2">
                <Star size={16} style={{ color: "var(--ink-faint)" }} />
                <h2 className="text-[0.9375rem] font-semibold">What this account can do</h2>
              </div>
              <p className="mt-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                Granted by role and re-checked on every request.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {permissions.map((permission) => (
                  <span key={permission} className="badge badge-neutral num text-[0.6875rem]">
                    {permission}
                  </span>
                ))}
              </div>
            </section>
          </Reveal>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat" style={{ background: "var(--paper-raised)" }}>
      <dd className="stat-value text-[1.25rem]">{value}</dd>
      <dt className="stat-label">{label}</dt>
    </div>
  );
}
