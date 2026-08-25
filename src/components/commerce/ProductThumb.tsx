import { imageUrl } from "@/lib/storage/urls";
import { productIcon, productTint, productTintDark } from "@/lib/catalogue/icon";
import { cn } from "@/lib/utils/cn";

type Thumbable = {
  id: string;
  name: string;
  brand?: string | null;
  iconEmoji?: string | null;
  imageKey?: string | null;
  images?: { objectKey: string }[];
  category?: { name?: string; slug?: string | null; icon?: string | null } | null;
};

/**
 * The image-or-icon tile, used by every surface that shows a product: the
 * grid, the basket, the order, the dashboard table.
 *
 * One component so the fallback is identical everywhere. A photo when the shop
 * uploaded one, otherwise the product's emoji on a tint derived from its id —
 * never a blank rectangle, and never a grey letter.
 */
export function ProductThumb({
  product,
  size = 360,
  className,
  rounded = "var(--radius)",
  emojiScale = 0.42,
}: {
  product: Thumbable;
  size?: number;
  className?: string;
  rounded?: string;
  /** Emoji size as a fraction of the tile, so it scales with the container. */
  emojiScale?: number;
}) {
  const key = product.imageKey ?? product.images?.[0]?.objectKey ?? null;
  const src = imageUrl(key, size);

  return (
    // container-type is what lets the emoji below size in cqw, so one
    // component serves a 40px table cell and a 400px card unchanged.
    <div
      className={cn("h-full w-full overflow-hidden", className)}
      style={{ containerType: "inline-size", borderRadius: rounded }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div
          className="product-tint grid h-full w-full place-items-center"
          // Both gradients are handed to CSS as custom properties and the
          // theme picks — the same data-theme mechanism the palette uses.
          // `light-dark()` would be tidier but is not widely enough supported
          // to be the only thing standing between dark mode and a glare.
          style={{
            "--tint": productTint(product.id),
            "--tint-dark": productTintDark(product.id),
          } as React.CSSProperties}
          aria-hidden
        >
          <span style={{ fontSize: `${emojiScale * 100}cqw`, lineHeight: 1 }}>
            {productIcon(product)}
          </span>
        </div>
      )}
    </div>
  );
}
