/**
 * Fixed-window rate limiter kept in memory.
 *
 * ponytail: per function instance, so a burst spread across cold starts can
 * exceed the limit; move the counters to a shared store (e.g. Redis) if a hard
 * global limit is ever needed.
 */
export interface RateLimiter {
  /** Returns true when the caller is still within the limit. */
  allow(key: string): boolean;
}

const SWEEP_AT = 10_000;
export const MAX_TRACKED_KEYS = 50_000;

export function createRateLimiter(
  limit: number,
  windowMs: number,
  now: () => number = Date.now,
): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = now();
  return {
    allow(key) {
      const t = now();
      // Drop stale entries, at most once per window so a flood of new
      // addresses cannot turn every request into a full scan.
      if (windows.size > SWEEP_AT && t - lastSweep >= windowMs) {
        lastSweep = t;
        for (const [k, w] of windows) if (t - w.start >= windowMs) windows.delete(k);
      }
      const w = windows.get(key);
      // Under a flood of distinct addresses, refuse new ones rather than grow.
      if (!w && windows.size >= MAX_TRACKED_KEYS) return false;
      if (!w || t - w.start >= windowMs) {
        windows.set(key, { start: t, count: 1 });
        return true;
      }
      w.count += 1;
      return w.count <= limit;
    },
  };
}

/**
 * The caller's address as seen by the platform. Vercel overwrites
 * x-vercel-forwarded-for and x-real-ip; in x-forwarded-for only the last entry
 * is added by the proxy, since a client can prepend any value it likes.
 */
export function clientKey(headers: Headers): string {
  const vercel = headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  const lastForwarded = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return vercel || headers.get('x-real-ip')?.trim() || lastForwarded || 'unknown';
}
