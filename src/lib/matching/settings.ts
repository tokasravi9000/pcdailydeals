import "server-only";
import { db } from "@/lib/db";

/** ≥ auto: matched without review. review–auto: waits in the queue. < review: "no match" (create a product or assign by hand). */
export type Thresholds = { auto: number; review: number };
export const DEFAULT_THRESHOLDS: Thresholds = { auto: 0.92, review: 0.6 };
const KEY = "matching.thresholds";

export async function getThresholds(): Promise<Thresholds> {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const v = (row?.value ?? {}) as Partial<Thresholds>;
  const auto = typeof v.auto === "number" ? v.auto : DEFAULT_THRESHOLDS.auto;
  const review = typeof v.review === "number" ? v.review : DEFAULT_THRESHOLDS.review;
  return { auto, review: Math.min(review, auto) };
}

export async function setThresholds(t: Thresholds) {
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: t }, update: { value: t } });
}
