"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { label as statusLabel, type OrderStatus } from "@/lib/orders/state-machine";

/**
 * Moves an order to its next state.
 *
 * The list of moves is computed on the server by the same state machine that
 * will judge the request, so this renders buttons that are already known to be
 * legal for this actor. The server checks again anyway — this is the UI hiding
 * what you can't do, not the thing that stops you.
 */
export function OrderActions({
  orderId,
  moves,
  compact = false,
}: {
  orderId: string;
  moves: OrderStatus[];
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (moves.length === 0) return null;

  const advance = async (to: OrderStatus) => {
    // Cancelling is the one move that cannot be walked back.
    if (to === "CANCELLED" && !confirm("Cancel this order? Reserved stock goes back on the shelf.")) {
      return;
    }

    setBusy(to);
    setError(null);

    const response = await fetch(`/api/orders/${orderId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // `reason` is optional but not nullable — an explicit null is a 422.
      body: JSON.stringify(
        to === "CANCELLED" ? { to, reason: "Cancelled from the app" } : { to },
      ),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setError(body?.error?.message ?? "That move was refused.");
      setBusy(null);
      return;
    }

    setBusy(null);
    router.refresh();
  };

  return (
    <div className={compact ? "flex flex-wrap gap-1.5" : "space-y-2"}>
      <div className={compact ? "flex flex-wrap gap-1.5" : "flex flex-wrap gap-2"}>
        {moves.map((move, index) => {
          const destructive = move === "CANCELLED" || move === "REFUNDED";
          return (
            <button
              key={move}
              type="button"
              onClick={() => advance(move)}
              disabled={busy !== null}
              className={[
                "btn press",
                compact ? "btn-sm" : "",
                destructive ? "btn-secondary" : index === 0 ? "btn-primary" : "btn-secondary",
                compact ? "" : "flex-1",
              ].join(" ")}
              style={destructive ? { color: "var(--alert)" } : undefined}
            >
              {busy === move && <Loader2 size={14} className="animate-spin" />}
              {moveLabel(move)}
            </button>
          );
        })}
      </div>

      {error && (
        <p className="field-error" role="alert">{error}</p>
      )}
    </div>
  );
}

/** Buttons are verbs; the state machine's nouns don't read as actions. */
function moveLabel(status: OrderStatus): string {
  const verbs: Partial<Record<OrderStatus, string>> = {
    CONFIRMED: "Accept order",
    PROCESSING: "Start packing",
    READY_FOR_PICKUP: "Mark ready",
    OUT_FOR_DELIVERY: "Send out",
    DELIVERED: "Mark delivered",
    CANCELLED: "Cancel",
    REFUNDED: "Refund",
  };
  return verbs[status] ?? statusLabel(status);
}
