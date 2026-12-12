import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { DealPeriod } from "@/generated/prisma/enums";
import type { CardProduct } from "@/components/product/product-card";
import { CATALOG_TAG } from "@/lib/catalog/tags";

export type DealCard = CardProduct & {
  categoryId: string;
  referencePrice: number;
  /** Against the reference price, with today's price (it may have moved since the list was made). */
  dropPercent: number;
};

/**
 * The newest deal list of a period. Products whose price went back up since the list was
 * computed, or that sold out, are left out.
 */
export async function getDeals(period: DealPeriod): Promise<{ day: Date | null; deals: DealCard[] }> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");

  const latest = await db.deal.findFirst({ where: { period }, orderBy: { day: "desc" }, select: { day: true } });
  if (!latest) return { day: null, deals: [] };
  const rows = await db.deal.findMany({
    where: { period, day: latest.day, product: { status: "PUBLISHED", inStockCount: { gt: 0 } } },
    orderBy: { rank: "asc" },
    select: {
      referencePrice: true,
      product: {
        select: {
          id: true, slug: true, name: true, imageUrl: true, specs: true, categoryId: true,
          lowestTotal: true, lowestEver: true, offerCount: true,
          category: { select: { slug: true } },
          brand: { select: { name: true } },
        },
      },
    },
  });

  const deals = rows.flatMap(({ referencePrice, product: p }) => {
    if (p.lowestTotal === null) return [];
    const drop = (referencePrice - p.lowestTotal) / referencePrice;
    if (drop < 0.02) return [];
    return [
      {
        id: p.id,
        slug: p.slug,
        name: p.name,
        imageUrl: p.imageUrl,
        specs: (p.specs ?? {}) as Record<string, unknown>,
        categoryId: p.categoryId,
        categorySlug: p.category.slug,
        brandName: p.brand?.name ?? null,
        lowestTotal: p.lowestTotal,
        lowestEver: p.lowestEver,
        offerCount: p.offerCount,
        referencePrice,
        dropPercent: drop,
      },
    ];
  });
  deals.sort((a, b) => b.dropPercent - a.dropPercent);
  return { day: latest.day, deals };
}
