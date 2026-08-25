"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Minus, Plus } from "lucide-react";

/**
 * Inline restock, straight from the catalogue row.
 *
 * Restocking is the most repeated job a shopkeeper does, so it should not cost
 * a page load. The quick buttons cover the common case; the field handles a
 * delivery of forty. Negative numbers write off damage — the server refuses
 * anything that would take stock below what open orders have reserved.
 */
export function StockControl({
  productId,
  onHand,
  reserved,
}: {
  productId: string;
  onHand: number;
  reserved: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adjust = async (delta: number) => {
    if (delta === 0 || busy) return;
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/products/${productId}/stock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        delta,
        reason: delta > 0 ? "RESTOCK" : "MANUAL_ADJUSTMENT",
      }),
    });

    setBusy(false);

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setError(body?.error?.message ?? "That adjustment was refused.");
      return;
    }

    setDone(true);
    setTimeout(() => setDone(false), 1400);
    setOpen(false);
    router.refresh();
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        {open ? (
          <>
            <button
              type="button" className="btn btn-secondary btn-sm btn-icon"
              onClick={() => adjust(-Math.abs(Number(amount) || 0))}
              disabled={busy}
              aria-label="Remove stock"
            >
              <Minus size={13} />
            </button>
            <input
              className="input num h-8 w-16 px-2 text-center text-sm"
              type="number" min="1" step="1" value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Units to add or remove"
            />
            <button
              type="button" className="btn btn-primary btn-sm btn-icon press"
              onClick={() => adjust(Math.abs(Number(amount) || 0))}
              disabled={busy}
              aria-label="Add stock"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Done
            </button>
          </>
        ) : (
          <>
            <button
              type="button" className="btn btn-secondary btn-sm press"
              onClick={() => adjust(10)}
              disabled={busy}
              title="Add ten units"
            >
              {busy ? <Loader2 size={13} className="animate-spin" />
                : done ? <Check size={13} style={{ color: "var(--fresh)" }} />
                : <Plus size={13} />}
              10
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
              Adjust
            </button>
          </>
        )}
      </div>

      {reserved > 0 && !error && (
        <span className="num text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
          {reserved} committed to open orders
        </span>
      )}

      {error && (
        <span className="text-[0.6875rem]" style={{ color: "var(--alert)" }} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Publish / hide, for taking a line off the shelf without deleting history. */
export function VisibilityToggle({
  productId,
  isActive,
}: {
  productId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    await fetch(`/api/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !isActive }),
    });
    setBusy(false);
    router.refresh();
  };

  return (
    <button
      type="button"
      className={`badge ${isActive ? "badge-open" : "badge-neutral"}`}
      onClick={toggle}
      disabled={busy}
      title={isActive ? "Hide from the shop" : "Put back on the shelf"}
    >
      {busy ? "…" : isActive ? "Live" : "Hidden"}
    </button>
  );
}
