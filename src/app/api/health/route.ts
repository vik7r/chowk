import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness plus a real dependency check. A load balancer that only pings the
 * process learns nothing when the database is the thing that's down.
 */
export async function GET() {
  const started = Date.now();
  const checks: Record<string, { ok: boolean; latencyMs?: number; detail?: string }> = {};

  try {
    const t = Date.now();
    await db.$queryRaw`SELECT 1`;
    checks.database = { ok: true, latencyMs: Date.now() - t };
  } catch (error) {
    checks.database = { ok: false, detail: String(error).slice(0, 120) };
  }

  checks.storage = { ok: Boolean(process.env.STORAGE_BUCKET), detail: process.env.STORAGE_BUCKET ? undefined : "not configured" };
  checks.payments = { ok: Boolean(process.env.PAYMENT_KEY_ID), detail: process.env.PAYMENT_KEY_ID ? undefined : "not configured" };

  const healthy = checks.database?.ok === true;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      version: process.env.npm_package_version ?? "0.1.0",
      uptimeSeconds: Math.round(process.uptime()),
      totalLatencyMs: Date.now() - started,
      checks,
    },
    { status: healthy ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
