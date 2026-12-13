import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { computeDeals } from "@/lib/deals/compute";
import { env } from "@/lib/env";
import { refreshProducts } from "@/lib/feeds/aggregate";
import type { ImportSummary } from "@/lib/feeds/import";
import { cleanUrl, normalizeGtin, urlKey, type RowError } from "@/lib/feeds/normalize";
import { matchOffers } from "@/lib/matching/engine";
import { CRAWL_LIMITS, parseCrawlerConfig } from "./config";
import { extractOffer, isBlockPage } from "./extract";
import { isLinksCrawler, linkShopPageOffers } from "./links";
import { FetchError, fetchPage, openBrowser, renderPage, type PageResponse } from "./fetch";
import { loadRobots, type RobotsState } from "./policy";

const MAX_ERRORS = 200;
const STALE_RUN_MS = 3 * 3_600_000;

/**
 * Next free time slot per domain in this process. Slots are reserved before waiting, so two
 * crawls of the same domain never come closer than the delay. (The worker runs one crawl at a time.)
 */
const nextSlot = new Map<string, number>();

async function waitForSlot(domain: string, delayMs: number) {
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(domain) ?? 0);
  nextSlot.set(domain, at + delayMs);
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

/**
 * Checks the product pages of a crawler source and updates its offers. Only for domains an
 * admin allowed; robots.txt decides per page; one request per domain every 10 s or slower.
 * Takes only price, stock and shipping (plus name and EAN to match the product).
 */
