import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { getProductForEdit } from "@/server/services/catalogue";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { ProductForm } from "@/components/console/ProductForm";
import { VariantEditor } from "@/components/console/VariantEditor";
import { StockControl } from "@/components/console/StockControl";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireRetailerConsole();

  // getProductForEdit re-checks shop ownership; a product on someone else's
  // shelf answers exactly like one that doesn't exist.
  const product = await getProductForEdit(id, actor).catch(() => null);
  if (!product) notFound();

  const [categories, ledger] = await Promise.all([
    db.category.findMany({
      where: { isActive: true },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    product.inventory
      ? db.inventoryTransaction.findMany({
          where: { inventoryId: product.inventory.id },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { id: true, delta: true, reason: true, note: true, createdAt: true },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/dashboard/products" className="btn btn-ghost btn-sm -ml-2">
          <ArrowLeft size={15} /> Catalogue
        </Link>
        <Link
          href={`/store/${product.store.slug}?highlight=${product.id}`}
          className="btn btn-secondary btn-sm"
        >
          <ExternalLink size={14} /> View on the storefront
        </Link>
      </div>

      <ProductForm
        mode="edit"
        stores={[{ id: product.store.id, name: product.store.name }]}
        categories={categories}
        draft={{
          id: product.id,
          storeId: product.storeId,
          name: product.name,
          brand: product.brand ?? "",
          description: product.description ?? "",
          categoryId: product.categoryId,
          iconEmoji: product.iconEmoji,
          imageKey: product.images[0]?.objectKey ?? null,
          rupees: (product.pricePaise / 100).toFixed(2),
          compareRupees: product.comparePaise ? (product.comparePaise / 100).toFixed(2) : "",
          unitLabel: product.unitLabel,
          taxPercent: String(product.taxRateBps / 100),
          sku: product.sku ?? "",
          stock: String(product.inventory?.onHand ?? 0),
          lowStockAt: String(product.inventory?.lowStockAt ?? 5),
          isActive: product.isActive,
        }}
      />

      {/* ------------------------------------------------ options & photos */}
      <div className="mt-6">
        <VariantEditor
          productId={product.id}
          basePricePaise={product.pricePaise}
          initialImages={product.images
            .filter((image) => image.variantId === null)
            .map((image) => ({ objectKey: image.objectKey }))}
          initialVariants={product.variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            value: variant.value,
            deltaRupees: (variant.priceDeltaPaise / 100).toFixed(2),
            sku: variant.sku ?? "",
            stock: String(variant.inventory?.onHand ?? 0),
            reserved: variant.inventory?.reserved ?? 0,
            images: variant.images.map((image) => ({ objectKey: image.objectKey })),
          }))}
        />
      </div>

      {/* --------------------------------------------------------- ledger */}
      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b p-4"
             style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}>
          <h2 className="text-[0.9375rem] font-semibold">Stock ledger</h2>
          <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
            {product.inventory?.onHand ?? 0} on hand · {product.inventory?.reserved ?? 0} reserved
            · {formatPaise(product.pricePaise * Math.max((product.inventory?.onHand ?? 0) - (product.inventory?.reserved ?? 0), 0))} on the shelf
          </span>
          <div className="ml-auto">
            <StockControl
              productId={product.id}
              onHand={product.inventory?.onHand ?? 0}
              reserved={product.inventory?.reserved ?? 0}
            />
          </div>
        </div>

        {ledger.length === 0 ? (
          <p className="p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
            No stock movements yet.
          </p>
        ) : (
          <ul>
            {ledger.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 border-b p-3.5 last:border-b-0"
                style={{ borderColor: "var(--line)" }}
              >
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-medium capitalize">
                    {entry.reason.toLowerCase().replace(/_/g, " ")}
                  </p>
                  {entry.note && (
                    <p className="text-xs" style={{ color: "var(--ink-faint)" }}>{entry.note}</p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                    {new Date(entry.createdAt).toLocaleString("en-IN", {
                      day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                    })}
                  </span>
                  <span
                    className="num w-12 text-right text-sm font-semibold"
                    style={{ color: entry.delta > 0 ? "var(--fresh)" : "var(--alert)" }}
                  >
                    {entry.delta > 0 ? "+" : ""}{entry.delta}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
