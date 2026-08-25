import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { requireRetailerConsole } from "@/lib/auth/console";
import { db } from "@/lib/db";
import { StoreForm } from "@/components/console/StoreForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Open a shop" };

export default async function NewShopPage() {
  const actor = await requireRetailerConsole();

  const [profile, categories] = await Promise.all([
    actor.retailerProfileId
      ? db.retailerProfile.findUnique({
          where: { id: actor.retailerProfileId },
          select: { legalName: true, ownerName: true, contactPhone: true },
        })
      : Promise.resolve(null),
    db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true, icon: true },
    }),
  ]);

  return (
    <div>
      <Link href="/dashboard/shops" className="btn btn-ghost btn-sm -ml-2 mb-4">
        <ArrowLeft size={15} /> Your shops
      </Link>

      <StoreForm
        categories={categories}
        // Staff opening a shop on someone's behalf have no profile of their
        // own; the service refuses that case, and these are only defaults.
        legalName={profile?.legalName ?? actor.name}
        ownerName={profile?.ownerName ?? actor.name}
        contactPhone={profile?.contactPhone ?? "9800000000"}
      />
    </div>
  );
}
