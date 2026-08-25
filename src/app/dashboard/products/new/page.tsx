import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { storesForRetailer } from "@/server/services/dashboard";
import { db } from "@/lib/db";
import { ProductForm } from "@/components/console/ProductForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { Store as StoreIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Add a product" };

export default async function NewProductPage() {
  const actor = await requireRetailerConsole();

  const [stores, categories] = await Promise.all([
    actor.retailerProfileId
      ? storesForRetailer(actor.retailerProfileId)
      : db.store.findMany({
          where: { deletedAt: null },
          select: {
            id: true, name: true, slug: true, status: true, logoKey: true,
            ratingAvg: true, ratingCount: true, city: true,
            minOrderPaise: true, deliveryFeePaise: true, prepTimeMins: true,
            _count: { select: { products: { where: { isActive: true, deletedAt: null } } } },
          },
        }),
    db.category.findMany({
      where: { isActive: true },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  // Nothing to list against — send them to open a shop first rather than
  // showing a form whose submit can only fail.
  if (stores.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<StoreIcon size={22} />}
          title="Open a shop first"
          description="Products belong to a counter. Once you have one, this form lists straight onto its shelf."
          action={{ label: "Open a shop", href: "/dashboard/shops/new" }}
        />
      </div>
    );
  }

  return (
    <div>
      <Link href="/dashboard/products" className="btn btn-ghost btn-sm -ml-2 mb-4">
        <ArrowLeft size={15} /> Catalogue
      </Link>

      <ProductForm
        mode="create"
        stores={stores.map((s) => ({ id: s.id, name: s.name }))}
        categories={categories}
        draft={{
          storeId: stores[0]!.id,
          name: "",
          brand: "",
          description: "",
          categoryId: categories[0]?.id ?? "",
          iconEmoji: null,
          imageKey: null,
          rupees: "",
          compareRupees: "",
          unitLabel: "unit",
          taxPercent: "0",
          sku: "",
          stock: "0",
          lowStockAt: "5",
          isActive: true,
        }}
      />
    </div>
  );
}
