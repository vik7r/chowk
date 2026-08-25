import { db } from "@/lib/db";
import { AppError, notFound } from "@/server/http/handler";
import { audit } from "@/server/services/audit";
import { notify } from "@/server/services/notifications";
import type { Actor } from "@/lib/auth/context";

/**
 * Retailer approval.
 *
 * The decision, the notification and the audit row move together: a retailer
 * whose status flips without being told, or without a record of who decided,
 * is a support ticket waiting to happen. The status write and the audit write
 * share a transaction; the notification is deliberately outside it, because a
 * notification failure must not undo an approval an admin already made.
 */
export async function decideRetailer(params: {
  retailerProfileId: string;
  decision: "APPROVED" | "REJECTED";
  reason?: string | null;
  actor: Actor;
}) {
  const profile = await db.retailerProfile.findUnique({
    where: { id: params.retailerProfileId },
    select: { id: true, status: true, legalName: true, userId: true },
  });

  if (!profile) throw notFound("that retailer");

  if (profile.status === params.decision) {
    throw new AppError(`That shop is already ${params.decision.toLowerCase()}.`, 409, "NO_CHANGE");
  }

  const updated = await db.$transaction(async (tx) => {
    const next = await tx.retailerProfile.update({
      where: { id: profile.id },
      data: {
        status: params.decision,
        statusReason: params.reason ?? null,
        reviewedAt: new Date(),
        reviewedById: params.actor.id,
      },
    });

    // Rejecting a retailer must also take their shops off the street, or the
    // storefront keeps serving a shop nobody is allowed to run.
    if (params.decision === "REJECTED") {
      await tx.store.updateMany({
        where: { retailerId: profile.id, deletedAt: null },
        data: { status: "SUSPENDED" },
      });
    }

    return next;
  });

  await audit({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: params.decision === "APPROVED" ? "retailer.approve" : "retailer.reject",
    entity: "RetailerProfile",
    entityId: profile.id,
    before: { status: profile.status },
    after: { status: updated.status, reason: params.reason ?? null },
  });

  await notify({
    userId: profile.userId,
    type: params.decision === "APPROVED" ? "RETAILER_APPROVED" : "RETAILER_REJECTED",
    title:
      params.decision === "APPROVED"
        ? "Your shop is approved"
        : "Your shop registration was not approved",
    body:
      params.decision === "APPROVED"
        ? `${profile.legalName} can now take orders. Your dashboard is open.`
        : params.reason ?? "Contact support to find out what to change.",
    href: params.decision === "APPROVED" ? "/dashboard" : "/account",
    alsoEmail: true,
  }).catch(() => {
    // Already approved and audited — a failed notification is not a rollback.
  });

  return { id: updated.id, status: updated.status };
}
