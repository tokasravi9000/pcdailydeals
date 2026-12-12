import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { ListingProduct } from "@/lib/catalog/listing";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { compactCode, tokenize } from "./text";

/** One published product with what search results show and what the built-in search matches on. */
export type SearchDoc = ListingProduct & {
  categoryId: string;
  /** Words of the name, brand (and its aliases) and model. */
  nameWords: string[];
  /** Words of the category, part number and short description. */
  otherWords: string[];
  /** EANs and part numbers, letters and digits only. */
  codes: string[];
};

/**
 * Every published product, cached until the catalogue changes. Search results always come
 * from here, so prices and stock are current even when the Meilisearch index lags behind.
 */
export async function getSearchCorpus(): Promise<SearchDoc[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const since = new Date(Date.now() - 30 * 86_400_000);
  const [rows, averages] = await Promise.all([
    db.product.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true, slug: true, name: true, model: true, mpn: true, shortDescription: true, imageUrl: true, specs: true,
        lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true, releasedAt: true, categoryId: true,
        category: { select: { slug: true, name: true, shortName: true } },
        brand: { select: { slug: true, name: true, aliases: true } },
        identifiers: { where: { type: { in: ["EAN", "MPN"] } }, select: { type: true, value: true } },
      },
    }),
    db.productPriceDaily.groupBy({ by: ["productId"], where: { day: { gte: since } }, _avg: { lowestTotal: true } }),
  ]);
  const avg = new Map(averages.map((a) => [a.productId, a._avg.lowestTotal]));

  return rows.map((p) => {
    const a = avg.get(p.id);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      categoryId: p.categoryId,
      categorySlug: p.category.slug,
      brandSlug: p.brand?.slug ?? null,
      brandName: p.brand?.name ?? null,
      imageUrl: p.imageUrl,
      specs: (p.specs ?? {}) as Record<string, unknown>,
      lowestTotal: p.lowestTotal,
      lowestEver: p.lowestEver,
      offerCount: p.offerCount,
      inStockCount: p.inStockCount,
      avg30: a != null ? Math.round(a) : null,
      releasedAt: p.releasedAt?.getTime() ?? null,
      nameWords: [...new Set(tokenize([p.name, p.brand?.name, ...(p.brand?.aliases ?? []), p.model].filter(Boolean).join(" ")))],
      otherWords: [...new Set(tokenize([p.category.name, p.category.shortName, p.mpn, p.shortDescription].filter(Boolean).join(" ")))],
      codes: [
        ...new Set(
          [p.mpn, p.model, ...p.identifiers.map((i) => (i.type === "MPN" ? i.value.split(":").slice(1).join(":") : i.value))]
            .filter((v): v is string => Boolean(v))
            .map(compactCode)
            .filter((v) => v.length >= 4),
        ),
      ],
    };
  });
}
