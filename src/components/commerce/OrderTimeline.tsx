import { timelineFor, label, type OrderStatus, type Fulfilment } from "@/lib/orders/state-machine";

/**
 * The order's progress as a filled rail. Cancelled and refunded orders don't
 * get a rail — they get a plain statement of what happened, because dressing
 * a cancellation up as progress is a lie.
 */
export function OrderTimeline({
  status,
  fulfilment,
  events,
}: {
  status: OrderStatus;
  fulfilment: Fulfilment;
  events: { to: OrderStatus; createdAt: Date; note: string | null }[];
}) {
  if (status === "CANCELLED" || status === "REFUNDED" || status === "FAILED") {
    const event = events.findLast((e) => e.to === status);
    return (
      <div
        className="rounded-[var(--radius)] p-4"
        style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
      >
        <p className="text-sm font-semibold">This order was {label(status)}.</p>
        {event?.note && <p className="mt-1 text-sm">{event.note}</p>}
        {status === "REFUNDED" && (
          <p className="mt-1 text-sm">Your refund reaches your account in 5–7 working days.</p>
        )}
      </div>
    );
  }

  const steps = timelineFor(fulfilment);
  const currentIndex = steps.indexOf(status);
  const reachedAt = (s: OrderStatus) => events.find((e) => e.to === s)?.createdAt ?? null;

  return (
    <div className="timeline">
      <div
        className="timeline-fill"
        style={{ height: `${Math.max(currentIndex, 0) * 2.75}rem` }}
        aria-hidden
      />
      <ol>
        {steps.map((step, i) => {
          const state = i < currentIndex ? "done" : i === currentIndex ? "current" : "todo";
          const at = reachedAt(step);
          return (
            <li key={step} className="timeline-step" data-state={state}>
              <p
                className="text-sm font-medium capitalize"
                style={{ color: state === "todo" ? "var(--ink-faint)" : "var(--ink)" }}
              >
                {stepLabel(step, fulfilment)}
              </p>
              {at && (
                <time className="num text-xs" dateTime={new Date(at).toISOString()} style={{ color: "var(--ink-faint)" }}>
                  {new Date(at).toLocaleString("en-IN", {
                    day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                  })}
                </time>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function stepLabel(status: OrderStatus, fulfilment: Fulfilment): string {
  const map: Partial<Record<OrderStatus, string>> = {
    PENDING: "Order placed",
    CONFIRMED: "Shop confirmed",
    PROCESSING: "Being packed",
    READY_FOR_PICKUP: "Ready to collect",
    OUT_FOR_DELIVERY: "Out for delivery",
    DELIVERED: fulfilment === "PICKUP" ? "Collected" : "Delivered",
  };
  return map[status] ?? status;
}
