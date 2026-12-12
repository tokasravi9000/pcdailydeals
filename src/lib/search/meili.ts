import "server-only";
import { env } from "@/lib/env";

/** Minimal Meilisearch REST client (no SDK needed). Null when MEILI_URL is not set. */
export function meili() {
  if (!env.MEILI_URL) return null;
  const base = env.MEILI_URL.replace(/\/+$/, "");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (env.MEILI_MASTER_KEY) headers.authorization = `Bearer ${env.MEILI_MASTER_KEY}`;
  return async function call<T = unknown>(method: string, path: string, body?: unknown, timeoutMs = 10_000): Promise<T> {
    const res = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Meilisearch ${method} ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return (res.status === 204 ? null : await res.json()) as T;
  };
}

export const PRODUCTS_INDEX = "products";
