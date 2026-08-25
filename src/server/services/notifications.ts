import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { NotificationType } from "@prisma/client";

/**
 * In-app notifications write to the database immediately; email and SMS are
 * dispatched through the same call so a new channel is one switch statement,
 * not a rewrite of every caller.
 */
export async function notify(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  href?: string;
  alsoEmail?: boolean;
}) {
  const notification = await db.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      channel: "IN_APP",
      title: params.title,
      body: params.body,
      href: params.href,
      sentAt: new Date(),
    },
  });

  if (params.alsoEmail) {
    await sendEmail(params.userId, params.title, params.body).catch((error) =>
      logger.warn("email_dispatch_failed", { userId: params.userId, error: String(error) }),
    );
  }

  return notification;
}

export async function notifyAdmins(params: {
  type: NotificationType;
  title: string;
  body: string;
  href?: string;
}) {
  const admins = await db.user.findMany({
    where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, status: "ACTIVE", deletedAt: null },
    select: { id: true },
  });
  await Promise.allSettled(admins.map((a) => notify({ userId: a.id, ...params })));
}

export async function markRead(userId: string, ids: string[] | "all") {
  return db.notification.updateMany({
    where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) },
    data: { readAt: new Date() },
  });
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

/**
 * Email transport. Logs in development; wire a provider here and every
 * notification in the app gains email delivery at once.
 */
async function sendEmail(userId: string, subject: string, body: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return;

  if (!process.env.EMAIL_API_KEY) {
    logger.info("email_skipped_no_provider", { to: user.email, subject });
    return;
  }
  // Provider call goes here (Resend/SES/Postmark). Intentionally not stubbed
  // with a fake success — an unconfigured provider must not look like a send.
  logger.info("email_queued", { to: user.email, subject, body: body.slice(0, 80) });
}
