"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Package, ShieldCheck, Truck } from "lucide-react";
import { AddToCart } from "@/components/commerce/AddToCart";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { productIcon, productTint } from "@/lib/catalogue/icon";
import { cn } from "@/lib/utils/cn";

type Image = { objectKey: string };

export type DetailVariant = {
  id: string;
  name: string;
  value: string;
  priceDeltaPaise: number;
  availableStock: number;
  images: Image[];
};

export type DetailProduct = {
  id: string;
  name: string;
  brand: string | null;
  description: string | null;
  unitLabel: string;
  pricePaise: number;
  comparePaise: number | null;
  taxRateBps: number;
  iconEmoji: string | null;
  availableStock: number;
  images: Image[];
  category: { name: string; slug: string } | null;
  variants: DetailVariant[];
};

/**
 * The product page's interactive half: option picker, gallery, add to basket.
 *
 * Selecting an option changes the price, the stock line and the gallery
 * together — a variant that shows its own photographs is the whole reason the
 * images carry a variant id.
 */
export function ProductDetail({
  product,
  storeSlug,
  storeName,
  deliversToYou,
  etaMins,
}: {
  product: DetailProduct;
  storeSlug: string;
  storeName: string;
  deliversToYou: boolean;
  etaMins: number;
}) {
  const [variantId, setVariantId] = useState<string | null>(
    // Open on something buyable rather than on a sold-out first option.
    product.variants.find((v) => v.availableStock > 0)?.id ?? product.variants[0]?.id ?? null,
  );
  const [active, setActive] = useState(0);

  const variant = product.variants.find((v) => v.id === variantId) ?? null;

  const price = product.pricePaise + (variant?.priceDeltaPaise ?? 0);
  const compare = product.comparePaise
    ? product.comparePaise + (variant?.priceDeltaPaise ?? 0)
    : null;
  const stock = variant ? variant.availableStock : product.availableStock;

  // The variant's own photographs come first, then the product's. A variant
  // with no gallery of its own simply shows the product's, unchanged.
  const gallery = useMemo(() => {
    const own = variant?.images ?? [];
    return [...own, ...product.images];
  }, [variant, product.images]);

  const shown = gallery[Math.min(active, Math.max(gallery.length - 1, 0))] ?? null;
  const saving = compare && compare > price
    ? Math.round(((compare - price) / compare) * 100)
    : null;

  // Options may be several groups ("Size", "Colour"); render each group once.
  // Ordered by price difference, not by label: sorting "1 kg, 5 kg, 10 kg" as
  // text puts 10 before 5, and a size ladder that isn't a ladder reads as a
  // bug. Price is the one field that always tracks the real ordering.
  const groups = useMemo(() => {
    const map = new Map<string, DetailVariant[]>();
    for (const v of product.variants) {
      map.set(v.name, [...(map.get(v.name) ?? []), v]);
    }
    for (const options of map.values()) {
      options.sort((a, b) => a.priceDeltaPaise - b.priceDeltaPaise);
    }
    return [...map.entries()];
  }, [product.variants]);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {/* ---------------------------------------------------------- gallery */}
      {/* The thumbnail rail only earns a column when there are thumbnails —
          otherwise the single child lands in the 5rem track and the main
          image collapses to the width of a strip that isn't there. */}
      <div className={cn("grid gap-4 sm:items-start", gallery.length > 1 && "sm:grid-cols-[5rem_1fr]")}>
        {gallery.length > 1 && (
          <div className="order-2 flex gap-2 overflow-x-auto sm:order-1 sm:flex-col sm:overflow-visible">
            {gallery.map((image, index) => (
              <button
                key={image.objectKey + index}
                type="button"
                onClick={() => setActive(index)}
                className={cn(
                  "h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius)] transition-all duration-200",
                  "hover:scale-105",
                )}
                style={{
                  outline: index === active ? "2px solid var(--signal)" : "1px solid var(--line)",
                  outlineOffset: index === active ? "2px" : "0",
                  opacity: index === active ? 1 : 0.65,
                }}
                aria-label={`Photo ${index + 1} of ${gallery.length}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.objectKey} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}

        <div
          className="order-1 aspect-square overflow-hidden rounded-[var(--radius-lg)] sm:order-2"
          style={{ containerType: "inline-size", boxShadow: "var(--elev-2)" }}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={shown.objectKey}
              src={shown.objectKey}
              alt={product.name}
              className="rise h-full w-full object-cover"
            />
          ) : (
            <div
              className="product-tint grid h-full w-full place-items-center"
              style={{ "--tint": productTint(product.id) } as React.CSSProperties}
              aria-hidden
            >
              <span style={{ fontSize: "34cqw", lineHeight: 1 }}>{productIcon(product)}</span>
            </div>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------- buy */}
      <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
        {product.brand && <span className="eyebrow">{product.brand}</span>}
        <h1 className="mt-1 text-[1.75rem] leading-tight">{product.name}</h1>

        <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
          <Link href={`/store/${storeSlug}`} className="hover:underline">{storeName}</Link>
          {product.category ? ` · ${product.category.name}` : ""}
        </p>

        <div className="mt-4 flex flex-wrap items-baseline gap-2">
          <span className="num text-[1.75rem] font-semibold tracking-tight">
            {formatPaise(price)}
          </span>
          {compare && compare > price && (
            <>
              <span className="num strike text-sm">{formatPaise(compare)}</span>
              <span className="badge badge-offer">{saving}% off</span>
            </>
          )}
        </div>

        <p className="num mt-0.5 text-xs" style={{ color: "var(--ink-faint)" }}>
          {variant ? `${variant.name}: ${variant.value}` : product.unitLabel}
          {product.taxRateBps > 0 && ` · incl. ${product.taxRateBps / 100}% GST`}
        </p>

        {/* ------------------------------------------------------- options */}
        {groups.map(([name, options]) => (
          <fieldset key={name} className="mt-5">
            <legend className="label">{name}</legend>
            <div className="flex flex-wrap gap-2">
              {options.map((option) => {
                const out = option.availableStock === 0;
                const selected = option.id === variantId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={out}
                    onClick={() => { setVariantId(option.id); setActive(0); }}
                    className={cn(
                      "relative rounded-[var(--radius)] border px-3.5 py-2 text-sm transition-all duration-200",
                      out && "cursor-not-allowed opacity-45",
                      !out && "hover:-translate-y-0.5",
                    )}
                    style={{
                      borderColor: selected ? "var(--signal)" : "var(--line-strong)",
                      background: selected ? "var(--signal-wash)" : "var(--paper-raised)",
                      boxShadow: selected ? "0 0 0 3px var(--signal-ring)" : undefined,
                      color: selected ? "var(--signal)" : "var(--ink)",
                      fontWeight: selected ? 600 : 500,
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      {selected && <Check size={13} />}
                      {option.value}
                    </span>
                    {option.priceDeltaPaise !== 0 && (
                      <span className="num ml-1 text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
                        {option.priceDeltaPaise > 0 ? "+" : "−"}
                        {formatPaise(Math.abs(option.priceDeltaPaise))}
                      </span>
                    )}
                    {out && (
                      <span
                        className="absolute inset-x-0 top-1/2 h-px"
                        style={{ background: "var(--ink-faint)" }}
                        aria-hidden
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        {/* --------------------------------------------------------- stock */}
        <p className="mt-4 flex items-center gap-1.5 text-[0.8125rem]">
          <Package size={14} style={{ color: stock === 0 ? "var(--alert)" : "var(--fresh)" }} />
          {stock === 0 ? (
            <span style={{ color: "var(--alert)" }}>Sold out</span>
          ) : stock <= 5 ? (
            <span style={{ color: "var(--amber)" }}>
              Only <span className="num">{stock}</span> left on the shelf
            </span>
          ) : (
            <span style={{ color: "var(--ink-muted)" }}>
              <span className="num">{stock}</span> in stock
            </span>
          )}
        </p>

        <div className="mt-4">
          <AddToCart
            productId={product.id}
            variantId={variantId}
            disabled={stock === 0}
            size="lg"
            label={stock === 0 ? "Sold out" : "Add to basket"}
            className="w-full"
          />
        </div>

        <ul className="mt-5 space-y-2 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
          <li className="flex items-center gap-2">
            <Truck size={14} style={{ color: "var(--ink-faint)" }} />
            {deliversToYou
              ? <>Delivered in about <span className="num">{etaMins}</span> minutes</>
              : "Outside their delivery range — collect from the counter"}
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck size={14} style={{ color: "var(--ink-faint)" }} />
            Reserved the moment you order, so it can&apos;t be sold twice
          </li>
        </ul>

        {product.description && (
          <>
            <div className="rule-fade my-5" />
            <p className="text-[0.875rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
              {product.description}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
