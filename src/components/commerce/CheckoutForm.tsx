"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote, Bike, CreditCard, Loader2, MapPin, ShieldCheck, ShoppingBag, Smartphone, Tag, X,
} from "lucide-react";
import { formatPaise, type CartPricing } from "@/lib/pricing/cart-pricing";
import { Docket } from "@/components/commerce/Docket";
import { cn } from "@/lib/utils/cn";

type Address = {
  id: string; label: string; recipient: string; phone: string;
  line1: string; line2: string | null; city: string; pincode: string;
  isDefault: boolean;
};

type Store = {
  id: string; name: string; slug: string;
  offersDelivery: boolean; offersPickup: boolean;
  minOrderPaise: number; prepTimeMins: number;
};

const PAYMENT_METHODS = [
  { value: "UPI", label: "UPI", icon: Smartphone, note: "Google Pay, PhonePe, Paytm" },
  { value: "CARD", label: "Card", icon: CreditCard, note: "Credit or debit" },
  { value: "COD", label: "Cash", icon: Banknote, note: "Pay on delivery" },
] as const;

/**
 * The checkout form.
 *
 * The total shown here is the one the server just computed, and it is sent
 * back with the order as `expectedTotalPaise`. If anything moved in between,
 * the server rejects with PRICE_CHANGED and we show the new figure rather
 * than quietly charging a different amount — the client proposes, it never
 * decides.
 */
