import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { StockStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

/** Offers that count as buyable now. UNKNOWN counts: many feeds have no stock column. */
export const isAvailable = (s: StockStatus) => s !== "OUT_OF_STOCK" && s !== "PREORDER";

const startOfTodayUtc = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

/**
 * Recalculates the denormalised price fields of products after their offers changed:
 * lowest price, offer counts, lowest-ever, and today's row of the price-history chart.
 */
export async function refreshProducts(productIds: Iterable<string>) {
  const ids = [...new Set(productIds)];
  const now = new Date();
  const today = startOfTodayUtc();

  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [offers, products] = await Promise.all([
      db.offer.findMany({
        where: { productId: { in: chunk }, hidden: false, shop: { active: true } },
        select: { productId: true, shopId: true, price: true, shipping: true, total: true, stock: true, overridePrice: true, overrideUntil: true },
      }),
      db.product.findMany({ where: { id: { in: chunk } }, select: { id: true, lowestEver: true } }),
    ]);

    for (const product of products) {
      const mine = offers
        .filter((o) => o.productId === product.id)
        .map((o) => {
          const overridden = o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil > now);
          return { ...o, total: overridden ? o.overridePrice! + (o.shipping ?? 0) : o.total };
        });
      const available = mine.filter((o) => isAvailable(o.stock));
      const pool = available.length ? available : mine;
      const lowest = pool.length ? pool.reduce((a, b) => (b.total < a.total ? b : a)) : null;
      const lowestAvailable = available.length ? available.reduce((a, b) => (b.total < a.total ? b : a)) : null;

      await db.product.update({
        where: { id: product.id },
        data: {
          lowestTotal: lowest?.total ?? null,
          offerCount: mine.length,
          inStockCount: available.length,
          lowestEver:
            lowestAvailable && (product.lowestEver === null || lowestAvailable.total < product.lowestEver)
              ? lowestAvailable.total
              : product.lowestEver,
          pricesUpdatedAt: now,
        },
      });

      if (lowestAvailable) {
        const avg = Math.round(available.reduce((s, o) => s + o.total, 0) / available.length);
        // The chart shows the lowest price of each day: keep the minimum seen today.
        await db.$executeRaw(Prisma.sql`
          INSERT INTO "ProductPriceDaily" ("productId", "day", "lowestTotal", "avgTotal", "offerCount", "lowestShopId")
          VALUES (${product.id}, ${today}::date, ${lowestAvailable.total}, ${avg}, ${available.length}, ${lowestAvailable.shopId})
          ON CONFLICT ("productId", "day") DO UPDATE SET
            "lowestShopId" = CASE WHEN EXCLUDED."lowestTotal" < "ProductPriceDaily"."lowestTotal" THEN EXCLUDED."lowestShopId" ELSE "ProductPriceDaily"."lowestShopId" END,
            "lowestTotal" = LEAST("ProductPriceDaily"."lowestTotal", EXCLUDED."lowestTotal"),
            "avgTotal" = EXCLUDED."avgTotal",
            "offerCount" = EXCLUDED."offerCount"
        `);
      }
    }
  }

  // Price alerts whose target is now reached get their e-mail. Loaded lazily: the alert
  // module imports this one. A mail problem never fails the price update itself.
  const { checkAlerts } = await import("@/lib/alerts/service");
  await checkAlerts(ids).catch((e) => console.error("[alerts]", e instanceof Error ? e.message : e));
  return ids.length;
}