export async function runCrawl(sourceId: string, opts: { runId?: string; onlyUrls?: string[] } = {}): Promise<ImportSummary> {
  const source = await db.source.findUnique({ where: { id: sourceId }, include: { shop: true } });
  if (!source || source.type !== "CRAWLER") throw new Error(`Crawler source ${sourceId} not found`);

  const busy = await db.sourceRun.findFirst({
    where: { sourceId, status: "RUNNING", startedAt: { gt: new Date(Date.now() - STALE_RUN_MS) }, id: opts.runId ? { not: opts.runId } : undefined },
  });
  const run = opts.runId
    ? await db.sourceRun.update({ where: { id: opts.runId }, data: { status: "RUNNING", startedAt: new Date() } })
    : await db.sourceRun.create({ data: { sourceId, status: "RUNNING" } });

  const s: ImportSummary = {
    runId: run.id, status: "RUNNING", rowsRead: 0, created: 0, updated: 0, unchanged: 0, failed: 0, vanished: 0,
    duplicates: 0, skipped: 0, matched: 0, review: 0, message: null,
  };
  const errors: RowError[] = [];
  const linksCrawler = isLinksCrawler(source);
  const fail = (row: number, field: string, message: string) => {
    s.failed++;
    if (errors.length < MAX_ERRORS) errors.push({ row, field, message });
  };
  const progress = () =>
    db.sourceRun.update({
      where: { id: run.id },
      data: {
        rowsRead: s.rowsRead, created: s.created, updated: s.updated, unchanged: s.unchanged, failed: s.failed,
        vanished: s.vanished, duplicates: s.duplicates, errors: errors as unknown as Prisma.InputJsonValue,
      },
    });

  if (busy) {
    s.status = "FAILED";
    s.message = "Another run of this crawler is still going.";
    await db.sourceRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), message: s.message } });
    return s;
  }

  const touched = new Set<string>();
  let browser: Awaited<ReturnType<typeof openBrowser>> | null = null;
  try {
    const shop = source.shop;
    if (!shop) throw new Error("Choose the shop this crawler belongs to.");
    const config = parseCrawlerConfig(source.config);
    const urls = config.urls.slice(0, CRAWL_LIMITS.maxUrlsPerSource);
    if (!urls.length) throw new Error("Add at least one product page URL.");

    const existing = new Map(
      (await db.offer.findMany({ where: { sourceId }, select: { id: true, externalId: true, rowHash: true, price: true, shipping: true, stock: true, productId: true, title: true } })).map(
        (o) => [o.externalId, o],
      ),
    );
    // One offer per product per shop: the same page from another source of this shop is left alone.
    const elsewhere = new Set(
      (await db.offer.findMany({ where: { shopId: shop.id, sourceId: { not: sourceId } }, select: { url: true } })).map((o) => urlKey(o.url)),
    );

    // Group by domain, keeping the order of the list.
    const byDomain = new Map<string, { row: number; url: URL }[]>();
    // "Check now" for one product reads only its pages; line numbers stay those of the full list.
    const only = opts.onlyUrls ? new Set(opts.onlyUrls.map(urlKey)) : null;
    urls.forEach((raw, i) => {
      if (only && !only.has(urlKey(raw))) return;
      const clean = cleanUrl(raw);
      if (!clean) return fail(i + 1, "url", `Not a valid http(s) address: ${raw.slice(0, 120)}`);
      const u = new URL(clean);
      byDomain.set(u.host, [...(byDomain.get(u.host) ?? []), { row: i + 1, url: u }]);
    });

    /** Final page address (after redirects) → list row, so two links to one page make one offer. */
    const readPages = new Map<string, number>();
    const minDelay = env.FEED_ALLOW_PRIVATE_URLS ? CRAWL_LIMITS.devMinDelayMs : CRAWL_LIMITS.minDelayMs;
    const notes: string[] = [];

    for (const [domain, pages] of byDomain) {
      const policy = await db.domainPolicy.findUnique({ where: { domain } });
      if (!policy?.crawlAllowed) {
        for (const p of pages) fail(p.row, "domain", `${domain} is not allowed for crawling. Allow it in Admin → Crawler after checking the shop's terms.`);
        continue;
      }
      const robots: RobotsState = await loadRobots(domain, pages[0].url.protocol as "http:" | "https:");
      if (robots.status === "unreachable") {
        for (const p of pages) fail(p.row, "robots", robots.detail);
        continue;
      }
      const delay = Math.max(minDelay, policy.crawlDelayMs, (robots.robots.crawlDelay ?? 0) * 1000);
      const allowedPages = pages.slice(0, policy.maxPagesPerRun);
      if (pages.length > allowedPages.length) {
        notes.push(`${pages.length - allowedPages.length} pages of ${domain} skipped: the limit is ${policy.maxPagesPerRun} per run.`);
        s.skipped += pages.length - allowedPages.length;
      }

      for (const { row, url: start } of allowedPages) {
        s.rowsRead++;
        const key = urlKey(start.toString());
        if (elsewhere.has(key)) {
          s.duplicates++;
          if (errors.length < MAX_ERRORS) errors.push({ row, field: "duplicate", message: `${shop.name} already has this page from another source; skipped.` });
          continue;
        }

        // Follow redirects by hand: every hop must stay on an allowed domain and pass robots.txt.
        let url = start;
        let res: PageResponse | null = null;
        let problem: [string, string] | null = null;
        for (let hop = 0; hop < 5 && !res && !problem; hop++) {
          if (!robots.robots.isAllowed(url.pathname + url.search)) {
            problem = ["robots", `robots.txt does not allow ${url.pathname}${url.search}; skipped.`];
            break;
          }
          await waitForSlot(url.host, delay);
          try {
            const r = config.browser ? await renderPage((browser ??= await openBrowser()), url) : await fetchPage(url);
            if (r.location) {
              const next = new URL(r.location, url);
              if (next.host !== domain) problem = ["fetch", `Redirects to another domain (${next.host}); skipped.`];
              else url = next;
            } else res = r;
          } catch (e) {
            problem = ["fetch", e instanceof FetchError || e instanceof Error ? e.message : String(e)];
          }
        }
        if (problem) {
          fail(row, problem[0], problem[1]);
          continue;
        }
        if (!res) {
          fail(row, "fetch", "Too many redirects.");
          continue;
        }

        const finalKey = urlKey(url.toString());
        const firstRow = readPages.get(finalKey);
        if (firstRow !== undefined) {
          s.duplicates++;
          if (errors.length < MAX_ERRORS) errors.push({ row, field: "duplicate", message: `Leads to the same page as #${firstRow}; skipped.` });
          continue;
        }
        readPages.set(finalKey, row);

        const ex = existing.get(key);
        if (res.status === 404 || res.status === 410) {
          // The shop removed the page: the offer is gone.
          if (ex && ex.stock !== "OUT_OF_STOCK") {
            await db.offer.update({ where: { id: ex.id }, data: { stock: "OUT_OF_STOCK", rowHash: null, priceChangedAt: new Date() } });
            await db.offerPriceChange.create({ data: { offerId: ex.id, price: ex.price, shipping: ex.shipping, total: ex.price + (ex.shipping ?? 0), stock: "OUT_OF_STOCK" } });
            if (ex.productId) touched.add(ex.productId);
            s.vanished++;
          }
          fail(row, "gone", `The page answered HTTP ${res.status} (removed).`);
          continue;
        }
        if (res.status !== 200) {
          fail(row, "fetch", `The page answered HTTP ${res.status}.`);
          continue;
        }
        if (res.contentType && !/html|xml/i.test(res.contentType)) {
          fail(row, "fetch", `Not a web page (${res.contentType.split(";")[0]}).`);
          continue;
        }

        const x = extractOffer(res.body, { price: config.priceSelector, stock: config.stockSelector, shipping: config.shippingSelector, title: config.titleSelector });
        if (x.price === null) {
          fail(
            row,
            "price",
            x.foreignCurrency
              ? `The page shows a price in ${x.foreignCurrency}, not rupees.`
              : isBlockPage(res.body)
                ? "The shop showed a robot check (captcha) instead of the product page: it blocks automated visits from this server."
                : linksCrawler
                  ? "No price found on the page. Check the link opens the product (not a search or list page) and that the product is in stock."
                  : config.browser
                    ? "No price found. Add a price selector in the crawler settings."
                    : "No price found. Add a price selector, or tick “needs a browser” if the shop shows prices with JavaScript.",
          );
          continue;
        }

        const now = new Date();
        const hash = createHash("sha1").update(JSON.stringify([x.price, x.shipping, x.stock, x.title, x.ean, x.mpn])).digest("base64url");
        if (ex && ex.rowHash === hash) {
          await db.offer.update({ where: { id: ex.id }, data: { lastSeenAt: now } });
          s.unchanged++;
          continue;
        }
        const shipping = x.shipping;
        const est = shipping ?? (shop.freeShippingFrom !== null && x.price >= shop.freeShippingFrom ? 0 : (shop.defaultShipping ?? 0));
        const total = x.price + est;
        const fields = {
          shopId: shop.id,
          title: x.title ?? ex?.title ?? start.toString().slice(0, 300),
          brandRaw: x.brand,
          ean: x.ean ? normalizeGtin(x.ean) : null,
          mpn: x.mpn,
          url: start.toString(),
          price: x.price,
          shipping,
          total,
          stock: x.stock,
          rowHash: hash,
          lastSeenAt: now,
        };
        if (ex) {
          const changed = ex.price !== x.price || ex.shipping !== shipping || ex.stock !== x.stock;
          await db.offer.update({ where: { id: ex.id }, data: { ...fields, ...(changed ? { priceChangedAt: now } : {}) } });
          if (changed) await db.offerPriceChange.create({ data: { offerId: ex.id, price: x.price, shipping, total, stock: x.stock, recordedAt: now } });
          if (ex.productId) touched.add(ex.productId);
          Object.assign(ex, { rowHash: hash, price: x.price, shipping, stock: x.stock });
          s.updated++;
        } else {
          const o = await db.offer.create({ data: { ...fields, sourceId, externalId: key, firstSeenAt: now, priceChangedAt: now }, select: { id: true } });
          await db.offerPriceChange.create({ data: { offerId: o.id, price: x.price, shipping, total, stock: x.stock, recordedAt: now } });
          existing.set(key, { id: o.id, externalId: key, rowHash: hash, price: x.price, shipping, stock: x.stock, productId: null, title: fields.title });
          s.created++;
        }
        if (s.rowsRead % 10 === 0) await progress();
      }
    }

    // Shop pages (Admin → Shop pages) belong to a known product: link them before the matcher looks.
    if (isLinksCrawler(source)) for (const id of await linkShopPageOffers(sourceId)) touched.add(id);
    // New pages are matched like feed rows (EAN, part number, title).
    const m = await matchOffers({ sourceId });
    s.matched = m.auto;
    s.review = m.review;
    for (const id of m.touched) touched.add(id);
    await refreshProducts(touched);
    if (touched.size) await computeDeals().catch((e) => console.error("[deals]", e instanceof Error ? e.message : e));

    const ok = s.created + s.updated + s.unchanged;
    s.status = ok === 0 && s.failed > 0 ? "FAILED" : s.failed > 0 ? "PARTIAL" : "SUCCESS";
    s.message =
      [
        `${ok} of ${s.rowsRead} pages read.`,
        s.matched ? `${s.matched} matched to products automatically.` : null,
        s.review ? `${s.review} wait in the matching queue.` : null,
        ...notes,
      ]
        .filter(Boolean)
        .join(" ") || null;
  } catch (e) {
    s.status = "FAILED";
    s.message = (e instanceof Error ? e.message : String(e)).slice(0, 1000);
    console.error(`[crawl] source ${sourceId}`, e);
    await refreshProducts(touched).catch(() => {});
  } finally {
    await browser?.close().catch(() => {});
  }

  const finishedAt = new Date();
  await db.$transaction([
    db.sourceRun.update({
      where: { id: run.id },
      data: {
        status: s.status, finishedAt, message: s.message, rowsRead: s.rowsRead, created: s.created, updated: s.updated,
        unchanged: s.unchanged, failed: s.failed, vanished: s.vanished, duplicates: s.duplicates,
        errors: errors as unknown as Prisma.InputJsonValue,
      },
    }),
    db.source.update({ where: { id: sourceId }, data: { lastRunAt: finishedAt, lastStatus: s.status } }),
  ]);
  return s;
}

