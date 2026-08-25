import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { Role } from "@prisma/client";

/**
 * Append-only record of consequential actions. Never blocks the operation it
 * describes — a failed audit write is logged loudly but does not roll back a
 * refund the customer has already been told about.
 */
export async function audit(entry: {
  actorId?: string | null;
  actorRole?: Role | string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string;
  userAgent?: string;
}) {
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorRole: (entry.actorRole as Role) ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        before: (entry.before ?? undefined) as never,
        after: (entry.after ?? undefined) as never,
        ip: entry.ip,
        userAgent: entry.userAgent?.slice(0, 255),
      },
    });
  } catch (error) {
    logger.error("audit_write_failed", { action: entry.action, entity: entry.entity, error: String(error) });
  }
}
