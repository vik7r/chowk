import Link from "next/link";
import { ChevronRight, Layers } from "lucide-react";
import { formatPaise } from "@/lib/pricing/cart-pricing";
import { AddToCart } from "@/components/commerce/AddToCart";
import { ProductThumb } from "@/components/commerce/ProductThumb";
import { Money } from "@/components/ui/Money";
import { cn } from "@/lib/utils/cn";

export type ProductCardData = {
  id: string;
  name: string;
  slug?: string;
  brand?: string | null;
  unitLabel: string;
  pricePaise: number;
  comparePaise?: number | null;
  iconEmoji?: string | null;
  imageKey?: string | null;
  images?: { objectKey: string }[];
  ratingAvg?: number;
  ratingCount?: number;
  availableStock: number;
  variantCount?: number;
  category?: { name: string; slug?: string | null; icon?: string | null } | null;
  store?: { name: string; slug: string } | null;
};

/**
 * A product as a price tag: the figure is the loudest thing on the card, the
 * unit sits directly under it, and the shelf count only appears when it is low
 * enough to change a decision.
 *
 * The card is deliberately not one big anchor — an "Add" button nested inside
 * a link is invalid markup and a coin-toss for keyboard users. The image and
 * the title are the links; the button is a sibling.
 */
export function ProductCard({
  product,
  storeSlug,
  showStore = false,
  highlighted = false,
}: {
  product: ProductCardData;
  /** Enables linking through to the product page. */
  storeSlug?: string;
  showStore?: boolean;
  highlighted?: boolean;
}) {
  const out = product.availableStock === 0;
  const hasOptions = (product.variantCount ?? 0) > 0;
  const saving =
    product.comparePaise && product.comparePaise > product.pricePaise
      ? Math.round(((product.comparePaise - product.pricePaise) / product.comparePaise) * 100)
      : null;

  const slug = storeSlug ?? product.store?.slug;
  const href = slug && product.slug ? `/store/${slug}/${product.slug}` : null;

  return (
    <article
      id={`product-${product.id}`}
      className={cn(
        "card product-card spatial group flex flex-col overflow-hidden",
        highlighted && "ring-2",
      )}
      style={highlighted ? { boxShadow: "var(--glow-signal)" } : undefined}
    >
      <Conditional href={href} className="relative block aspect-square overflow-hidden"
                   style={{ background: "var(--paper-sunken)" }}>
        <div className="h-full w-full transition-transform duration-500 group-hover:scale-105">
          <ProductThumb product={product} size={360} rounded="0" emojiScale={0.38} />
        </div>

        {saving !== null && !out && (
          <span className="badge badge-offer absolute left-2 top-2" style={{ background: "var(--paper-raised)" }}>
            {saving}% off
          </span>
        )}

        {hasOptions && !out && (
          <span className="badge badge-neutral absolute right-2 top-2 gap-1"
                style={{ background: "var(--paper-raised)" }}>
            <Layers size={10} />
            <span className="num">{product.variantCount}</span>
          </span>
        )}

        {out && (
          <div className="absolute inset-0 grid place-items-center backdrop-blur-[2px]"
               style={{ background: "color-mix(in srgb, var(--paper) 55%, transparent)" }}>
            <span className="badge badge-out" style={{ background: "var(--paper-raised)" }}>
              Sold out
            </span>
          </div>
        )}

        {!out && product.availableStock <= 5 && (
          <span className="badge badge-low absolute bottom-2 left-2" style={{ background: "var(--paper-raised)" }}>
            <span className="num">{product.availableStock}</span> left
          </span>
        )}
      </Conditional>

      <div className="flex flex-1 flex-col p-3.5">
        {product.brand && <span className="eyebrow truncate">{product.brand}</span>}

        <h3 className="mt-0.5 line-clamp-2 text-[0.9375rem] font-semibold leading-snug">
          {href ? (
            <Link href={href} className="transition-colors hover:text-[var(--signal)]">
              {product.name}
            </Link>
          ) : (
            product.name
          )}
        </h3>

        <p className="num mt-0.5 text-xs" style={{ color: "var(--ink-faint)" }}>
          {product.unitLabel}
        </p>

        {showStore && product.store && (
          <p className="mt-1 truncate text-xs" style={{ color: "var(--ink-muted)" }}>
            {product.store.name}
          </p>
        )}

        {/* Stacks or sits side by side depending on how wide THIS card is —
            see .product-actions. Keyed to the viewport it broke at 640px,
            where the grid gains a third column and the card gets narrower. */}
        <div className="product-actions mt-auto pt-3">
          <div className="min-w-0">
            {/* flex-wrap rather than a margin: JSX strips the whitespace
                between two adjacent spans, so the price and the MRP had no
                break opportunity at all and simply overflowed on a 320px
                phone. A wrapping row can always fall to a second line. */}
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <Money paise={product.pricePaise} className="text-base font-semibold" />
              {product.comparePaise && product.comparePaise > product.pricePaise && (
                <span className="num text-xs strike">{formatPaise(product.comparePaise)}</span>
              )}
            </div>
            {hasOptions && (
              <span className="block text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
                from
              </span>
            )}
          </div>

          {/* A product with options cannot be added blind — which size would
              it even be? Send the customer to choose instead. */}
          {hasOptions && href ? (
            <Link href={href} className="btn btn-secondary btn-sm press">
              Choose <ChevronRight size={13} />
            </Link>
          ) : (
            <AddToCart
              productId={product.id}
              disabled={out}
              size="sm"
              label={out ? "Sold out" : "Add"}
            />
          )}
        </div>
      </div>
    </article>
  );
}

/** Wraps in a link when there's somewhere to go, otherwise renders a plain div. */
function Conditional({
  href, className, style, children,
}: {
  href: string | null;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return href ? (
    <Link href={href} className={className} style={style}>{children}</Link>
  ) : (
    <div className={className} style={style}>{children}</div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-square" />
      <div className="space-y-2 p-3.5">
        <div className="skeleton h-3 w-1/3" />
        <div className="skeleton h-4 w-4/5" />
        <div className="skeleton h-3 w-1/4" />
        <div className="skeleton mt-3 h-8 w-full" />
      </div>
    </div>
  );
}
