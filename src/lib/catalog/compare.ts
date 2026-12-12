import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_TAG } from "./tags";

/** Products for the compare page, in the order asked for. Unknown or unpublished ids are dropped. */
export async function getCompareProducts(ids: string[]) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const rows = await db.product.findMany({
    where: { id: { in: ids }, status: "PUBLISHED" },
    select: {
      id: true, slug: true, name: true, imageUrl: true, specs: true, categoryId: true, releasedAt: true,
      lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true,
      category: { select: { slug: true } },
      brand: { select: { name: true } },
      offers: {
        where: { hidden: false, shop: { active: true } },
        select: {
          id: true, price: true, shipping: true, stock: true, overridePrice: true, overrideUntil: true,
          shop: { select: { name: true, slug: true } },
        },
      },
    },
  });

  const now = Date.now();
  const byId = new Map(
    rows.map((p) => {
      // Same rule as the product page: a manual admin price wins until it expires; in stock first.
      const best = p.offers
        .map((o) => {
          const price = o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil.getTime() > now) ? o.overridePrice : o.price;
          return { id: o.id, shop: o.shop, total: price + (o.shipping ?? 0), inStock: o.stock !== "OUT_OF_STOCK" };
        })
        .sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.total - b.total)[0];
      const { offers, ...rest } = p;
      void offers;
      return [p.id, { ...rest, specs: (p.specs ?? {}) as Record<string, unknown>, best: best ?? null }] as const;
    }),
  );
  return ids.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
}

export type CompareProduct = Awaited<ReturnType<typeof getCompareProducts>>[number];
