import "server-only";
import { db } from "@/lib/db";
import type { DealPeriod } from "@/generated/prisma/enums";

const DAY = 86_400_000;

/** Rules for a real deal, so a price that only returns to normal after a spike doesn't count. */
export const DEAL_RULES = {
  /** At least this much cheaper than the reference price… */
  minDrop: 0.03,
  /** …and at least ₹100 (paise). */
  minDropPaise: 10_000,
  /** The new price must also be below the 30-day average by this much. */
  belowAvg30: 0.02,
  /** Deals kept per period. */
  keep: 200,
};

const startOfTodayUtc = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

/**
 * Finds today's price drops and stores them in the Deal table:
 *  - DAY:  now vs the lowest price of yesterday
 *  - WEEK: now vs the lowest price 7 days ago (or the nearest day before it)
 * Only published products in stock count. Run by the worker every hour, after every feed
 * import, and with `npm run deals:compute`. Re-running replaces today's list.
 */
export async function computeDeals() {
  const today = startOfTodayUtc();
  const since = new Date(today.getTime() - 31 * DAY);

  const products = await db.product.findMany({
    where: { status: "PUBLISHED", inStockCount: { gt: 0 }, lowestTotal: { not: null } },
    select: { id: true, lowestTotal: true },
  });
  const history = await db.productPriceDaily.findMany({
    where: { day: { gte: since, lt: today }, productId: { in: products.map((p) => p.id) } },
    select: { productId: true, day: true, lowestTotal: true },
  });
  const byProduct = new Map<string, Map<number, number>>();
  for (const h of history) {
    const m = byProduct.get(h.productId) ?? new Map<number, number>();
    m.set(h.day.getTime(), h.lowestTotal);
    byProduct.set(h.productId, m);
  }

  const found: Record<DealPeriod, { productId: string; currentPrice: number; referencePrice: number; dropPercent: number }[]> = { DAY: [], WEEK: [] };
  for (const p of products) {
    const days = byProduct.get(p.id);
    if (!days || days.size < 3) continue;
    const current = p.lowestTotal!;
    const values = [...days.values()];
    const avg30 = values.reduce((s, v) => s + v, 0) / values.length;
    if (current > avg30 * (1 - DEAL_RULES.belowAvg30)) continue;

    const at = (daysAgo: number) => days.get(today.getTime() - daysAgo * DAY);
    const refs: [DealPeriod, number | undefined][] = [
      ["DAY", at(1)],
      ["WEEK", at(7) ?? at(8) ?? at(9)],
    ];
    for (const [period, ref] of refs) {
      if (ref === undefined) continue;
      const drop = (ref - current) / ref;
      if (drop >= DEAL_RULES.minDrop && ref - current >= DEAL_RULES.minDropPaise) {
        found[period].push({ productId: p.id, currentPrice: current, referencePrice: ref, dropPercent: drop });
      }
    }
  }

  const result: Record<DealPeriod, number> = { DAY: 0, WEEK: 0 };
  for (const period of ["DAY", "WEEK"] as const) {
    const rows = found[period]
      .sort((a, b) => b.dropPercent - a.dropPercent || b.referencePrice - b.currentPrice - (a.referencePrice - a.currentPrice))
      .slice(0, DEAL_RULES.keep);
    await db.$transaction([
      db.deal.deleteMany({ where: { day: today, period } }),
      db.deal.createMany({ data: rows.map((r, i) => ({ ...r, period, day: today, rank: i + 1 })) }),
    ]);
    result[period] = rows.length;
  }
  // Lists older than 30 days are not shown anywhere.
  await db.deal.deleteMany({ where: { day: { lt: new Date(today.getTime() - 30 * DAY) } } });
  return result;
}
