import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/** Shared secret for internal calls, derived from AUTH_SECRET so there is nothing extra to configure. */
export const internalToken = () => createHash("sha256").update(`internal-revalidate:${env.AUTH_SECRET}`).digest("base64url");

export function isInternalRequest(header: string | null) {
  const expected = Buffer.from(`Bearer ${internalToken()}`);
  const got = Buffer.from(header ?? "");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/**
 * Tells the web app that prices changed, so cached category and product pages refresh.
 * Works from the worker process (which has no access to the Next.js cache) and from the app.
 */
export async function notifyCatalogChanged() {
  const base = (env.INTERNAL_APP_URL ?? env.APP_URL).replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/internal/revalidate`, {
      method: "POST",
      headers: { authorization: `Bearer ${internalToken()}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.warn(`[revalidate] ${base} answered ${res.status}`);
  } catch (e) {
    console.warn(`[revalidate] could not reach ${base}: ${e instanceof Error ? e.message : e}`);
  }
}
