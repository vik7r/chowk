import { formatPaise } from "@/lib/pricing/cart-pricing";

type Day = { date: string; revenuePaise: number; orders: number };

/**
 * Takings over the last fortnight, drawn as plain divs.
 *
 * A charting library for fourteen bars would ship more JavaScript than the
 * rest of the page — and this renders on the server, so it costs the client
 * nothing at all. Bars carry a title so the exact figure is one hover away.
 */
export function RevenueChart({ days }: { days: Day[] }) {
  const peak = Math.max(...days.map((d) => d.revenuePaise), 1);
  const total = days.reduce((sum, d) => sum + d.revenuePaise, 0);
  const busiest = days.reduce((best, d) => (d.revenuePaise > best.revenuePaise ? d : best), days[0]!);

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow">Last {days.length} days</span>
          <h2 className="mt-1 text-[1.0625rem]">Takings</h2>
        </div>
        <div className="text-right">
          <p className="num text-xl font-semibold">{formatPaise(total)}</p>
          <p className="text-xs" style={{ color: "var(--ink-faint)" }}>
            Best day {formatPaise(busiest.revenuePaise)}
          </p>
        </div>
      </div>

      {/* items-stretch, not items-end: the columns have to fill the 160px for
          the bars' percentage heights to resolve against anything at all.
          min-w-0 on the columns: a flex item defaults to min-width:auto, so
          fourteen of them refuse to shrink below their date labels and force
          the whole card — and the grid column holding it — past the width of
          a phone. */}
      <div className="mt-6 flex h-40 items-stretch gap-1 sm:gap-1.5">
        {days.map((day) => {
          const height = Math.max((day.revenuePaise / peak) * 100, 2);
          const empty = day.revenuePaise === 0;
          return (
            <div key={day.date} className="group flex min-w-0 flex-1 flex-col items-center gap-2">
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t-[5px] transition-all duration-500"
                  style={{
                    height: `${height}%`,
                    background: empty
                      ? "var(--paper-deep)"
                      : "linear-gradient(180deg, var(--signal), color-mix(in srgb, var(--signal) 55%, transparent))",
                  }}
                  title={`${new Date(day.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} — ${formatPaise(day.revenuePaise)} across ${day.orders} orders`}
                />
              </div>
              <span
                className="num overflow-hidden text-[0.625rem] leading-none"
                style={{ color: "var(--ink-faint)" }}
              >
                {new Date(day.date).getDate()}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
