"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Minus, Plus } from "lucide-react";
import { useRipple } from "@/components/ui/Ripple";
import { cn } from "@/lib/utils/cn";

type Status = "idle" | "busy" | "done" | "error";

/**
 * The one control that puts something in a basket.
 *
 * It never decides whether the item is available — it asks, and renders what
 * the server said. Stock, shop status and sign-in are all judged server-side;
 * this only shows the answer, because a client-side guess would be a second
 * source of truth that drifts.
 *
 * The three states are stacked in one grid cell and cross-faded, so the button
 * never changes width as it moves between them — a control that resizes under
 * the cursor is how you get a double-click on the wrong thing.
 */
export function AddToCart({
  productId,
  variantId = null,
  disabled = false,
  size = "default",
  label = "Add",
  className,
}: {
  productId: string;
  variantId?: string | null;
  disabled?: boolean;
  size?: "default" | "sm" | "lg";
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const ripple = useRipple<HTMLButtonElement>();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const add = async () => {
    setStatus("busy");
    setMessage(null);

    const response = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, variantId, quantity: 1 }),
    });

    if (response.status === 401) {
      router.push(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setStatus("error");
      setMessage(body?.error?.message ?? "That didn't work. Try again.");
      setTimeout(() => setStatus("idle"), 2600);
      return;
    }

    setStatus("done");
    // Refresh so the header count and any basket on screen catch up.
    startTransition(() => router.refresh());
    setTimeout(() => setStatus("idle"), 1600);
  };

  const state = (want: Status) =>
    status === want ? "in" : want === "done" ? "waiting" : "out";

  // Card-sized buttons share a 164px row with a price and an MRP.
  const compact = size === "sm";

  const spokenLabel =
    status === "busy" ? "Adding to basket"
    : status === "done" ? "Added to basket"
    : label;

  return (
    <div className={cn("flex flex-col items-stretch", className)}>
      <button
        type="button"
        onClick={add}
        disabled={disabled || status === "busy"}
        {...ripple}
        className={cn(
          "btn press",
          ripple.className,
          status === "done" ? "btn-secondary" : "btn-primary sheen",
          size === "sm" && "btn-sm",
          size === "lg" && "btn-lg",
        )}
        style={
          status === "done"
            ? { color: "var(--fresh)", borderColor: "var(--fresh)" }
            : undefined
        }
        aria-label={spokenLabel}
        aria-live="polite"
      >
        {/* The three states are stacked in one grid cell, so the widest one
            sizes the button — at "sm" that made every card button as wide as
            "In basket" and squeezed the price and MRP beside it out of view.
            Compact buttons therefore confirm with the tick alone; the word is
            still announced through aria-label. */}
        <span className="swap">
          <span data-state={state("idle")} aria-hidden={status !== "idle"}>
            <Plus size={compact ? 14 : 15} />
            {label}
          </span>
          <span data-state={state("busy")} aria-hidden={status !== "busy"}>
            <Loader2 size={compact ? 14 : 15} className="animate-spin" />
            {compact ? "" : "Adding"}
          </span>
          <span data-state={state("done")} aria-hidden={status !== "done"}>
            <Check size={compact ? 14 : 15} />
            {compact ? "" : "In basket"}
          </span>
        </span>
      </button>

      {message && <span className="field-error text-center" role="alert">{message}</span>}
    </div>
  );
}

/**
 * Quantity control for a line already in the basket. Zero removes the line,
 * which is what the cart API does with a quantity of 0 — no separate delete.
 */
export function QuantityStepper({
  itemId,
  quantity,
  max,
}: {
  itemId: string;
  quantity: number;
  max: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(quantity);
  const [bump, setBump] = useState(0);

  const set = async (next: number) => {
    if (next === value || busy) return;
    setBusy(true);
    // Optimistic: the figure moves now, and is corrected by the refresh below
    // if the server disagrees about what's on the shelf.
    setValue(next);
    setBump((b) => b + 1);

    const response = await fetch(`/api/cart/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: next }),
    });

    if (!response.ok) setValue(quantity);
    setBusy(false);
    router.refresh();
  };

  return (
    <div
      className="flex items-center gap-0.5 rounded-[var(--radius)] border p-0.5"
      style={{ borderColor: "var(--line-strong)", background: "var(--paper-raised)" }}
    >
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-icon press"
        onClick={() => set(value - 1)}
        disabled={busy}
        aria-label={value === 1 ? "Remove from basket" : "Reduce quantity"}
      >
        <Minus size={14} />
      </button>

      {/* Keyed on the change count so the animation replays every time. */}
      <span key={bump} className="num tick w-7 text-center text-sm font-semibold" aria-live="polite">
        {value}
      </span>

      <button
        type="button"
        className="btn btn-ghost btn-sm btn-icon press"
        onClick={() => set(value + 1)}
        disabled={busy || value >= max}
        aria-label="Increase quantity"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
