import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowRight, ShoppingBag, Store as StoreIcon } from "lucide-react";
import { getActor } from "@/lib/auth/context";
import { getCart } from "@/server/services/cart";
import { ProductThumb } from "@/components/commerce/ProductThumb";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { Docket } from "@/components/commerce/Docket";
import { QuantityStepper } from "@/components/commerce/AddToCart";
import { Money } from "@/components/ui/Money";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your basket" };

export default async function CartPage() {
  const actor = await getActor();
  if (!actor) redirect("/sign-in?next=/cart");

  const cart = await getCart(actor.id);

  if (cart.baskets.length === 0) {
    return (
      <div className="mx-auto max-w-shell px-4 py-16 sm:px-6">
        <div className="card mx-auto max-w-lg">
          <EmptyState
            icon={<ShoppingBag size={22} />}
            title="Your basket is empty"
            description="Shops on your lane are open and stocked. Pick a counter and fill it up."
            action={{ label: "Find shops nearby", href: "/" }}
          />
        </div>
      </div>
    );
  }

  const grandTotal = cart.baskets.reduce((sum, b) => sum + b.pricing.totalPaise, 0);
  const allIssues = cart.baskets.flatMap((b) => b.issues);

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow">Step 1 of 2</span>
          <h1 className="mt-1.5 text-[2rem] leading-tight">Your basket</h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
            <span className="num">{cart.itemCount}</span> items from{" "}
            <span className="num">{cart.baskets.length}</span>{" "}
            {cart.baskets.length === 1 ? "shop" : "shops"} — each shop is checked out separately,
            because each one packs and delivers its own order.
          </p>
        </div>

        <div className="text-right">
          <span className="stat-label">Across all shops</span>
          <p className="num text-2xl font-semibold">{formatPaise(grandTotal)}</p>
        </div>
      </div>

      {allIssues.length > 0 && (
        <div
          className="mt-6 flex items-start gap-3 rounded-[var(--radius-lg)] p-4"
          style={{ background: "var(--amber-wash)", color: "var(--amber)" }}
        >
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">Some lines changed while you were away</p>
            <ul className="mt-1 space-y-0.5 text-[0.8125rem]">
              {allIssues.map((issue) => <li key={issue.itemId}>{issue.message}</li>)}
            </ul>
          </div>
        </div>
      )}

      <div className="mt-8 space-y-8">
        {cart.baskets.map((basket, index) => (
          <Reveal key={basket.storeId} delay={index * 60}>
            <section className="grid gap-6 lg:grid-cols-[1fr_20rem]">
              <div className="card overflow-hidden">
                {/* Shop header — a basket always belongs to a counter. */}
                <div
                  className="flex items-center gap-3 border-b p-4"
                  style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px]"
                    style={{ background: "var(--paper-raised)", boxShadow: "var(--elev-1)" }}
                    aria-hidden
                  >
                    <StoreIcon size={17} style={{ color: "var(--signal)" }} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/store/${basket.store.slug}`} className="truncate font-semibold hover:underline">
                      {basket.store.name}
                    </Link>
                    <p className="num text-xs" style={{ color: "var(--ink-muted)" }}>
                      Packs in {basket.store.prepTimeMins} min ·{" "}
                      {basket.store.minOrderPaise > 0
                        ? `${formatPaise(basket.store.minOrderPaise)} minimum`
                        : "No minimum"}
                    </p>
                  </div>
                  <span className="num text-sm font-semibold">
                    {formatPaise(basket.pricing.totalPaise)}
                  </span>
                </div>

                <ul>
                  {basket.items.map((item) => {
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-4 border-b p-4 last:border-b-0"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <div className="h-16 w-16 shrink-0">
                          <ProductThumb
                            product={{ id: item.productId, name: item.name, imageKey: item.imageKey }}
                            size={120}
                            emojiScale={0.45}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <Link href={`/store/${basket.store.slug}?highlight=${item.productId}`}
                                className="line-clamp-1 text-[0.9375rem] font-medium hover:underline">
                            {item.name}
                          </Link>
                          <p className="num mt-0.5 text-xs" style={{ color: "var(--ink-faint)" }}>
                            {item.unitLabel}
                            {item.variantLabel ? ` · ${item.variantLabel}` : ""}
                          </p>
                          <p className="num mt-1 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                            {formatPaise(item.unitPricePaise)} each
                            {item.availableStock <= 5 && (
                              <span style={{ color: "var(--amber)" }}> · only {item.availableStock} left</span>
                            )}
                          </p>
                        </div>

                        <QuantityStepper
                          itemId={item.id}
                          quantity={item.quantity}
                          max={item.availableStock}
                        />

                        <Money
                          paise={item.unitPricePaise * item.quantity}
                          className="w-20 shrink-0 text-right text-[0.9375rem] font-semibold"
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
                <Docket
                  pricing={basket.pricing}
                  fulfilment={basket.store.offersDelivery ? "DELIVERY" : "PICKUP"}
                  heading={`${basket.store.name} summary`}
                />

                <div className="mt-6">
                  {basket.canCheckout ? (
                    <Link
                      href={`/checkout?store=${basket.storeId}`}
                      className="btn btn-primary btn-lg press sheen w-full"
                    >
                      Checkout this shop <ArrowRight size={16} />
                    </Link>
                  ) : (
                    <>
                      <button className="btn btn-primary btn-lg w-full" disabled>
                        Checkout this shop
                      </button>
                      <p className="field-error text-center">
                        {!basket.pricing.meetsMinimum
                          ? `Add ${formatPaise(basket.pricing.shortfallPaise)} more to reach this shop's minimum.`
                          : "Resolve the lines flagged above first."}
                      </p>
                    </>
                  )}

                  <Link href="/" className="btn btn-ghost mt-2 w-full">
                    Keep shopping
                  </Link>
                </div>
              </div>
            </section>
          </Reveal>
        ))}
      </div>
    </div>
  );
}
