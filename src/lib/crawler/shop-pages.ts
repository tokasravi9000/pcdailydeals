import "server-only";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { cleanUrl, TRACKING_PARAMS, urlKey } from "@/lib/feeds/normalize";
import { enqueueImport, feedQueue } from "@/lib/feeds/queue";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";
import { parseCrawlerConfig, type CrawlerConfig } from "./config";
import { LINKS_ADAPTER, linkShopPageOffers } from "./links";
import { runCrawl } from "./run";

export { isLinksCrawler, LINKS_ADAPTER } from "./links";

/**
 * "Shop pages": an admin links a product to its page at each shop (ProductShopLink). Every shop
 * with links gets one automatic crawler source (adapter "crawler-links") whose URL list is
 * rebuilt from the links. Its offers are linked to the products before the matcher runs, so
 * no matching is needed. Fetching, robots.txt and speed limits are the normal crawler's.
 */
const ACTIVE_RUN_MS = 3 * 3_600_000;

export class ShopPageError extends Error {}

const hostKey = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** The shop's automatic crawler, created on first use. */
async function shopCrawler(shopId: string) {
  const existing = await db.source.findFirst({ where: { type: "CRAWLER", adapter: LINKS_ADAPTER, shopId } });
  if (existing) return existing;
  const shop = await db.shop.findUniqueOrThrow({ where: { id: shopId }, select: { name: true } });
  return db.source.create({
    data: {
      name: `Shop pages — ${shop.name}`,
      type: "CRAWLER",
      adapter: LINKS_ADAPTER,
      shopId,
      enabled: true,
      config: { urls: [], browser: false } satisfies CrawlerConfig as unknown as Prisma.InputJsonValue,
    },
  });
}

/**
 * Rebuilds a shop crawler's URL list from the links (oldest first, so run-log line numbers stay
 * stable). `urlsChangedAt` in the config tells which runs used the current list (for per-page errors).
 */
