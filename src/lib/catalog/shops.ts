import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_TAG } from "./tags";

const shopSelect = {
  id: true, slug: true, name: true, logoUrl: true, websiteUrl: true, kind: true, digitalSellerType: true,
  rating: true, ratingCount: true, ratingSource: true, description: true, city: true, gstin: true,
  defaultShipping: true, freeShippingFrom: true, defaultDeliveryDays: true,
} as const;

/** Offers that appear on the site: visible, and linked to a published product. */
const listed = { hidden: false, product: { status: "PUBLISHED" as const } };

/** Active shops with how many products they list, for /shops. */
export async function getShops() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const [shops, counts, inStock] = await Promise.all([
    db.shop.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: shopSelect }),
    db.offer.groupBy({ by: ["shopId"], where: listed, _count: { _all: true } }),
    db.offer.groupBy({ by: ["shopId"], where: { ...listed, stock: { not: "OUT_OF_STOCK" } }, _count: { _all: true } }),
  ]);
  const total = new Map(counts.map((c) => [c.shopId, c._count._all]));
  const stocked = new Map(inStock.map((c) => [c.shopId, c._count._all]));
  return shops
    .map((s) => ({ ...s, productCount: total.get(s.id) ?? 0, inStockCount: stocked.get(s.id) ?? 0 }))
    .sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name));
}

export async function getShopBySlug(slug: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  return db.shop.findFirst({ where: { slug, active: true }, select: shopSelect });
}

/** Everything a shop lists, with its own price next to the lowest price anywhere. */
export async function getShopProducts(shopId: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const rows = await db.offer.findMany({
    where: { shopId, ...listed },
    select: {
      id: true, price: true, shipping: true, stock: true, overridePrice: true, overrideUntil: true, deliveryDays: true,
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

  const now = Date.now();
  return rows.flatMap((o) => {
    const p = o.product;
    if (!p) return [];
    const price = o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil.getTime() > now) ? o.overridePrice : o.price;
    const total = price + (o.shipping ?? 0);
    const inStock = o.stock !== "OUT_OF_STOCK";
    return [
      {
        offerId: o.id,
        total,
        inStock,
        stock: o.stock,
        deliveryDays: o.deliveryDays,
        /** This shop has the lowest in-stock price on the site (ties count). */
        cheapest: inStock && p.lowestTotal !== null && total <= p.lowestTotal,
        product: {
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
        },
      },
    ];
  });
}

export type ShopProduct = Awaited<ReturnType<typeof getShopProducts>>[number];
