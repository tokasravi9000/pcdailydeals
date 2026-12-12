import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

import { CATALOG_TAG } from "./tags";

export async function getSiteStats() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const [products, shops, offers] = await Promise.all([
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.shop.count({ where: { active: true } }),
    db.offer.count({ where: { hidden: false, productId: { not: null } } }),
  ]);
  return { products, shops, offers };
}

/** Home page: for each category that has products, its spec fields for cards and 4 products. */
export async function getHomeSections(perCategory = 4) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const categories = await db.category.findMany({
    where: { active: true, products: { some: { status: "PUBLISHED" } } },
    orderBy: [{ parent: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      icon: true,
      isDigital: true,
      specFields: {
        where: { showInCard: true },
        orderBy: { sortOrder: "asc" },
        select: { key: true, label: true, type: true, unit: true },
      },
      products: {
        where: { status: "PUBLISHED", lowestTotal: { not: null } },
        orderBy: [{ inStockCount: "desc" }, { offerCount: "desc" }, { lowestTotal: "asc" }],
        take: perCategory,
        select: {
          id: true,
          slug: true,
          name: true,
          imageUrl: true,
          specs: true,
          lowestTotal: true,
          lowestEver: true,
          offerCount: true,
          inStockCount: true,
          brand: { select: { name: true } },
        },
      },
    },
  });
  return categories.map((c) => ({
    ...c,
    products: c.products.map(({ brand, specs, ...p }) => ({
      ...p,
      specs: (specs ?? {}) as Record<string, unknown>,
      brandName: brand?.name ?? null,
      categorySlug: c.slug,
    })),
  }));
}

export async function getCopyrightYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}
