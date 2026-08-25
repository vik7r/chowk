import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminConsole } from "@/lib/auth/console";
import { db } from "@/lib/db";
import { ApprovalActions } from "@/components/console/ApprovalActions";
import { EmptyState } from "@/components/ui/EmptyState";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Retailers" };

const TABS = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;

export default async function AdminRetailersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminConsole();
  const params = await searchParams;
  const status = TABS.includes(params.status as never)
    ? (params.status as (typeof TABS)[number])
    : "PENDING";

  const retailers = await db.retailerProfile.findMany({
    where: { status },
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
    select: {
      id: true, legalName: true, ownerName: true, contactPhone: true, gstin: true,
      status: true, statusReason: true, reviewedAt: true, createdAt: true,
      user: { select: { name: true, email: true } },
      stores: { select: { id: true, name: true, slug: true, status: true } },
    },
  });

  return (
    <div>
      <div className="scroll-x">
        {TABS.map((option) => (
          <Link
            key={option}
            href={`/admin/retailers?status=${option}`}
            className="chip"
            data-active={status === option ? "true" : undefined}
          >
            {option.toLowerCase()}
          </Link>
        ))}
      </div>

      {retailers.length === 0 ? (
        <div className="card mt-6">
          <EmptyState
            icon={<Users size={22} />}
            title={`No ${status.toLowerCase()} retailers`}
            description="Nothing sits in this state right now."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {retailers.map((retailer) => (
            <article key={retailer.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[0.9375rem] font-semibold">{retailer.legalName}</h2>
                    <span className={`badge ${TONE[retailer.status] ?? "badge-neutral"}`}>
                      {retailer.status.toLowerCase()}
                    </span>
                  </div>

                  <p className="mt-1 text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                    {retailer.ownerName} · {retailer.user.email}
                  </p>
                  <p className="num mt-1 text-xs" style={{ color: "var(--ink-faint)" }}>
                    {retailer.contactPhone}
                    {retailer.gstin ? ` · GSTIN ${retailer.gstin}` : " · no GSTIN"}
                    {" · joined "}
                    {new Date(retailer.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric", month: "short", year: "numeric",
                    })}
                  </p>

                  {retailer.statusReason && (
                    <p className="mt-2 rounded-[var(--radius)] p-2.5 text-[0.8125rem]"
                       style={{ background: "var(--alert-wash)", color: "var(--alert)" }}>
                      {retailer.statusReason}
                    </p>
                  )}

                  {retailer.stores.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {retailer.stores.map((store) => (
                        <Link key={store.id} href={`/store/${store.slug}`} className="badge badge-neutral">
                          {store.name} · {store.status.toLowerCase()}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {status !== "APPROVED" || retailer.status !== "APPROVED" ? (
                  <ApprovalActions retailerId={retailer.id} name={retailer.legalName} />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const TONE: Record<string, string> = {
  APPROVED: "badge-open",
  PENDING: "badge-low",
  REJECTED: "badge-out",
  SUSPENDED: "badge-neutral",
};
