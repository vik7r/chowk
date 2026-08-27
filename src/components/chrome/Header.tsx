import Link from "next/link";
import { ShoppingBag, Store as StoreIcon } from "lucide-react";
import { getActor } from "@/lib/auth/context";
import { cartItemCount } from "@/server/services/cart";
import { currentLocation } from "@/lib/location/current";
import { AccountMenu } from "@/components/chrome/AccountMenu";
import { LocationPicker } from "@/components/chrome/LocationPicker";
import { SearchBar } from "@/components/chrome/SearchBar";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { NavLink } from "@/components/chrome/NavLink";

/**
 * The one piece of chrome on every customer page: a glass rail that stays put
 * while the content scrolls under it. Location, search and basket live here
 * because all three are needed on every screen, not just the home page.
 */
export async function Header() {
  const actor = await getActor();
  const [location, itemCount] = await Promise.all([
    currentLocation(),
    actor ? cartItemCount(actor.id) : Promise.resolve(0),
  ]);

  return (
    <header
      className="glass sticky top-0 z-30 rounded-none border-x-0 border-t-0"
      style={{ height: "var(--header-h)" }}
    >
      <div className="mx-auto flex h-full max-w-shell items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Chowk, home">
          <span
            className="grid h-8 w-8 place-items-center rounded-[10px] text-white"
            style={{
              background: "linear-gradient(135deg, var(--signal), var(--violet))",
              boxShadow: "var(--glow-signal)",
            }}
          >
            <StoreIcon size={17} />
          </span>
          {/* The wordmark is the first thing to go on a narrow screen. At 375px
              the row needs about 10px it doesn't have, and the mark alone still
              identifies the site — whereas a squashed control does not. */}
          <span className="hidden font-display text-lg font-semibold tracking-tight sm:inline">
            Chowk
          </span>
        </Link>

        <nav className="ml-2 hidden items-center gap-5 lg:flex">
          <NavLink href="/">Discover</NavLink>
          <NavLink href="/search">Search</NavLink>
          <NavLink href="/orders">Orders</NavLink>
        </nav>

        <SearchBar className="mx-auto hidden w-full max-w-md md:block" />

        <div className="ml-auto flex min-w-0 shrink items-center gap-0.5 sm:gap-1 md:ml-0 md:shrink-0">
          {/* Kept on small screens too: every distance and ETA on the site is
              computed from this pin, so it must stay reachable. The label
              truncates rather than the control disappearing. */}
          <LocationPicker current={location} />

          {/* shrink-0 on the rest: without it the flex row compresses the icon
              buttons instead of the label that is designed to truncate, and a
              34px control collapses to a 16px tap target. */}
          <div className="shrink-0">
            <ThemeToggle />
          </div>

          <Link
            href="/cart"
            className="btn btn-ghost btn-sm relative shrink-0 gap-1.5"
            aria-label={`Basket, ${itemCount} item${itemCount === 1 ? "" : "s"}`}
          >
            <ShoppingBag size={17} />
            {itemCount > 0 && (
              <span
                className="num grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full px-1 text-[0.6875rem] font-semibold text-white"
                style={{ background: "var(--signal)" }}
              >
                {itemCount}
              </span>
            )}
          </Link>

          {actor ? (
            <div className="shrink-0">
              <AccountMenu actor={actor} />
            </div>
          ) : (
            <Link href="/sign-in" className="btn btn-primary btn-sm ml-0.5 shrink-0 sm:ml-1">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
