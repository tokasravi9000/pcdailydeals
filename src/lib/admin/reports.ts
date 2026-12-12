import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Click reports. Days are counted in India time. Bot clicks are always left out of the numbers
 * (and counted separately). Revenue is an estimate:
 *   order value of the click (offer total) × shop conversion rate × shop commission rate.
 */

export const REPORT_RANGES = [7, 30, 90, 365] as const;
const IST_DAY = Prisma.sql`(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date`;

/** Start of the range: midnight India time, `days - 1` days before today. */
export function rangeStart(days: number) {
  const nowIst = new Date(Date.now() + 5.5 * 3_600_000);
  const todayIst = Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate());
  return new Date(todayIst - (days - 1) * 86_400_000 - 5.5 * 3_600_000);
}

type ShopRates = { id: string; name: string; slug: string; commissionRate: number | null; conversionRate: number | null };
const est = (sumTotal: number, shop: ShopRates | undefined) =>
  shop?.commissionRate && shop.conversionRate ? Math.round(sumTotal * shop.commissionRate * shop.conversionRate) : 0;

export async function getClickReport(days: number, shopId?: string) {
  const since = rangeStart(days);
  const shopFilter = shopId ? Prisma.sql`AND "shopId" = ${shopId}` : Prisma.empty;
  const base = Prisma.sql`FROM "Click" WHERE "createdAt" >= ${since} AND "isBot" = false ${shopFilter}`;

  const [shopsRaw, perShopDay, topProducts, topPages, bots, uniqueTotal] = await Promise.all([
    db.shop.findMany({ select: { id: true, name: true, slug: true, commissionRate: true, conversionRate: true } }),
    db.$queryRaw<{ day: Date; shopId: string; clicks: bigint; visitors: bigint; sum: bigint }[]>`
      SELECT ${IST_DAY} AS day, "shopId", COUNT(*) AS clicks, COUNT(DISTINCT "visitorHash") AS visitors, COALESCE(SUM("total"), 0) AS sum
      ${base} GROUP BY 1, 2 ORDER BY 1`,
    db.$queryRaw<{ productId: string; shopId: string; clicks: bigint; sum: bigint }[]>`
      SELECT "productId", "shopId", COUNT(*) AS clicks, COALESCE(SUM("total"), 0) AS sum
      ${base} AND "productId" IS NOT NULL GROUP BY 1, 2`,
    db.$queryRaw<{ path: string; clicks: bigint }[]>`
      SELECT COALESCE("pagePath", '(unknown)') AS path, COUNT(*) AS clicks ${base} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    db.click.count({ where: { createdAt: { gte: since }, isBot: true, ...(shopId ? { shopId } : {}) } }),
    // The visitor hash changes daily, so this counts visitor-days.
    db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(DISTINCT ("visitorHash", ${IST_DAY})) AS n ${base}`,
  ]);

  const shops: ShopRates[] = shopsRaw.map((s) => ({
    id: s.id, name: s.name, slug: s.slug,
    commissionRate: s.commissionRate === null ? null : Number(s.commissionRate),
    conversionRate: s.conversionRate === null ? null : Number(s.conversionRate),
  }));
  const shopById = new Map(shops.map((s) => [s.id, s]));

  // Daily series with empty days filled in.
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);
  const daily = new Map<string, { day: string; clicks: number; revenue: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(since.getTime() + 5.5 * 3_600_000 + i * 86_400_000);
    const k = d.toISOString().slice(0, 10);
    daily.set(k, { day: k, clicks: 0, revenue: 0 });
  }
  const byShop = new Map<string, { shop: ShopRates; clicks: number; visitors: number; sum: number; revenue: number }>();
  for (const r of perShopDay) {
    const shop = shopById.get(r.shopId);
    const clicks = Number(r.clicks);
    const sum = Number(r.sum);
    const revenue = est(sum, shop);
    const d = daily.get(dayKey(r.day));
    if (d) {
      d.clicks += clicks;
      d.revenue += revenue;
    }
    const s = byShop.get(r.shopId) ?? { shop: shop ?? { id: r.shopId, name: "(deleted shop)", slug: "", commissionRate: null, conversionRate: null }, clicks: 0, visitors: 0, sum: 0, revenue: 0 };
    s.clicks += clicks;
    s.visitors += Number(r.visitors);
    s.sum += sum;
    s.revenue += revenue;
    byShop.set(r.shopId, s);
  }

  const prodAgg = new Map<string, { clicks: number; sum: number; revenue: number }>();
  for (const r of topProducts) {
    const p = prodAgg.get(r.productId) ?? { clicks: 0, sum: 0, revenue: 0 };
    p.clicks += Number(r.clicks);
    p.sum += Number(r.sum);
    p.revenue += est(Number(r.sum), shopById.get(r.shopId));
    prodAgg.set(r.productId, p);
  }
  const topIds = [...prodAgg.entries()].sort((a, b) => b[1].clicks - a[1].clicks).slice(0, 15);
  const names = await db.product.findMany({
    where: { id: { in: topIds.map(([id]) => id) } },
    select: { id: true, name: true, slug: true, category: { select: { slug: true } } },
  });
  const nameById = new Map(names.map((n) => [n.id, n]));

  const shopRows = [...byShop.values()].sort((a, b) => b.clicks - a.clicks);
  const totals = shopRows.reduce((t, s) => ({ clicks: t.clicks + s.clicks, sum: t.sum + s.sum, revenue: t.revenue + s.revenue }), { clicks: 0, sum: 0, revenue: 0 });

  return {
    since,
    days,
    totals: { ...totals, visitors: Number(uniqueTotal[0]?.n ?? 0), bots },
    daily: [...daily.values()],
    shops: shopRows,
    products: topIds.map(([id, v]) => ({ id, product: nameById.get(id) ?? null, ...v })),
    pages: topPages.map((p) => ({ path: p.path, clicks: Number(p.clicks) })),
    shopList: shops.map((s) => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name)),
    missingRates: shopRows.filter((s) => !s.shop.commissionRate || !s.shop.conversionRate).map((s) => s.shop.name),
  };
}

