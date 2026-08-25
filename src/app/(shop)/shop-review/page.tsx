import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, FileText, XCircle } from "lucide-react";
import { requireActor } from "@/lib/auth/context";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Shop review" };

/**
 * Where a retailer waits.
 *
 * Registering is not the same as being allowed to trade, and the gap between
 * the two is exactly where people give up. This page says which of the three
 * states they are in and what happens next — it is their own status, so
 * showing it discloses nothing.
 */
export default async function ShopReviewPage() {
  const actor = await requireActor();

  // Only retailers have a review to look at.
  if (actor.role !== "RETAILER" || !actor.retailerProfileId) notFound();

  const profile = await db.retailerProfile.findUnique({
    where: { id: actor.retailerProfileId },
    select: {
      legalName: true, ownerName: true, contactPhone: true, gstin: true,
      status: true, statusReason: true, createdAt: true, reviewedAt: true,
      _count: { select: { stores: true } },
    },
  });

  if (!profile) notFound();

  const state = STATES[profile.status] ?? STATES.PENDING!;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="glass rounded-[var(--radius-xl)] p-7 sm:p-9">
        <span
          className="grid h-14 w-14 place-items-center rounded-[var(--radius-lg)]"
          style={{ background: state.wash, color: state.tone }}
          aria-hidden
        >
          {state.icon}
        </span>

        <span className="eyebrow mt-5 block">Retailer registration</span>
        <h1 className="mt-1.5 text-[1.875rem] leading-tight">{state.title}</h1>
        <p className="mt-3 text-[0.9375rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
          {state.body}
        </p>

        {profile.statusReason && (
          <p
            className="mt-4 rounded-[var(--radius)] p-3.5 text-[0.875rem]"
            style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
          >
            {profile.statusReason}
          </p>
        )}

        <dl className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border"
            style={{ background: "var(--line)", borderColor: "var(--line)" }}>
          <Row label="Registered as" value={profile.legalName} />
          <Row label="Owner" value={profile.ownerName} />
          <Row label="Contact" value={profile.contactPhone} mono />
          <Row label="GSTIN" value={profile.gstin ?? "Not provided"} mono />
          <Row
            label="Submitted"
            value={new Date(profile.createdAt).toLocaleDateString("en-IN", {
              day: "numeric", month: "short", year: "numeric",
            })}
            mono
          />
          <Row label="Shops set up" value={String(profile._count.stores)} mono />
        </dl>

        <div className="mt-7 flex flex-wrap gap-2.5">
          <Link href="/" className="btn btn-primary">Shop in the meantime</Link>
          <Link href="/account" className="btn btn-secondary">
            <FileText size={15} /> Your account
          </Link>
        </div>
      </div>
    </div>
  );
}

const STATES: Record<string, {
  icon: React.ReactNode; title: string; body: string; tone: string; wash: string;
}> = {
  PENDING: {
    icon: <Clock size={26} />,
    title: "Your shop is being reviewed",
    body: "An admin is checking the details you registered. You'll get a notification the moment it's decided — usually within a working day. Nothing else is needed from you.",
    tone: "var(--amber)",
    wash: "var(--amber-wash)",
  },
  REJECTED: {
    icon: <XCircle size={26} />,
    title: "This registration wasn't approved",
    body: "An admin couldn't approve the shop as registered. The reason is below. Contact support once it's addressed and the review can be reopened.",
    tone: "var(--alert)",
    wash: "var(--alert-wash)",
  },
  SUSPENDED: {
    icon: <XCircle size={26} />,
    title: "This shop is suspended",
    body: "Trading is paused while an admin looks into something. Your existing orders are unaffected.",
    tone: "var(--alert)",
    wash: "var(--alert-wash)",
  },
  APPROVED: {
    icon: <CheckCircle2 size={26} />,
    title: "Your shop is approved",
    body: "Everything is open. Head to the dashboard to work your queue.",
    tone: "var(--fresh)",
    wash: "var(--fresh-wash)",
  },
};

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-3.5" style={{ background: "var(--paper-raised)" }}>
      <dt className="stat-label">{label}</dt>
      <dd className={`mt-1 text-[0.875rem] font-medium ${mono ? "num" : ""}`}>{value}</dd>
    </div>
  );
}
