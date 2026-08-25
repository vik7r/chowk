import Link from "next/link";
import { Store as StoreIcon } from "lucide-react";
import { platformPulse } from "@/server/services/storefront";

const COLUMNS = [
  {
    heading: "Shop",
    links: [
      { label: "Discover shops", href: "/" },
      { label: "Search products", href: "/search" },
      { label: "Your basket", href: "/cart" },
      { label: "Order history", href: "/orders" },
    ],
  },
  {
    heading: "Sell on Chowk",
    links: [
      { label: "Shop dashboard", href: "/dashboard" },
      { label: "Order queue", href: "/dashboard/orders" },
      { label: "Your products", href: "/dashboard/products" },
      { label: "Register a shop", href: "/sign-up?role=RETAILER" },
    ],
  },
  {
    heading: "Account",
    links: [
      { label: "Sign in", href: "/sign-in" },
      { label: "Create an account", href: "/sign-up" },
      { label: "Your details", href: "/account" },
      { label: "Admin console", href: "/admin" },
    ],
  },
];

export async function Footer() {
  // Counted, not asserted — a footer statistic nobody can check is a lie
  // waiting to be found.
  const pulse = await platformPulse();

  return (
    <footer className="mt-20 border-t" style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
      <div className="mx-auto max-w-shell px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="grid h-8 w-8 place-items-center rounded-[10px] text-white"
                style={{ background: "linear-gradient(135deg, var(--signal), var(--violet))" }}
              >
                <StoreIcon size={17} />
              </span>
              <span className="font-display text-lg font-semibold">Chowk</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
              Hyperlocal commerce for the shops on your street. Order for delivery or
              pickup, watch it move, and pay the lane — not a warehouse.
            </p>

            <dl className="mt-6 flex gap-6">
              <div>
                <dt className="stat-label">Shops live</dt>
                <dd className="num mt-0.5 text-lg font-semibold">{pulse.stores}</dd>
              </div>
              <div>
                <dt className="stat-label">Products</dt>
                <dd className="num mt-0.5 text-lg font-semibold">{pulse.products}</dd>
              </div>
              <div>
                <dt className="stat-label">Orders placed</dt>
                <dd className="num mt-0.5 text-lg font-semibold">{pulse.orders}</dd>
              </div>
            </dl>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.heading}>
              <h3 className="eyebrow">{column.heading}</h3>
              <ul className="mt-3.5 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link
                      href={link.href}
                      className="text-sm transition-colors hover:text-[var(--ink)]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="rule-fade my-9" />

        <div className="flex flex-col items-start justify-between gap-3 text-xs sm:flex-row sm:items-center"
             style={{ color: "var(--ink-faint)" }}>
          <p>© {new Date().getFullYear()} Chowk. Prices in Indian rupees, inclusive of GST where shown.</p>
          <p className="num">Mumbai · IST</p>
        </div>
      </div>
    </footer>
  );
}
