import { Money } from "@/components/ui/Money";
import type { CartPricing } from "@/lib/pricing/cart-pricing";

/**
 * The order summary, rendered as a receipt. Same component in the basket, at
 * checkout, and on the order page — the customer sees one object throughout,
 * and the figures on it are always the ones the server computed.
 */
export function Docket({
  pricing,
  fulfilment,
  couponCode,
  heading = "Summary",
}: {
  pricing: Pick<
    CartPricing,
    "subtotalPaise" | "discountPaise" | "deliveryFeePaise" | "platformFeePaise" | "taxPaise" | "totalPaise"
  >;
  fulfilment: "DELIVERY" | "PICKUP";
  couponCode?: string | null;
  heading?: string;
}) {
  return (
    <div className="docket pt-4 pb-2">
      <div className="px-[1.1rem] pb-2">
        <span className="eyebrow">{heading}</span>
      </div>

      <div className="docket-row">
        <span>Items</span>
        <Money paise={pricing.subtotalPaise} />
      </div>

      {pricing.discountPaise > 0 && (
        <div className="docket-row docket-row--credit">
          <span>{couponCode ? `Code ${couponCode}` : "Discount"}</span>
          <span className="num">−{formatShort(pricing.discountPaise)}</span>
        </div>
      )}

      {fulfilment === "DELIVERY" && (
        <div className="docket-row">
          <span>Delivery</span>
          {pricing.deliveryFeePaise === 0 ? (
            <span className="num" style={{ color: "var(--fresh)" }}>Free</span>
          ) : (
            <Money paise={pricing.deliveryFeePaise} />
          )}
        </div>
      )}

      {pricing.taxPaise > 0 && (
        <div className="docket-row">
          <span>GST</span>
          <Money paise={pricing.taxPaise} />
        </div>
      )}

      {pricing.platformFeePaise > 0 && (
        <div className="docket-row">
          <span>Platform fee</span>
          <Money paise={pricing.platformFeePaise} />
        </div>
      )}

      <div className="docket-row docket-row--total">
        <span>{fulfilment === "PICKUP" ? "Pay at shop" : "Total"}</span>
        <Money paise={pricing.totalPaise} className="font-semibold" />
      </div>
    </div>
  );
}

function formatShort(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
}
