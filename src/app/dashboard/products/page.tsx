import Link from "next/link";
import type { Metadata } from "next";
import { Package, Plus, Star } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { productsForStores, storeIdsForActor } from "@/server/services/dashboard";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { ProductThumb } from "@/components/commerce/ProductThumb";
import { StockControl, VisibilityToggle } from "@/components/console/StockControl";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Products" };

export default async function DashboardProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const actor = await requireRetailerConsole();
  const products = await productsForStores(await storeIdsForActor(actor, params.store));

  const outOfStock = products.filter((p) => p.available === 0).length;
  const lowStock = products.filter(
    (p) => p.available > 0 && p.inventory && p.available <= p.inventory.lowStockAt,
  ).length;
  const shelfValue = products.reduce((sum, p) => sum + p.pricePaise * p.available, 0);

  if (products.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<Package size={22} />}
          title="Nothing on your shelf yet"
          description="List your first product and it appears on the storefront straight away."
          action={{ label: "Add a product", href: "/dashboard/products/new" }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border lg:grid-cols-4"
          style={{ background: "var(--line)", borderColor: "var(--line)" }}>
        <Stat label="Listed" value={String(products.length)} note="Live and hidden" />
        <Stat label="Out of stock" value={String(outOfStock)} note="Not sellable right now"
              tone={outOfStock > 0 ? "alert" : undefined} />
        <Stat label="Running low" value={String(lowStock)} note="At or below your warn mark"
              tone={lowStock > 0 ? "amber" : undefined} />
        <Stat label="Shelf value" value={formatPaise(shelfValue)} note="Available stock at list price" />
      </dl>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b p-4"
             style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
          <Package size={16} style={{ color: "var(--ink-faint)" }} />
          <h2 className="text-[0.9375rem] font-semibold">Catalogue</h2>
          <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
            {products.length} {products.length === 1 ? "row" : "rows"}
          </span>
          <Link href="/dashboard/products/new" className="btn btn-primary btn-sm ml-auto">
            <Plus size={14} /> Add a product
          </Link>
        </div>

        {/* Below md the table becomes a stacked list. An eight-column
            catalogue in a 341px scroller technically works, but it buries
            the stock control — the most-used control on this screen — two
            swipes to the right. */}
        <ul className="divide-y md:hidden" style={{ borderColor: "var(--line)" }}>
          {products.map((product) => (
            <li key={product.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 shrink-0">
                  <ProductThumb product={product} size={96} emojiScale={0.5} />
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/dashboard/products/${product.id}`}
                    className="block truncate text-[0.9375rem] font-medium hover:underline"
                  >
                    {product.name}
                  </Link>
                  <p className="num truncate text-xs" style={{ color: "var(--ink-faint)" }}>
                    {product.brand ? `${product.brand} · ` : ""}{product.unitLabel}
                    {" · "}{product.store.name}
                  </p>
                  <p className="num mt-1 text-sm font-semibold">
                    {formatPaise(product.pricePaise)}
                    {product.comparePaise && product.comparePaise > product.pricePaise && (
                      <span className="num strike ml-1.5 text-xs">
                        {formatPaise(product.comparePaise)}
                      </span>
                    )}
                  </p>
                </div>

                <VisibilityToggle productId={product.id} isActive={product.isActive} />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="num text-xs" style={{ color: "var(--ink-muted)" }}>
                  <span
                    className={`badge ${
                      product.available === 0 ? "badge-out"
                      : product.inventory && product.available <= product.inventory.lowStockAt ? "badge-low"
                      : "badge-open"
                    }`}
                  >
                    <span className="num">{product.available}</span> available
                  </span>
                  <span className="ml-2">{product.inventory?.onHand ?? 0} on hand</span>
                </span>

                <StockControl
                  productId={product.id}
                  onHand={product.inventory?.onHand ?? 0}
                  reserved={product.inventory?.reserved ?? 0}
                />
              </div>
            </li>
          ))}
        </ul>

        <div className="hidden overflow-x-auto md:block">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Shop</th>
                <th>Price</th>
                <th>On hand</th>
                <th>Available</th>
                <th>Rating</th>
                <th>State</th>
                <th>Stock</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0">
                        <ProductThumb product={product} size={80} emojiScale={0.5} />
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/products/${product.id}`}
                          className="block truncate font-medium hover:underline"
                        >
                          {product.name}
                        </Link>
                        <p className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                          {product.brand ? `${product.brand} · ` : ""}{product.unitLabel}
                          {" · "}{product.category.name}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td style={{ color: "var(--ink-muted)" }}>
                    <Link href={`/store/${product.store.slug}`} className="hover:underline">
                      {product.store.name}
                    </Link>
                  </td>
                  <td className="num">
                    {formatPaise(product.pricePaise)}
                    {product.comparePaise && product.comparePaise > product.pricePaise && (
                      <span className="num strike ml-1.5 text-xs">{formatPaise(product.comparePaise)}</span>
                    )}
                  </td>
                  <td className="num">{product.inventory?.onHand ?? 0}</td>
                  <td>
                    <span
                      className={`badge ${
                        product.available === 0 ? "badge-out"
                        : product.inventory && product.available <= product.inventory.lowStockAt ? "badge-low"
                        : "badge-open"
                      }`}
                    >
                      <span className="num">{product.available}</span>
                    </span>
                  </td>
                  <td className="num" style={{ color: "var(--ink-muted)" }}>
                    {product.ratingCount > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <Star size={10} fill="currentColor" style={{ color: "var(--fresh)" }} />
                        {product.ratingAvg.toFixed(1)}
                      </span>
                    ) : "—"}
                  </td>
                  <td>
                    <VisibilityToggle productId={product.id} isActive={product.isActive} />
                  </td>
                  <td>
                    <StockControl
                      productId={product.id}
                      onHand={product.inventory?.onHand ?? 0}
                      reserved={product.inventory?.reserved ?? 0}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[0.8125rem]" style={{ color: "var(--ink-faint)" }}>
        Every stock movement writes a row to the inventory ledger, so the shelf count stays
        reconstructable. Stock cannot go below what open orders have already reserved.
      </p>
    </div>
  );
}

function Stat({
  label, value, note, tone,
}: {
  label: string; value: string; note: string; tone?: "alert" | "amber";
}) {
  return (
    <div className="stat" style={{ background: "var(--paper-raised)" }}>
      <dd
        className="stat-value"
        style={{ color: tone === "alert" ? "var(--alert)" : tone === "amber" ? "var(--amber)" : undefined }}
      >
        {value}
      </dd>
      <dt className="stat-label">{label}</dt>
      <p className="text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>{note}</p>
    </div>
  );
}
