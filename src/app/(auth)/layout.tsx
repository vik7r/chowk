import Link from "next/link";
import { PackageCheck, Receipt, ShieldCheck, Store as StoreIcon } from "lucide-react";

/**
 * A split screen: the form on the left, and on the right the reasons someone
 * would fill it in. The panel is not decoration — an auth page with a form and
 * nothing else is the emptiest screen in any product.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="flex w-fit items-center gap-2">
          <span
            className="grid h-8 w-8 place-items-center rounded-[10px] text-white"
            style={{
              background: "linear-gradient(135deg, var(--signal), var(--violet))",
              boxShadow: "var(--glow-signal)",
            }}
          >
            <StoreIcon size={17} />
          </span>
          <span className="font-display text-lg font-semibold">Chowk</span>
        </Link>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>

        <p className="text-center text-xs" style={{ color: "var(--ink-faint)" }}>
          By continuing you agree to be a good neighbour.
        </p>
      </div>

      <aside className="relative hidden overflow-hidden lg:block">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(90% 80% at 20% 10%, var(--signal-wash), transparent 60%), radial-gradient(70% 70% at 90% 80%, var(--fresh-wash), transparent 55%), var(--paper-sunken)",
          }}
          aria-hidden
        />

        <div className="relative flex h-full flex-col justify-center gap-8 px-14">
          <div>
            <span className="eyebrow">Why Chowk</span>
            <h2 className="mt-2.5 max-w-md text-[2.25rem] leading-[1.1]">
              The counter down the road, with the tooling of a warehouse.
            </h2>
          </div>

          <ul className="space-y-3">
            {[
              {
                icon: <PackageCheck size={17} />,
                title: "Stock that is really there",
                body: "Ordering reserves your items instantly. Two people cannot buy the last one.",
              },
              {
                icon: <Receipt size={17} />,
                title: "The price you were shown",
                body: "Every total is recomputed server-side before it is charged.",
              },
              {
                icon: <ShieldCheck size={17} />,
                title: "Your account, your orders",
                body: "Row-level checks mean an id in a URL reveals nothing that isn't yours.",
              },
            ].map((item) => (
              <li key={item.title} className="glass flex items-start gap-3.5 rounded-[var(--radius-lg)] p-4">
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius)]"
                  style={{ background: "var(--signal-wash)", color: "var(--signal)" }}
                  aria-hidden
                >
                  {item.icon}
                </span>
                <span>
                  <span className="block text-[0.9375rem] font-semibold">{item.title}</span>
                  <span className="mt-0.5 block text-[0.8125rem] leading-relaxed"
                        style={{ color: "var(--ink-muted)" }}>
                    {item.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="glass rounded-[var(--radius-lg)] p-5">
            <span className="eyebrow">Try the demo</span>
            <p className="mt-2 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
              Seeded accounts, all with the password{" "}
              <span className="num font-semibold" style={{ color: "var(--ink)" }}>ChowkDemo123</span>
            </p>
            <ul className="num mt-3 grid gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              <li>anjali@chowk.local — customer with history</li>
              <li>kamat@chowk.local — retailer with a queue</li>
              <li>admin@chowk.local — admin console</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
