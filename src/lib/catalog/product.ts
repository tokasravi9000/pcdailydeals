import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { CardProduct } from "@/components/product/product-card";
import { CATALOG_TAG } from "./tags";

const DAY = 86_400_000;

export async function getProductPage(categoryId: string, slug: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const product = await db.product.findUnique({
    where: { categoryId_slug: { categoryId, slug } },
    select: {
      id: true, slug: true, name: true, model: true, specs: true, imageUrl: true, status: true, type: true,
      shortDescription: true, description: true, variantGroupId: true,
      metaTitle: true, metaDescription: true, canonicalUrl: true, ogImageUrl: true, noindex: true,
      lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true, pricesUpdatedAt: true,
      categoryId: true, mergedInto: { select: { slug: true, category: { select: { slug: true } } } },
      brand: { select: { id: true, slug: true, name: true } },
      identifiers: { select: { type: true, value: true } },
    },
  });
  if (!product) return null;

  const now = Date.now();
  const [offers, history] = await Promise.all([
    db.offer.findMany({
      where: { productId: product.id, hidden: false, shop: { active: true } },
      select: {
        id: true, price: true, shipping: true, total: true, stock: true, deliveryDays: true, condition: true, sellerType: true,
        overridePrice: true, overrideUntil: true, sellerName: true, digitalRegion: true, lastSeenAt: true,
        shop: {
          select: {
            id: true, slug: true, name: true, logoUrl: true, rating: true, ratingCount: true, ratingSource: true,
            city: true, kind: true, digitalSellerType: true, freeShippingFrom: true,
          },
        },
      },
    }),
    db.productPriceDaily.findMany({
      where: { productId: product.id, day: { gte: new Date(now - 365 * DAY) } },
      orderBy: { day: "asc" },
      select: { day: true, lowestTotal: true, avgTotal: true, offerCount: true, lowestShopId: true },
    }),
  ]);

  // A manual admin price wins over the feed until it expires.
  const effective = offers
    .map((o) => {
      const overridden = o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil.getTime() > now);
      const price = overridden ? o.overridePrice! : o.price;
      return { ...o, price, total: price + (o.shipping ?? 0), overridden };
    })
    .sort(
      (a, b) =>
        // Public ranking rule (see /how-we-rank): in stock first, then total price, then shop name. Commission plays no part.
        Number(a.stock === "OUT_OF_STOCK") - Number(b.stock === "OUT_OF_STOCK") || a.total - b.total || a.shop.name.localeCompare(b.shop.name),
    );

  return { product, offers: effective, history };
}

export type ProductPageData = NonNullable<Awaited<ReturnType<typeof getProductPage>>>;
export type OfferRow = ProductPageData["offers"][number];

const cardSelect = {
  id: true, slug: true, name: true, imageUrl: true, specs: true,
  lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true,
  category: { select: { slug: true } },
  brand: { select: { name: true } },
} as const;

type CardRow = {
  id: string; slug: string; name: string; imageUrl: string | null; specs: unknown;
  lowestTotal: number | null; lowestEver: number | null; offerCount: number; inStockCount: number;
  category: { slug: string }; brand: { name: string } | null;
};

const toCard = (p: CardRow): CardProduct => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  imageUrl: p.imageUrl,
  specs: (p.specs ?? {}) as Record<string, unknown>,
  lowestTotal: p.lowestTotal,
  lowestEver: p.lowestEver,
  offerCount: p.offerCount,
  categorySlug: p.category.slug,
  brandName: p.brand?.name ?? null,
});

/**
 * Similar products in the same category: same values on the "match" spec fields
 * (chipset, capacity, socket…) count most, then a close price.
 */
