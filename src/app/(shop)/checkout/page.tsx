import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { requireActor } from "@/lib/auth/context";
import { getCart } from "@/server/services/cart";
import { db } from "@/lib/db";
import { CheckoutForm } from "@/components/commerce/CheckoutForm";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { store: storeId } = await searchParams;
  const actor = await requireActor();
  const cart = await getCart(actor.id);

  // No shop named, or a shop with nothing in it: pick the first live basket
  // rather than dead-ending on an empty checkout.
  const basket = storeId
    ? cart.baskets.find((b) => b.storeId === storeId)
    : cart.baskets[0];

  if (!basket) {
    return (
      <div className="mx-auto max-w-shell px-4 py-16 sm:px-6">
        <div className="card mx-auto max-w-lg">
          <EmptyState
            icon={<ShoppingBag size={22} />}
            title="Nothing to check out"
            description="That basket is empty or already ordered. Your other baskets are on the cart page."
            action={{ label: "Back to basket", href: "/cart" }}
          />
        </div>
      </div>
    );
  }

  const addresses = await db.address.findMany({
    where: { userId: actor.id, deletedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: {
      id: true, label: true, recipient: true, phone: true,
      line1: true, line2: true, city: true, pincode: true, isDefault: true,
    },
  });

  const itemCount = basket.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      <Link href="/cart" className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft size={15} /> Back to basket
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow">Step 2 of 2</span>
          <h1 className="mt-1.5 text-[2rem] leading-tight">Checkout</h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
            Ordering <span className="num">{itemCount}</span> items from{" "}
            <Link href={`/store/${basket.store.slug}`} className="font-medium hover:underline"
                  style={{ color: "var(--ink)" }}>
              {basket.store.name}
            </Link>
          </p>
        </div>

        {cart.baskets.length > 1 && (
          <p className="text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
            You have <span className="num">{cart.baskets.length - 1}</span> other basket
            {cart.baskets.length > 2 ? "s" : ""} waiting on the{" "}
            <Link href="/cart" className="underline">cart page</Link>.
          </p>
        )}
      </div>

      <div className="mt-8">
        <CheckoutForm
          store={basket.store}
          pricing={basket.pricing}
          addresses={addresses}
          itemCount={itemCount}
        />
      </div>
    </div>
  );
}
