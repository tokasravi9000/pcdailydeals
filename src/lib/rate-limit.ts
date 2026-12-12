import "server-only";
import Redis from "ioredis";

/**
 * Fixed-window rate limiter. Uses Redis when REDIS_URL is set (required in production,
 * where the app and worker share it), otherwise an in-memory map that only works for
 * a single local dev process.
 */

type Result = { ok: boolean; remaining: number; retryAfterSec: number };

const globalForRedis = globalThis as unknown as { rlRedis?: Redis | null; rlMemory?: Map<string, { count: number; resetAt: number }> };

function redis(): Redis | null {
  if (globalForRedis.rlRedis !== undefined) return globalForRedis.rlRedis;
  const url = process.env.REDIS_URL;
  globalForRedis.rlRedis = url ? new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false }) : null;
  return globalForRedis.rlRedis;
}

const memory = (globalForRedis.rlMemory ??= new Map());

export async function rateLimit(key: string, max: number, windowSec: number): Promise<Result> {
  const r = redis();
  const k = `rl:${key}`;
  if (r) {
    const res = await r.multi().incr(k).expire(k, windowSec, "NX").ttl(k).exec();
    const c = Number(res?.[0]?.[1] ?? 0);
    const t = Number(res?.[2]?.[1] ?? -1);
    return { ok: c <= max, remaining: Math.max(0, max - c), retryAfterSec: t > 0 ? t : windowSec };
  }
  const now = Date.now();
  const entry = memory.get(k);
  if (!entry || entry.resetAt <= now) {
    memory.set(k, { count: 1, resetAt: now + windowSec * 1000 });
    return { ok: max >= 1, remaining: max - 1, retryAfterSec: windowSec };
  }
  entry.count += 1;
  return {
    ok: entry.count <= max,
    remaining: Math.max(0, max - entry.count),
    retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
  };
}

export async function resetRateLimit(key: string) {
  const r = redis();
  if (r) await r.del(`rl:${key}`);
  else memory.delete(`rl:${key}`);
}

/** Client IP from the reverse proxy header (Nginx sets X-Forwarded-For / X-Real-IP). */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