export async function getSimilarProducts(
  productId: string,
  categoryId: string,
  matchKeys: string[],
  take = 4,
): Promise<CardProduct[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const [self, candidates] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: { specs: true, lowestTotal: true, brandId: true } }),
    db.product.findMany({
      where: { categoryId, status: "PUBLISHED", id: { not: productId }, lowestTotal: { not: null } },
      select: { ...cardSelect, brandId: true },
    }),
  ]);
  if (!self) return [];
  const mySpecs = (self.specs ?? {}) as Record<string, unknown>;
  const myPrice = self.lowestTotal ?? 0;

  const scored = candidates.map((c) => {
    const specs = (c.specs ?? {}) as Record<string, unknown>;
    const specScore = matchKeys.reduce((s, k) => s + (mySpecs[k] !== undefined && JSON.stringify(specs[k]) === JSON.stringify(mySpecs[k]) ? 1 : 0), 0);
    const priceScore = myPrice && c.lowestTotal ? 1 - Math.min(1, Math.abs(Math.log(c.lowestTotal / myPrice))) : 0;
    const brandScore = c.brandId && c.brandId === self.brandId ? 0.2 : 0;
    return { c, score: specScore * 1.5 + priceScore * 2 + brandScore + (c.inStockCount > 0 ? 0.3 : 0) };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, take)
    .map(({ c }) => toCard(c));
}

export async function getMoreFromBrand(brandId: string, excludeIds: string[], take = 4): Promise<CardProduct[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const rows = await db.product.findMany({
    where: { brandId, status: "PUBLISHED", id: { notIn: excludeIds }, lowestTotal: { not: null } },
    orderBy: [{ inStockCount: "desc" }, { offerCount: "desc" }, { lowestTotal: "asc" }],
    take,
    select: cardSelect,
  });
  return rows.map(toCard);
}

/**
 * What the admin added by hand: image gallery, variants of the same model, related and
 * compatible products. Only published products are linked.
 */
export async function getProductExtras(productId: string, variantGroupId: string | null) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const [images, variants, relations, compatibleBack] = await Promise.all([
    db.productImage.findMany({ where: { productId }, orderBy: { sortOrder: "asc" }, select: { key: true, alt: true, width: true, height: true } }),
    variantGroupId
      ? db.product.findMany({
          where: { variantGroupId, status: "PUBLISHED" },
          orderBy: [{ lowestTotal: { sort: "asc", nulls: "last" } }, { name: "asc" }],
          select: { id: true, name: true, slug: true, lowestTotal: true, category: { select: { slug: true } } },
        })
      : Promise.resolve([]),
    db.productRelation.findMany({
      where: { productId, related: { status: "PUBLISHED" } },
      orderBy: { sortOrder: "asc" },
      select: { type: true, related: { select: cardSelect } },
    }),
    // COMPATIBLE is stored both ways, but older rows may exist only on the other side.
    db.productRelation.findMany({
      where: { relatedId: productId, type: "COMPATIBLE", product: { status: "PUBLISHED" } },
      select: { product: { select: cardSelect } },
    }),
  ]);
  const compatible = new Map<string, CardProduct>();
  for (const r of relations) if (r.type === "COMPATIBLE") compatible.set(r.related.id, toCard(r.related));
  for (const r of compatibleBack) if (!compatible.has(r.product.id)) compatible.set(r.product.id, toCard(r.product));
  return {
    images: images.map((i) => ({ ...i, medium: `/uploads/${i.key}-medium.webp`, large: `/uploads/${i.key}-large.webp`, thumb: `/uploads/${i.key}-thumb.webp` })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, lowestTotal: v.lowestTotal, path: `/${v.category.slug}/${v.slug}` })),
    related: relations.filter((r) => r.type === "RELATED").map((r) => toCard(r.related)),
    compatible: [...compatible.values()],
  };
}
export type ProductExtras = Awaited<ReturnType<typeof getProductExtras>>;

/** Old product URL (renamed slug or moved category) → current URL of a published product. */
export async function getProductRedirect(path: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const r = await db.productRedirect.findUnique({
    where: { path },
    select: { product: { select: { slug: true, status: true, category: { select: { slug: true } } } } },
  });
  return r && r.product.status === "PUBLISHED" ? `/${r.product.category.slug}/${r.product.slug}` : null;
}

/** For generateStaticParams. */
export async function getAllProductRoutes() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const rows = await db.product.findMany({
    where: { status: "PUBLISHED" },
    select: { slug: true, category: { select: { slug: true } } },
  });
  return rows.map((r) => ({ category: r.category.slug, slug: r.slug }));
}