/** Rows for the CSV download: one per day and shop. */
export async function getClickCsvRows(days: number, shopId?: string) {
  const since = rangeStart(days);
  const shopFilter = shopId ? Prisma.sql`AND c."shopId" = ${shopId}` : Prisma.empty;
  const rows = await db.$queryRaw<{ day: Date; shop: string; commission: Prisma.Decimal | null; conversion: Prisma.Decimal | null; clicks: bigint; visitors: bigint; sum: bigint; bots: bigint }[]>`
    SELECT ((c."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date AS day, s."name" AS shop,
           s."commissionRate" AS commission, s."conversionRate" AS conversion,
           COUNT(*) FILTER (WHERE NOT c."isBot") AS clicks,
           COUNT(DISTINCT c."visitorHash") FILTER (WHERE NOT c."isBot") AS visitors,
           COALESCE(SUM(c."total") FILTER (WHERE NOT c."isBot"), 0) AS sum,
           COUNT(*) FILTER (WHERE c."isBot") AS bots
    FROM "Click" c JOIN "Shop" s ON s."id" = c."shopId"
    WHERE c."createdAt" >= ${since} ${shopFilter}
    GROUP BY 1, 2, 3, 4 ORDER BY 1, 2`;
  return rows.map((r) => {
    const sum = Number(r.sum);
    const commission = r.commission === null ? null : Number(r.commission);
    const conversion = r.conversion === null ? null : Number(r.conversion);
    return {
      day: r.day.toISOString().slice(0, 10),
      shop: r.shop,
      clicks: Number(r.clicks),
      visitors: Number(r.visitors),
      botClicks: Number(r.bots),
      orderValuePaise: sum,
      commissionRate: commission,
      conversionRate: conversion,
      estRevenuePaise: commission && conversion ? Math.round(sum * commission * conversion) : 0,
    };
  });
}
