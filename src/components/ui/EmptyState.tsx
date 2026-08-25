import Link from "next/link";
import type { ReactNode } from "react";

/**
 * An empty screen is an invitation, not a dead end. Every one of these says
 * what's missing and what to do about it.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="empty">
      <div className="empty-mark" aria-hidden>{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm" style={{ color: "var(--ink-muted)" }}>
        {description}
      </p>
      {action && (
        <Link href={action.href} className="btn btn-primary mt-5">
          {action.label}
        </Link>
      )}
    </div>
  );
}
