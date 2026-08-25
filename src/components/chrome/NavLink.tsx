"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** A nav item that knows whether it is the page you're on. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  // "/" would otherwise match every route; everything else matches its subtree.
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <Link href={href} className="nav-link" data-active={active ? "true" : undefined}>
      {children}
    </Link>
  );
}

/** The same idea for the console sidebars, where the row is the whole target. */
export function SideLink({
  href,
  icon,
  children,
  exact = false,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname.startsWith(href);

  return (
    <Link href={href} className="side-link" data-active={active ? "true" : undefined}>
      {icon}
      {children}
    </Link>
  );
}
