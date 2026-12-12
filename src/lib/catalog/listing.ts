import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_TAG } from "./tags";

export type ListingProduct = {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  brandSlug: string | null;
  brandName: string | null;
  imageUrl: string | null;
  specs: Record<string, unknown>;
  lowestTotal: number | null;
  lowestEver: number | null;
  offerCount: number;
  inStockCount: number;
  /** Average daily lowest price over the last 30 days (paise), for "biggest drop" sorting. */
  avg30: number | null;
  releasedAt: number | null;
};

/**
 * All active products of the given categories with what the listing needs to
 * filter and sort. Filtering runs on this cached list per request.
 * (Phase 4 swaps this for Meilisearch once catalogues grow past a few thousand items.)
 */
export async function getListingProducts(categoryIds: string[]): Promise<ListingProduct[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const since = new Date(Date.now() - 30 * 86_400_000);
  const [products, averages] = await Promise.all([
    db.product.findMany({
      where: { status: "PUBLISHED", categoryId: { in: categoryIds } },
      select: {
        id: true, slug: true, name: true, imageUrl: true, specs: true,
        lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true, releasedAt: true,
        category: { select: { slug: true } },
        brand: { select: { slug: true, name: true } },
      },
    }),
    db.productPriceDaily.groupBy({
      by: ["productId"],
      where: { day: { gte: since }, product: { categoryId: { in: categoryIds } } },
      _avg: { lowestTotal: true },
    }),
  ]);
  const avg = new Map(averages.map((a) => [a.productId, a._avg.lowestTotal]));

  return products.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    categorySlug: p.category.slug,
    brandSlug: p.brand?.slug ?? null,
    brandName: p.brand?.name ?? null,
    imageUrl: p.imageUrl,
    specs: (p.specs ?? {}) as Record<string, unknown>,
    lowestTotal: p.lowestTotal,
    lowestEver: p.lowestEver,
    offerCount: p.offerCount,
    inStockCount: p.inStockCount,
    avg30: avg.get(p.id) != null ? Math.round(avg.get(p.id)!) : null,
    releasedAt: p.releasedAt?.getTime() ?? null,
  }));
}
