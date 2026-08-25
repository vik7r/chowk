import { notFound, redirect } from "next/navigation";
import { requireActor, type Actor } from "@/lib/auth/context";
import { can } from "@/lib/rbac/permissions";

/**
 * Console entry guards.
 *
 * These must be called from the *page*, not only from the layout. A layout
 * that renders a "you can't be here" tree instead of `{children}` does not
 * stop the page beneath it from rendering — Next renders segments in parallel
 * and the page's output still reaches the response. Only aborting the render,
 * which `notFound()` and `redirect()` do by throwing, actually withholds it.
 *
 * Refusal is a 404, not a 403: the same answer a non-existent route gives, so
 * probing for consoles reveals nothing about what exists. This mirrors what
 * `assertOwnership()` already does for rows.
 */

export async function requireAdminConsole(): Promise<Actor> {
  const actor = await requireActor();
  if (!can(actor.role, "retailer:approve")) notFound();
  return actor;
}

export async function requireRetailerConsole(): Promise<Actor> {
  const actor = await requireActor();

  const isStaff = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
  if (!isStaff && actor.role !== "RETAILER") notFound();

  // A real retailer waiting on approval is told where they stand — that is
  // their own status, not a disclosure, and a bare 404 would be hostile.
  if (actor.role === "RETAILER" && actor.retailerStatus !== "APPROVED") {
    redirect("/shop-review");
  }

  return actor;
}
