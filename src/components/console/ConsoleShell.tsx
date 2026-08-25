import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Store as StoreIcon } from "lucide-react";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";

/**
 * The frame both consoles share: a sticky glass sidebar of navigation and a
 * content column. Console chrome is deliberately quieter than the storefront's
 * — this is a working screen, not a shop window.
 */
export function ConsoleShell({
  title,
  subtitle,
  badge,
  nav,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  badge?: ReactNode;
  nav: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <div className="mx-auto flex max-w-shell gap-8 px-4 py-6 sm:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-6 space-y-5">
            <Link href="/" className="flex items-center gap-2">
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

            <nav className="glass rounded-[var(--radius-lg)] p-2">{nav}</nav>

            <div className="glass rounded-[var(--radius-lg)] p-2">
              <Link href="/" className="side-link">
                <ArrowLeft size={15} /> Back to the shop
              </Link>
            </div>
          </div>
        </aside>

        <main id="main" className="min-w-0 flex-1">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-[1.75rem] leading-tight">{title}</h1>
                {badge}
              </div>
              <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>{subtitle}</p>
            </div>

            <div className="flex items-center gap-2">
              {actions}
              <ThemeToggle />
            </div>
          </header>

          {/* Sidebar collapses on small screens; the nav has to go somewhere. */}
          <nav className="scroll-x mt-5 lg:hidden">{nav}</nav>

          <div className="mt-7">{children}</div>
        </main>
      </div>
    </div>
  );
}