export async function syncShopCrawler(shopId: string) {
  const source = await shopCrawler(shopId);
  const links = await db.productShopLink.findMany({ where: { shopId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { url: true } });
  const urls = links.map((l) => l.url);
  const raw = (source.config ?? {}) as Record<string, unknown>;
  const current = parseCrawlerConfig(raw).urls;
  const enabled = urls.length > 0;
  if (current.length === urls.length && current.every((u, i) => u === urls[i]) && source.enabled === enabled) return source;
  const config = { ...parseCrawlerConfig(raw), urls, urlsChangedAt: new Date().toISOString() };
  return db.source.update({ where: { id: source.id }, data: { config: config as unknown as Prisma.InputJsonValue, enabled } });
}

/** When the shop crawler's URL list last changed (runs started before that used another list). */
export function urlsChangedAt(config: unknown): Date | null {
  const v = (config as { urlsChangedAt?: unknown } | null)?.urlsChangedAt;
  return typeof v === "string" ? new Date(v) : null;
}

/**
 * The plain product page for a link copied from a shop: search, tracking and affiliate bits removed
 * (affiliate tags are added at click time from the shop's template). Keeps robots.txt happy, e.g.
 * Flipkart blocks any address containing "search.flipkart.com".
 *   amazon.in/Some-Name/dp/B0CQ4JV8D5/ref=sr_1_1?crid=…  → amazon.in/dp/B0CQ4JV8D5
 *   flipkart.com/name/p/itm123?pid=ABC&lid=…&store=…    → flipkart.com/name/p/itm123?pid=ABC
 */
export function productPageUrl(input: string): string | null {
  const url = cleanUrl(input);
  if (!url) return null;
  const u = new URL(url);
  u.hash = "";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (/^amazon\.[a-z.]+$/.test(host)) {
    const asin = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i.exec(u.pathname)?.[1];
    if (asin) return `${u.origin}/dp/${asin.toUpperCase()}`;
  }
  if (host === "flipkart.com" && /\/p\/itm/i.test(u.pathname)) {
    const pid = u.searchParams.get("pid");
    u.search = pid ? `?pid=${encodeURIComponent(pid)}` : "";
    return u.toString();
  }
  for (const k of [...u.searchParams.keys()]) if (TRACKING_PARAMS.test(k)) u.searchParams.delete(k);
  return u.toString();
}

/** Validates and saves a link. Takes over the page if another crawler of this shop already reads it. */
export async function addShopPage(input: { productId: string; shopId: string; url: string }, userId: string) {
  const url = productPageUrl(input.url);
  if (!url) throw new ShopPageError("Enter the full page address, starting with https://");
  const host = new URL(url).host;
  const [product, shop] = await Promise.all([
    db.product.findUnique({ where: { id: input.productId }, select: { id: true, name: true } }),
    db.shop.findUnique({ where: { id: input.shopId }, select: { id: true, name: true, websiteUrl: true } }),
  ]);
  if (!product) throw new ShopPageError("Choose the product.");
  if (!shop) throw new ShopPageError("Choose the shop.");

  // The page must be on the shop's own website (www. ignored), so a link can't land on the wrong shop.
  let shopHost = "";
  try {
    shopHost = new URL(shop.websiteUrl).host;
  } catch {}
  if (shopHost && hostKey(shopHost) !== hostKey(host)) {
    throw new ShopPageError(`This page is on ${host}, but ${shop.name}'s website is ${shopHost}. Pick the right shop.`);
  }
  const policy = await db.domainPolicy.findUnique({ where: { domain: host }, select: { crawlAllowed: true } });
  if (!policy?.crawlAllowed) {
    throw new ShopPageError(`${host} isn't allowed for crawling yet. Allow it first in Crawler → 1. Allow domain (exactly “${host}”).`);
  }

  const key = urlKey(url);
  const [samePage, sameShop] = await Promise.all([
    db.productShopLink.findUnique({ where: { shopId_urlKey: { shopId: shop.id, urlKey: key } }, include: { product: { select: { name: true } } } }),
    db.productShopLink.findUnique({ where: { productId_shopId: { productId: product.id, shopId: shop.id } } }),
  ]);
  if (samePage) {
    throw new ShopPageError(samePage.productId === product.id ? "This page is already linked to this product." : `This page is already linked to “${samePage.product.name}”.`);
  }
  if (sameShop) throw new ShopPageError(`${product.name} already has a page at ${shop.name}. Remove that one first (one page per shop).`);

  // A feed of this shop already delivers this page: the feed keeps it up to date, not the crawler.
  const offers = await db.offer.findMany({
    where: { shopId: shop.id },
    select: { id: true, url: true, externalId: true, source: { select: { id: true, name: true, type: true, adapter: true, config: true } } },
  });
  const same = offers.filter((o) => urlKey(o.url) === key);
  const feed = same.find((o) => o.source.type !== "CRAWLER");
  if (feed) throw new ShopPageError(`This page already comes from the feed “${feed.source.name}”. Match that offer in the Matching queue instead.`);

  const link = await db.productShopLink.create({ data: { productId: product.id, shopId: shop.id, url, urlKey: key, createdById: userId } });
  const source = await syncShopCrawler(shop.id);

  // Another crawler of this shop reads the same page: move its offer (with its price history) here
  // and drop the address from that crawler, so the page is read once.
  const notes: string[] = [];
  for (const o of same.filter((x) => x.source.id !== source.id)) {
    const taken = await db.offer.findUnique({ where: { sourceId_externalId: { sourceId: source.id, externalId: key } }, select: { id: true } });
    if (!taken) await db.offer.update({ where: { id: o.id }, data: { sourceId: source.id, externalId: key } });
    const cfg = parseCrawlerConfig(o.source.config);
    const urls = cfg.urls.filter((u) => urlKey(u) !== key);
    await db.source.update({
      where: { id: o.source.id },
      data: { config: { ...cfg, urls } as unknown as Prisma.InputJsonValue, ...(urls.length ? {} : { enabled: false }) },
    });
    notes.push(urls.length ? `Moved from crawler “${o.source.name}”.` : `Moved from crawler “${o.source.name}”, which now has no pages and was switched off.`);
  }
  const touched = await linkShopPageOffers(source.id);
  return { link, product, shop, notes, touched };
}

/** Removes a link. Its offer is hidden (not deleted: clicks and price history stay). */
export async function removeShopPage(linkId: string) {
  const link = await db.productShopLink.findUnique({ where: { id: linkId } });
  if (!link) return null;
  await db.productShopLink.delete({ where: { id: linkId } });
  const source = await syncShopCrawler(link.shopId);
  await db.offer.updateMany({
    where: { sourceId: source.id, externalId: link.urlKey },
    data: { hidden: true, hiddenReason: "Removed from Shop pages" },
  });
  return link;
}

/**
 * Starts the shop crawlers. `productId` limits every run to that product's pages. Shops run side by
 * side (each domain keeps its own speed limit). Returns how many runs started and which shops were busy.
 */
export async function startShopPageRuns(opts: { productId?: string } = {}) {
  const links = await db.productShopLink.findMany({
    where: opts.productId ? { productId: opts.productId } : {},
    select: { shopId: true, url: true, shop: { select: { name: true } } },
  });
  const byShop = new Map<string, { name: string; urls: string[] }>();
  for (const l of links) {
    const e = byShop.get(l.shopId) ?? { name: l.shop.name, urls: [] };
    e.urls.push(l.url);
    byShop.set(l.shopId, e);
  }
  const started: { runId: string; sourceId: string; onlyUrls?: string[] }[] = [];
  const busy: string[] = [];
  for (const [shopId, { name, urls }] of byShop) {
    const source = await syncShopCrawler(shopId);
    const active = await db.sourceRun.findFirst({
      where: { sourceId: source.id, status: { in: ["QUEUED", "RUNNING"] }, startedAt: { gt: new Date(Date.now() - ACTIVE_RUN_MS) } },
      select: { id: true },
    });
    if (active) {
      busy.push(name);
      continue;
    }
    const run = await db.sourceRun.create({ data: { sourceId: source.id, status: "QUEUED" } });
    started.push({ runId: run.id, sourceId: source.id, onlyUrls: opts.productId ? urls : undefined });
  }

  if (feedQueue()) {
    for (const s of started) await enqueueImport(s.sourceId, s.runId, s.onlyUrls);
  } else if (started.length) {
    after(async () => {
      const results = await Promise.allSettled(started.map((s) => runCrawl(s.sourceId, { runId: s.runId, onlyUrls: s.onlyUrls })));
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          console.error("[shop pages]", r.reason);
          void db.sourceRun
            .update({ where: { id: started[i].runId }, data: { status: "FAILED", finishedAt: new Date(), message: String(r.reason).slice(0, 500) } })
            .catch(() => {});
        }
      });
      if (results.some((r) => r.status === "fulfilled" && (r.value.created || r.value.updated || r.value.vanished))) await notifyCatalogChanged();
    });
  }
  return { started: started.length, busy };
}

/** Sets the same schedule on every shop crawler ("" = by hand). */
export async function setShopPagesSchedule(schedule: string) {
  await db.source.updateMany({ where: { type: "CRAWLER", adapter: LINKS_ADAPTER }, data: { schedule: schedule || null } });
}
