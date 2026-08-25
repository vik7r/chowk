import { Shield, Store as StoreIcon, Users } from "lucide-react";
import { requireAdminConsole } from "@/lib/auth/console";
import { ConsoleShell } from "@/components/console/ConsoleShell";
import { SideLink } from "@/components/chrome/NavLink";

/**
 * Admin console.
 *
 * Gated on the capability rather than on the role name, so a future role that
 * gains `retailer:approve` gets in without editing this file. The same guard
 * runs in each page — see the note in `lib/auth/console.ts` for why a layout
 * check alone would not withhold the data.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireAdminConsole();

  return (
    <ConsoleShell
      title="Admin console"
      subtitle="Approvals, platform health and everything that moved today."
      badge={<span className="badge badge-offer">{actor.role.replace("_", " ").toLowerCase()}</span>}
      nav={
        <>
          <SideLink href="/admin" exact icon={<Shield size={15} />}>Overview</SideLink>
          <SideLink href="/admin/retailers" icon={<Users size={15} />}>Retailers</SideLink>
          <SideLink href="/dashboard" icon={<StoreIcon size={15} />}>Shop view</SideLink>
        </>
      }
    >
      {children}
    </ConsoleShell>
  );
}
