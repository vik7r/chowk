import { LayoutDashboard, Package, ScrollText, Store as StoreIcon } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { ConsoleShell } from "@/components/console/ConsoleShell";
import { SideLink } from "@/components/chrome/NavLink";

/**
 * Retailer console.
 *
 * The guard runs here *and* in every page underneath. The layout copy is what
 * stops the chrome rendering; the page copy is what actually withholds the
 * data, because a layout cannot prevent its children from rendering.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireRetailerConsole();

  return (
    <ConsoleShell
      title="Shop dashboard"
      subtitle="Your queue, your shelf and what the day earned."
      nav={
        <>
          <SideLink href="/dashboard" exact icon={<LayoutDashboard size={15} />}>Overview</SideLink>
          <SideLink href="/dashboard/orders" icon={<ScrollText size={15} />}>Order queue</SideLink>
          <SideLink href="/dashboard/products" icon={<Package size={15} />}>Products</SideLink>
          <SideLink href="/dashboard/shops" icon={<StoreIcon size={15} />}>Your shops</SideLink>
        </>
      }
    >
      {children}
    </ConsoleShell>
  );
}
