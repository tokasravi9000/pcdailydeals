import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { RunStatus, StockStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { matchOffers } from "@/lib/matching/engine";
import { refreshProducts } from "./aggregate";
import { computeDeals } from "@/lib/deals/compute";
import { parseCategoryMapping, parseFeedConfig, parseMapping } from "./config";
import { SKIP_CATEGORY } from "./fields";
import { FeedInputError, openFeed } from "./input";
import { normalizeRow, urlKey, type NormalizedOffer, type RowError } from "./normalize";
import { readRows } from "./readers";

const BATCH = 500;
const MAX_ERRORS = 200;
/** A run older than this that still says RUNNING crashed; a new run may start. */
const STALE_RUN_MS = 3 * 3_600_000;

export type ImportSummary = {
  runId: string;
  status: RunStatus;
  rowsRead: number;
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  vanished: number;
  duplicates: number;
  skipped: number;
  matched: number;
  /** Offers the title matcher put in the review queue. */
  review: number;
  message: string | null;
};

type Existing = {
  id: string;
  rowHash: string | null;
  price: number;
  shipping: number | null;
  stock: StockStatus;
  productId: string | null;
  matchStatus: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Imports one feed source: streams the rows, upserts offers in batches, records price
 * changes, marks offers that left the feed out of stock, auto-matches exact EANs and
 * refreshes the affected products. Safe to run again at any time (idempotent).
 */
export async function runImport(sourceId: string, opts: { runId?: string } = {}): Promise<ImportSummary> {
  const source = await db.source.findUnique({ where: { id: sourceId }, include: { shop: true } });
  if (!source) throw new Error(`Source ${sourceId} not found`);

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
  const pushError = (e: RowError) => {
    s.failed++;
    if (errors.length < MAX_ERRORS) errors.push(e);
  };
  /** Not an error: the row is fine, the shop just has this product already. */
  const pushDuplicate = (e: RowError) => {
    s.duplicates++;
    if (errors.length < MAX_ERRORS) errors.push({ ...e, field: "duplicate" });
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
    s.message = "Another import of this source is still running.";
    await db.sourceRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), message: s.message } });
    return s;
  }

  const touched = new Set<string>();
  try {
    const config = parseFeedConfig(source.config);
    const mapping = parseMapping(source.fieldMapping);
    const categoryMapping = parseCategoryMapping(source.categoryMapping);
    if (!mapping.title || !mapping.url || !mapping.price) {
      throw new FeedInputError("Map at least the Title, Product URL and Price fields before importing.");
    }

    // Fixed shop, or a shop-name column for multi-merchant feeds.
    const shops = source.shopId
      ? null
      : await db.shop.findMany({ where: { active: true }, select: { id: true, name: true, slug: true, defaultShipping: true, freeShippingFrom: true } });
    if (!source.shop && !mapping.shopName) throw new FeedInputError("Choose the shop of this feed, or map a Shop name column.");
    const shopByName = new Map<string, NonNullable<typeof shops>[number]>();
    for (const sh of shops ?? []) {
      shopByName.set(norm(sh.name), sh);
      shopByName.set(norm(sh.slug), sh);
    }

    const existing = new Map<string, Existing>(
      (
        await db.offer.findMany({
          where: { sourceId },
          select: { id: true, externalId: true, rowHash: true, price: true, shipping: true, stock: true, productId: true, matchStatus: true },
        })
      ).map(({ externalId, ...o }) => [externalId, o]),
    );
    const activeBefore = [...existing.values()].filter((o) => o.stock !== "OUT_OF_STOCK").length;

    // One offer per product per shop. Offers of the same shop from *other* sources (a second
    // feed, an older upload) block rows for the same EAN or URL — also when they are out of stock.
    // Only offers that dropped out of their feed (marked gone: out of stock, no row hash) don't block,
    // so switching a shop to a new feed works.
    const takenElsewhere = new Map<string, string>(); // "<shopId>|e|<ean>" or "<shopId>|u|<url key>" → source name
    const others = await db.offer.findMany({
      where: {
        sourceId: { not: sourceId },
        OR: [{ stock: { not: "OUT_OF_STOCK" } }, { rowHash: { not: null } }],
        ...(source.shopId ? { shopId: source.shopId } : {}),
      },
      select: { shopId: true, url: true, ean: true, source: { select: { name: true } } },
    });
    for (const o of others) {
      takenElsewhere.set(`${o.shopId}|u|${urlKey(o.url)}`, o.source.name);
      if (o.ean) takenElsewhere.set(`${o.shopId}|e|${o.ean}`, o.source.name);
    }
    /** Same keys for rows of this run → first row number. */
    const takenInFeed = new Map<string, number>();
    const seen = new Set<string>();
    let batch: { offer: NormalizedOffer; shop: { id: string; defaultShipping: number | null; freeShippingFrom: number | null } }[] = [];

    const flush = async () => {
      if (!batch.length) return;
      const now = new Date();
      const eans = [...new Set(batch.map((b) => b.offer.ean).filter((e): e is string => Boolean(e)))];
      const eanToProduct = new Map(
        (
          await db.productIdentifier.findMany({
            where: { type: "EAN", value: { in: eans }, product: { status: { not: "MERGED" } } },
            select: { value: true, productId: true },
          })
        ).map((r) => [r.value, r.productId]),
      );

      const updates: Prisma.PrismaPromise<unknown>[] = [];
      const creates: Prisma.OfferCreateManyInput[] = [];
      const changes: Prisma.OfferPriceChangeCreateManyInput[] = [];
      const unchangedIds: string[] = [];

      for (const { offer, shop } of batch) {
        const hash = createHash("sha1").update(`${shop.id}\n${JSON.stringify(offer)}`).digest("base64url");
        const ex = existing.get(offer.externalId);
        if (ex && ex.rowHash === hash) {
          unchangedIds.push(ex.id);
          s.unchanged++;
          continue;
        }
        const estShipping =
          offer.shipping ??
          (shop.freeShippingFrom !== null && offer.price >= shop.freeShippingFrom ? 0 : (shop.defaultShipping ?? 0));
        const total = offer.price + estShipping;

        // Exact EAN → product. Never overrides a match an admin rejected or made by hand.
        const eanProduct = offer.ean ? eanToProduct.get(offer.ean) : undefined;
        const autoMatch =
          eanProduct && (!ex || (ex.productId === null && ex.matchStatus === "UNMATCHED"))
            ? { productId: eanProduct, matchStatus: "AUTO_MATCHED" as const, matchMethod: "EAN" as const, matchConfidence: 1, matchedAt: now }
            : {};
        if (eanProduct && "productId" in autoMatch) s.matched++;

        const fields = {
          shopId: shop.id,
          title: offer.title,
          brandRaw: offer.brand,
          ean: offer.ean,
          mpn: offer.mpn,
          categoryRaw: offer.category,
          sellerName: offer.sellerName,
          url: offer.url,
          affiliateUrl: offer.affiliateUrl,
          price: offer.price,
          shipping: offer.shipping,
          total,
          stock: offer.stock,
          deliveryDays: offer.deliveryDays,
          digitalRegion: offer.digitalRegion,
          rowHash: hash,
          lastSeenAt: now,
        };

        if (ex) {
          const priceChanged = ex.price !== offer.price || ex.shipping !== offer.shipping || ex.stock !== offer.stock;
          updates.push(
            db.offer.update({
              where: { id: ex.id },
              data: { ...fields, ...autoMatch, ...(priceChanged ? { priceChangedAt: now } : {}) },
            }),
          );
          if (priceChanged) changes.push({ offerId: ex.id, price: offer.price, shipping: offer.shipping, total, stock: offer.stock, recordedAt: now });
          const productId = ("productId" in autoMatch ? autoMatch.productId : undefined) ?? ex.productId;
          if (productId) touched.add(productId);
          Object.assign(ex, { rowHash: hash, price: offer.price, shipping: offer.shipping, stock: offer.stock, productId });
          s.updated++;
        } else {
          creates.push({ ...fields, sourceId, externalId: offer.externalId, ...autoMatch, firstSeenAt: now, priceChangedAt: now });
          if ("productId" in autoMatch && autoMatch.productId) touched.add(autoMatch.productId);
          s.created++;
        }
      }

      if (updates.length) await db.$transaction(updates);
      if (creates.length) {
        const rows = await db.offer.createManyAndReturn({
          data: creates,
          select: { id: true, externalId: true, price: true, shipping: true, total: true, stock: true, productId: true, matchStatus: true, rowHash: true },
        });
        for (const r of rows) {
          changes.push({ offerId: r.id, price: r.price, shipping: r.shipping, total: r.total, stock: r.stock, recordedAt: now });
          existing.set(r.externalId, { id: r.id, rowHash: r.rowHash, price: r.price, shipping: r.shipping, stock: r.stock, productId: r.productId, matchStatus: r.matchStatus });
        }
      }
      if (changes.length) await db.offerPriceChange.createMany({ data: changes });
      if (unchangedIds.length) await db.offer.updateMany({ where: { id: { in: unchangedIds } }, data: { lastSeenAt: now } });
      batch = [];
      await progress();
    };

    const input = await openFeed(config);
    let rowNumber = 0;
    for await (const row of readRows(input, config)) {
      rowNumber++;
      s.rowsRead++;
      const result = normalizeRow(row, rowNumber, mapping, config);
      if ("error" in result) {
        pushError(result.error);
        continue;
      }
      const { offer } = result;
      if (offer.category && categoryMapping[offer.category] === SKIP_CATEGORY) {
        s.skipped++;
        continue;
      }
      if (seen.has(offer.externalId)) {
        pushDuplicate({ row: rowNumber, message: `Product ID “${offer.externalId}” appears again; the first row was kept.` });
        continue;
      }
      const shop = source.shop ?? (offer.shopName ? shopByName.get(norm(offer.shopName)) : undefined);
      if (!shop) {
        pushError({ row: rowNumber, field: "shopName", message: `Unknown shop “${offer.shopName ?? ""}”. Add the shop first.` });
        continue;
      }
      const keys = [`${shop.id}|u|${urlKey(offer.url)}`, ...(offer.ean ? [`${shop.id}|e|${offer.ean}`] : [])];
      const inFeed = keys.find((k) => takenInFeed.has(k));
      if (inFeed) {
        const by = inFeed.includes("|e|") ? `EAN ${offer.ean}` : "product URL";
        pushDuplicate({ row: rowNumber, message: `Same product as row ${takenInFeed.get(inFeed)} (same ${by}); skipped.` });
        continue;
      }
      const elsewhere = keys.find((k) => takenElsewhere.has(k));
      if (elsewhere) {
        const by = elsewhere.includes("|e|") ? `EAN ${offer.ean}` : "product URL";
        pushDuplicate({
          row: rowNumber,
          message: `${shop.id === source.shopId && source.shop ? source.shop.name : "This shop"} already has this product (same ${by}) from the source “${takenElsewhere.get(elsewhere)}”; skipped.`,
        });
        continue;
      }
      for (const k of keys) takenInFeed.set(k, rowNumber);
      seen.add(offer.externalId);
      batch.push({ offer, shop });
      if (batch.length >= BATCH) await flush();
    }
    await flush();

    if (s.rowsRead === 0) throw new FeedInputError("The feed has no rows. Check the format and the item path.");

    // Offers that left the feed: out of stock, unless the feed suddenly shrank (a broken export).
    const missing = [...existing.entries()].filter(([ext, o]) => !seen.has(ext) && o.stock !== "OUT_OF_STOCK");
    const delivered = seen.size;
    if (missing.length && activeBefore > 0 && delivered < activeBefore * config.vanishThreshold) {
      s.message = `Only ${delivered} usable rows against ${activeBefore} active offers last time, so ${missing.length} missing offers were NOT marked out of stock. Check the feed.`;
    } else if (missing.length) {
      const now = new Date();
      for (let i = 0; i < missing.length; i += BATCH) {
        const part = missing.slice(i, i + BATCH);
        await db.offer.updateMany({
          where: { id: { in: part.map(([, o]) => o.id) } },
          data: { stock: "OUT_OF_STOCK", priceChangedAt: now, rowHash: null },
        });
        await db.offerPriceChange.createMany({
          data: part.map(([, o]) => ({ offerId: o.id, price: o.price, shipping: o.shipping, total: o.price + (o.shipping ?? 0), stock: "OUT_OF_STOCK" as const, recordedAt: now })),
        });
        for (const [, o] of part) if (o.productId) touched.add(o.productId);
      }
      s.vanished = missing.length;
    }

    // EAN, MPN and title matching for offers that still have no product.
    const m = await matchOffers({ sourceId });
    s.matched += m.auto;
    s.review = m.review;
    for (const id of m.touched) touched.add(id);

    await refreshProducts(touched);
    // New prices can make new deals (or end old ones).
    if (touched.size) await computeDeals().catch((e) => console.error("[deals]", e instanceof Error ? e.message : e));
    s.status = s.failed > 0 ? "PARTIAL" : "SUCCESS";
    const notes = [
      s.duplicates ? `${s.duplicates} duplicate row${s.duplicates === 1 ? "" : "s"} skipped (the shop already has ${s.duplicates === 1 ? "that product" : "those products"}).` : null,
      s.skipped ? `${s.skipped} row${s.skipped === 1 ? "" : "s"} skipped by the category mapping.` : null,
      s.matched ? `${s.matched} offer${s.matched === 1 ? "" : "s"} matched to products automatically.` : null,
      s.review ? `${s.review} offer${s.review === 1 ? "" : "s"} wait in the matching queue.` : null,
      s.message,
    ].filter(Boolean);
    s.message = notes.length ? notes.join(" ") : null;
  } catch (e) {
    s.status = "FAILED";
    s.message = e instanceof FeedInputError || (e instanceof Error && e.message.startsWith("XML error"))
      ? e.message
      : `Import failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 1000);
    if (!(e instanceof FeedInputError)) console.error(`[feed-import] source ${sourceId}`, e);
    // Products touched before the failure still get correct prices.
    await refreshProducts(touched).catch(() => {});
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
