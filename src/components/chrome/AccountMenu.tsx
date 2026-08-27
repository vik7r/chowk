"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown, LayoutDashboard, LogOut, Package, Shield, User as UserIcon,
} from "lucide-react";

type Actor = {
  name: string;
  email: string;
  role: "CUSTOMER" | "RETAILER" | "ADMIN" | "SUPER_ADMIN" | "DELIVERY_PARTNER";
  retailerStatus: string | null;
};

const ROLE_LABEL: Record<Actor["role"], string> = {
  CUSTOMER: "Customer",
  RETAILER: "Retailer",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
  DELIVERY_PARTNER: "Delivery partner",
};

export function AccountMenu({ actor }: { actor: Actor }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isStaff = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
  const isRetailer = actor.role === "RETAILER";

  const signOut = async () => {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    // Replace rather than push: the signed-in page must not be one Back away.
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="relative">
      <button
        type="button"
        className="btn btn-ghost btn-sm gap-2 pl-1.5"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Avatar name={actor.name} />
        <span className="hidden text-[0.8125rem] font-medium sm:inline">
          {actor.name.split(" ")[0]}
        </span>
        <ChevronDown
          size={13}
          className="transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : undefined, color: "var(--ink-faint)" }}
        />
      </button>

      {open && (
        <>
          <button
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close account menu"
            onClick={() => setOpen(false)}
          />
          <div
            className="popover rise fixed inset-x-3 top-[calc(var(--header-h)+0.5rem)] z-50 max-h-[calc(100dvh-var(--header-h)-1.5rem)] overflow-y-auto p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:max-h-none sm:overflow-visible sm:w-60"
            role="menu"
          >
            <div className="flex items-center gap-2.5 px-2 py-2">
              <Avatar name={actor.name} size={34} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{actor.name}</p>
                <p className="truncate text-xs" style={{ color: "var(--ink-faint)" }}>
                  {actor.email}
                </p>
              </div>
            </div>

            <span className="badge badge-neutral mx-2 mb-1">{ROLE_LABEL[actor.role]}</span>

            <div className="rule-fade my-1.5" />

            <Link href="/orders" className="side-link" onClick={() => setOpen(false)}>
              <Package size={15} /> My orders
            </Link>
            <Link href="/account" className="side-link" onClick={() => setOpen(false)}>
              <UserIcon size={15} /> Account
            </Link>

            {isRetailer && (
              <Link href="/dashboard" className="side-link" onClick={() => setOpen(false)}>
                <LayoutDashboard size={15} /> Shop dashboard
              </Link>
            )}
            {isStaff && (
              <Link href="/admin" className="side-link" onClick={() => setOpen(false)}>
                <Shield size={15} /> Admin console
              </Link>
            )}

            <div className="rule-fade my-1.5" />

            <button
              type="button"
              className="side-link w-full"
              onClick={signOut}
              disabled={signingOut}
              style={{ color: "var(--alert)" }}
            >
              <LogOut size={15} /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Initials on a tinted disc. No avatar upload is wired yet, and a broken
    image placeholder would look worse than a well-set monogram. */
function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  const initials = name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: "linear-gradient(135deg, var(--signal), var(--violet))",
        color: "#fff",
      }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
