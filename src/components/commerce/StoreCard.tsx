import Link from "next/link";
import { Bike, Clock, MapPin, Star } from "lucide-react";
import { imageUrl } from "@/lib/storage/urls";
import { formatDistance } from "@/lib/geo/distance";
import { formatPaise } from "@/lib/pricing/cart-pricing";

export type StoreCardData = {
  id: string; name: string; slug: string;
  logoKey: string | null; bannerKey: string | null;
  category: { name: string; slug: string; icon: string | null };
  ratingAvg: number; ratingCount: number;
  distanceKm: number; etaMins: number;
  minOrderPaise: number; deliveryFeePaise: number;
  isOpen: boolean; servesYou: boolean;
  productCount?: number;
  offer: { code: string; discountType: string; discountValue: number } | null;
};

/**
 * A shop, as a card you can judge in one glance: is it open, how far, how
 * long, and what does it cost to get here. Every one of those is a figure, so
 * every one of them is mono and lines up with its neighbours across the grid.
 */
export function StoreCard({ store }: { store: StoreCardData }) {
  const banner = imageUrl(store.bannerKey, 480);
  const logo = imageUrl(store.logoKey, 96);

  return (
    <Link
      href={`/store/${store.slug}`}
      className="card spatial group relative block overflow-hidden"
      aria-label={`${store.name}, ${store.category.name}, ${formatDistance(store.distanceKm)} away`}
    >
      <div className="relative aspect-[16/10] overflow-hidden" style={{ background: "var(--paper-sunken)" }}>
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={banner}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
          />
        ) : (
          // No banner uploaded: a tinted field with the category mark, which
          // beats a grey rectangle and keeps the grid rhythm intact.
          <div
            className="grid h-full place-items-center text-4xl transition-transform duration-700 group-hover:scale-110"
            style={{
              background:
                "radial-gradient(120% 100% at 50% 0%, var(--signal-wash), var(--paper-sunken))",
            }}
            aria-hidden
          >
            {store.category.icon ?? "🏪"}
          </div>
        )}

        {/* Scrim only under the badges, so the image stays clean elsewhere. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-20"
          style={{ background: "linear-gradient(180deg, rgb(0 0 0 / 0.28), transparent)" }}
          aria-hidden
        />

        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {store.offer && store.isOpen && (
            <span className="badge badge-offer" style={{ background: "var(--paper-raised)" }}>
              {store.offer.discountType === "PERCENTAGE"
                ? `${store.offer.discountValue}% off`
                : `${formatPaise(store.offer.discountValue)} off`}
            </span>
          )}
          {store.isOpen ? (
            <span className="badge badge-open" style={{ background: "var(--paper-raised)" }}>Open</span>
          ) : (
            <span className="badge badge-closed" style={{ background: "var(--paper-raised)" }}>Opens later</span>
          )}
        </div>

        {store.ratingCount > 0 && (
          <span
            className="badge absolute right-2.5 top-2.5 gap-1"
            style={{ background: "var(--paper-raised)", color: "var(--fresh)" }}
          >
            <Star size={11} fill="currentColor" />
            <span className="num">{store.ratingAvg.toFixed(1)}</span>
            <span style={{ color: "var(--ink-faint)" }} className="num font-normal">
              ({store.ratingCount})
            </span>
          </span>
        )}

        {!store.isOpen && (
          <div
            className="absolute inset-0"
            style={{ background: "color-mix(in srgb, var(--paper) 42%, transparent)" }}
            aria-hidden
          />
        )}
      </div>

      <div className="flex items-start gap-3 p-3.5">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            className="h-10 w-10 shrink-0 rounded-[10px] object-cover"
            style={{ boxShadow: "var(--elev-2)" }}
          />
        ) : (
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-lg"
            style={{ background: "var(--paper-sunken)", boxShadow: "var(--elev-1)" }}
            aria-hidden
          >
            {store.category.icon ?? "🏪"}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[0.9375rem] font-semibold leading-tight">{store.name}</h3>
          <p className="mt-0.5 truncate text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
            {store.category.name}
            {store.productCount ? (
              <>
                {" · "}
                <span className="num">{store.productCount}</span>{" "}
                {store.productCount === 1 ? "item" : "items"}
              </>
            ) : null}
          </p>
        </div>
      </div>

      {/* The figures row, divided off so it reads as data rather than prose. */}
      <div
        className="grid grid-cols-3 divide-x border-t text-center"
        style={{ borderColor: "var(--line)", background: "var(--paper-sunken)" }}
      >
        <Figure icon={<MapPin size={12} />} value={formatDistance(store.distanceKm)} />
        <Figure icon={<Clock size={12} />} value={`${store.etaMins} min`} />
        <Figure
          icon={<Bike size={12} />}
          value={store.deliveryFeePaise === 0 ? "Free" : formatPaise(store.deliveryFeePaise)}
          accent={store.deliveryFeePaise === 0}
        />
      </div>

      {!store.servesYou && (
        <p
          className="px-3.5 py-2 text-center text-[0.75rem]"
          style={{ background: "var(--amber-wash)", color: "var(--amber)" }}
        >
          Outside their delivery range — pickup only
        </p>
      )}
    </Link>
  );
}

function Figure({
  icon, value, accent = false,
}: {
  icon: React.ReactNode; value: string; accent?: boolean;
}) {
  return (
    <span
      className="flex items-center justify-center gap-1.5 py-2.5 text-[0.8125rem]"
      style={{ color: accent ? "var(--fresh)" : "var(--ink-muted)" }}
    >
      <span aria-hidden style={{ color: "var(--ink-faint)" }}>{icon}</span>
      <span className="num font-medium">{value}</span>
    </span>
  );
}

export function StoreCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-[16/10]" />
      <div className="flex gap-3 p-3.5">
        <div className="skeleton h-10 w-10 rounded-[10px]" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-4 w-3/5" />
          <div className="skeleton h-3 w-2/5" />
        </div>
      </div>
      <div className="skeleton h-10 w-full" />
    </div>
  );
}