export function CheckoutForm({
  store,
  pricing,
  addresses,
  itemCount,
}: {
  store: Store;
  pricing: CartPricing;
  addresses: Address[];
  itemCount: number;
}) {
  const router = useRouter();

  const [fulfilment, setFulfilment] = useState<"DELIVERY" | "PICKUP">(
    store.offersDelivery ? "DELIVERY" : "PICKUP",
  );
  const [addressId, setAddressId] = useState<string | null>(
    addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? null,
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pickup drops the delivery fee, so the figure on the button has to follow.
  const shown = useMemo<CartPricing>(() => {
    if (fulfilment === "DELIVERY") return pricing;
    return {
      ...pricing,
      deliveryFeePaise: 0,
      totalPaise: pricing.totalPaise - pricing.deliveryFeePaise,
    };
  }, [fulfilment, pricing]);

  const needsAddress = fulfilment === "DELIVERY" && !addressId;

  const placeOrder = async () => {
    setBusy(true);
    setError(null);

    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: store.id,
        fulfilment,
        addressId: fulfilment === "PICKUP" ? null : addressId,
        couponCode: appliedCode,
        instructions: instructions.trim() || null,
        paymentMethod,
        expectedTotalPaise: shown.totalPaise,
      }),
    });

    const body = await response.json().catch(() => null);

    if (!response.ok) {
      setBusy(false);
      setError(body?.error?.message ?? "We couldn't place that order. Try again.");
      // The total moved under us — reload so the docket shows the new figure.
      if (body?.error?.code === "PRICE_CHANGED") {
        setTimeout(() => router.refresh(), 1800);
      }
      return;
    }

    router.replace(`/orders/${body.data.orderId}?placed=1`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_21rem]">
      <div className="space-y-5">
        {/* ------------------------------------------------------ fulfilment */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">How do you want it?</h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Choice
              active={fulfilment === "DELIVERY"}
              disabled={!store.offersDelivery}
              onClick={() => setFulfilment("DELIVERY")}
              icon={<Bike size={17} />}
              title="Deliver to me"
              note={
                pricing.deliveryFeePaise === 0
                  ? "Free delivery"
                  : `${formatPaise(pricing.deliveryFeePaise)} delivery`
              }
            />
            <Choice
              active={fulfilment === "PICKUP"}
              disabled={!store.offersPickup}
              onClick={() => setFulfilment("PICKUP")}
              icon={<ShoppingBag size={17} />}
              title="I'll collect it"
              note={`Ready in ~${store.prepTimeMins} min · no fee`}
            />
          </div>
        </section>

        {/* --------------------------------------------------------- address */}
        {fulfilment === "DELIVERY" && (
          <section className="card p-5">
            <h2 className="text-[1.0625rem]">Where to?</h2>

            {addresses.length === 0 ? (
              <p className="mt-3 rounded-[var(--radius)] p-3.5 text-sm"
                 style={{ background: "var(--amber-wash)", color: "var(--amber)" }}>
                You have no saved address yet. Choose pickup, or add an address from your
                account page and come back.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {addresses.map((address) => (
                  <button
                    key={address.id}
                    type="button"
                    onClick={() => setAddressId(address.id)}
                    className="flex w-full items-start gap-3 rounded-[var(--radius)] border p-3.5 text-left transition-all"
                    style={{
                      borderColor: addressId === address.id ? "var(--signal)" : "var(--line-strong)",
                      background: addressId === address.id ? "var(--signal-wash)" : "var(--paper-raised)",
                      boxShadow: addressId === address.id ? "0 0 0 3px var(--signal-ring)" : undefined,
                    }}
                  >
                    <MapPin
                      size={16}
                      className="mt-0.5 shrink-0"
                      style={{ color: addressId === address.id ? "var(--signal)" : "var(--ink-faint)" }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{address.recipient}</span>
                        <span className="badge badge-neutral">{address.label}</span>
                        {address.isDefault && <span className="badge badge-offer">Default</span>}
                      </span>
                      <span className="mt-0.5 block text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                        {address.line1}{address.line2 ? `, ${address.line2}` : ""}, {address.city}{" "}
                        <span className="num">{address.pincode}</span>
                      </span>
                      <span className="num mt-0.5 block text-xs" style={{ color: "var(--ink-faint)" }}>
                        {address.phone}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <label className="label mt-4">Instructions for the rider (optional)</label>
            <textarea
              className="textarea"
              rows={2}
              maxLength={300}
              placeholder="Gate code, landmark, which floor…"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </section>
        )}

        {/* --------------------------------------------------------- payment */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">How are you paying?</h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PAYMENT_METHODS.map((method) => (
              <Choice
                key={method.value}
                active={paymentMethod === method.value}
                onClick={() => setPaymentMethod(method.value)}
                icon={<method.icon size={17} />}
                title={method.label}
                note={method.note}
              />
            ))}
          </div>

          <p className="mt-4 flex items-start gap-2 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
            <ShieldCheck size={15} className="mt-0.5 shrink-0" style={{ color: "var(--fresh)" }} />
            Payment is confirmed by a signed webhook from the provider, never by this browser.
            Your order exists and your stock is held the moment you place it.
          </p>
        </section>

        {/* ---------------------------------------------------------- coupon */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">Have a code?</h2>

          {appliedCode ? (
            <div className="mt-4 flex items-center gap-2.5 rounded-[var(--radius)] p-3"
                 style={{ background: "var(--fresh-wash)", color: "var(--fresh)" }}>
              <Tag size={15} />
              <span className="num text-sm font-semibold">{appliedCode}</span>
              <span className="text-[0.8125rem]">will be validated when you place the order</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-icon ml-auto"
                onClick={() => { setAppliedCode(null); setCouponCode(""); }}
                aria-label="Remove code"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="mt-4 flex gap-2">
              <input
                className="input num uppercase"
                placeholder="CHOWK50"
                maxLength={32}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              />
              <button
                type="button"
                className="btn btn-secondary shrink-0"
                disabled={!couponCode.trim()}
                onClick={() => setAppliedCode(couponCode.trim())}
              >
                Apply
              </button>
            </div>
          )}

          <p className="mt-2.5 text-[0.8125rem]" style={{ color: "var(--ink-faint)" }}>
            We send the code, never a discount. The shop's own rules decide what it's worth.
          </p>
        </section>
      </div>

      {/* ----------------------------------------------------------- summary */}
      <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
        <Docket
          pricing={shown}
          fulfilment={fulfilment}
          couponCode={appliedCode}
          heading={`${store.name} · ${itemCount} items`}
        />

        <div className="mt-6">
          <button
            type="button"
            className="btn btn-primary btn-lg press sheen w-full"
            disabled={busy || needsAddress}
            onClick={placeOrder}
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "Placing order…" : `Place order · ${formatPaise(shown.totalPaise)}`}
          </button>

          {needsAddress && (
            <p className="field-error text-center">Choose a delivery address, or switch to pickup.</p>
          )}

          {error && (
            <p
              className="mt-3 rounded-[var(--radius)] p-3 text-center text-[0.8125rem]"
              style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
              role="alert"
            >
              {error}
            </p>
          )}

          <p className="mt-3 text-center text-xs" style={{ color: "var(--ink-faint)" }}>
            Placing this order reserves the stock immediately.
          </p>
        </div>
      </div>
    </div>
  );
}

function Choice({
  active, disabled = false, onClick, icon, title, note,
}: {
  active: boolean; disabled?: boolean; onClick: () => void;
  icon: React.ReactNode; title: string; note: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-3 rounded-[var(--radius)] border p-3.5 text-left transition-all",
        disabled && "cursor-not-allowed opacity-45",
      )}
      style={{
        borderColor: active ? "var(--signal)" : "var(--line-strong)",
        background: active ? "var(--signal-wash)" : "var(--paper-raised)",
        boxShadow: active ? "0 0 0 3px var(--signal-ring)" : undefined,
      }}
    >
      <span style={{ color: active ? "var(--signal)" : "var(--ink-faint)" }} aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs" style={{ color: "var(--ink-muted)" }}>{note}</span>
      </span>
    </button>
  );
}
