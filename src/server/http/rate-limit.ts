import { AppError } from "./handler";

/**
 * Fixed-window limiter. In-process by default, which is correct for a single
 * node and honest about it: set REDIS_URL and swap `store` for a Redis
 * implementation before running more than one instance.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export type Limit = { windowMs: number; max: number };

export const LIMITS = {
  login: { windowMs: 15 * 60_000, max: 8 },
  register: { windowMs: 60 * 60_000, max: 5 },
  passwordReset: { windowMs: 60 * 60_000, max: 3 },
  checkout: { windowMs: 60_000, max: 10 },
  search: { windowMs: 60_000, max: 90 },
  write: { windowMs: 60_000, max: 60 },
  webhook: { windowMs: 60_000, max: 300 },
} satisfies Record<string, Limit>;

export function rateLimit(key: string, limit: Limit): void {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + limit.windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit.max) {
    const seconds = Math.ceil((bucket.resetAt - now) / 1000);
    throw new AppError(
      `Too many attempts. Try again in ${seconds > 60 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`}.`,
      429,
      "RATE_LIMITED",
    );
  }
  if (buckets.size > 10_000) sweep(now);
}

function sweep(now: number) {
  for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
}

export function limitKey(scope: string, identifier: string | undefined): string {
  return `${scope}:${identifier ?? "anon"}`;
}
