import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { FeedInputError } from "@/lib/feeds/input";
import { ingestOffers, withImportRun, type ImportSummary, type OfferRow } from "@/lib/feeds/sink";
import { FlipkartClient, FlipkartError, type FlipkartProduct } from "./client";
import { getFlipkartCredentials } from "./credentials";
import { mapFlipkartProduct } from "./map";

export const FLIPKART_ADAPTER = "flipkart-affiliate";

/** Flipkart categories that fit PCdailydeals (names from the API's category list). */
export const PC_CATEGORIES = [
  "laptops", "desktops", "tablets", "computer_components", "computer_storage", "computer_peripherals",
  "laptop_accessories", "network_components", "software", "tablet_accessories",
] as const;

/**
 * Source.config of a Flipkart source.
 *   products   (default) prices for the site's own products: refresh every linked Flipkart offer
 *              by ID, and search Flipkart for products that have no Flipkart offer yet (results go
 *              to the matching queue). Works with every affiliate account.
 *   categories whole category feeds (500 products a page). Flipkart serves these to few accounts;
 *              on 13 Dec 2026 they answered HTTP 500 for ours.
 */
export const flipkartConfigSchema = z.object({
  mode: z.enum(["products", "categories"]).default("products"),
  categories: z.array(z.string()).default([]),
  /** Search results per product to check (products mode). */
  searchResults: z.number().int().min(1).max(10).default(3),
  /**
   * Extra searches to discover products the site doesn't have yet, e.g. "ryzen 7 processor"
   * (products mode). Up to 10 results each; unknown products land in Matching queue → No match,
   * where "Create product" adds them to the catalogue.
   */
  searchTerms: z.array(z.string().trim().min(2).max(100)).max(100).default([]),
});
export type FlipkartConfig = z.infer<typeof flipkartConfigSchema>;

export function parseFlipkartConfig(json: unknown): FlipkartConfig {
  const r = flipkartConfigSchema.safeParse(json ?? {});
  return r.success ? r.data : flipkartConfigSchema.parse({});
}

export async function flipkartClient(): Promise<FlipkartClient> {
  const keys = await getFlipkartCredentials();
  if (!keys) throw new FeedInputError("No Flipkart API keys. Add them in Feeds & sources → Flipkart → API keys (or FK_AFFILIATE_ID and FK_AFFILIATE_TOKEN in .env).");
  return new FlipkartClient({ affiliateId: keys.id, token: keys.token });
}

/** The Flipkart shop (slug "flipkart"), created when missing. */
export async function ensureFlipkartShop() {
  const found = await db.shop.findFirst({
    where: { OR: [{ slug: "flipkart" }, { websiteUrl: { contains: "flipkart.com" } }] },
    orderBy: { createdAt: "asc" },
  });
  if (found) return found;
  return db.shop.create({
    data: { slug: "flipkart", name: "Flipkart", websiteUrl: "https://www.flipkart.com", kind: "MARKETPLACE", affiliateNetwork: "flipkart", active: true },
  });
}

/** The Flipkart source, created (with its shop) when missing. */
export async function ensureFlipkartSource() {
  const found = await db.source.findFirst({ where: { adapter: FLIPKART_ADAPTER }, orderBy: { createdAt: "asc" } });
  if (found) return found;
  const shop = await ensureFlipkartShop();
  return db.source.create({
    data: {
      name: "Flipkart Affiliate API",
      type: "SHOP_API",
      adapter: FLIPKART_ADAPTER,
      shopId: shop.id,
      config: flipkartConfigSchema.parse({}) as unknown as Prisma.InputJsonValue,
      enabled: true,
    },
  });
}

export type FlipkartRunOptions = {
  /** Overrides the source's mode. */
  mode?: "products" | "categories";
  /** Overrides the source's categories (categories mode). */
  categories?: string[];
  /** Stop after this many products (for testing). A limited run never marks offers out of stock. */
  limit?: number;
  /** Categories mode: only products that changed (delta feed). */
  delta?: boolean;
};

export type FlipkartStats = { requests: number; refreshed: number; searched: number; terms: number; found: number; gone: number };

/**
 * Everything one run reads from Flipkart, as offer rows. Reads the database (which products to
 * look for) but never writes, so a dry run can use it too. `gone` collects offers Flipkart
 * no longer has; `stats` counts what happened.
 */
export async function* flipkartRows(
  client: FlipkartClient,
  where: { sourceId: string | null; shopId: string | null },
  config: FlipkartConfig,
  opts: FlipkartRunOptions,
  out: { gone: string[]; stats: FlipkartStats; complete: boolean },
): AsyncGenerator<OfferRow> {
  let row = 0;
  const limit = opts.limit && opts.limit > 0 ? opts.limit : Infinity;
  const emit = (p: FlipkartProduct): OfferRow => {
    row++;
    const m = mapFlipkartProduct(p);
    return "error" in m ? { row, error: { row, message: m.error } } : { row, offer: m.offer };
  };
  const mode = opts.mode ?? config.mode;
  out.complete = false;

  if (mode === "categories") {
    const wanted = opts.categories?.length ? opts.categories : config.categories;
    if (!wanted.length) throw new FeedInputError("Choose at least one Flipkart category.");
    const listing = await client.listing(); // fresh every run: feed URLs expire after ~10 hours
    const byName = new Map(listing.map((c) => [c.name, c]));
    for (const name of wanted) {
      const cat = byName.get(name);
      const url = opts.delta ? cat?.deltaUrl : cat?.feedUrl;
      if (!url) throw new FeedInputError(`Flipkart has no ${opts.delta ? "delta " : ""}feed called “${name}” for this account. Run npm run flipkart:categories for the list.`);
      try {
        for await (const page of client.feedPages(url)) {
          for (let i = 0; i < page.invalid; i++) {
            row++;
            yield { row, error: { row, message: "A product in the feed has an unexpected format; skipped." } };
          }
          for (const p of page.products) {
            if (row >= limit) return;
            out.stats.found++;
            yield emit(p);
          }
        }
      } catch (e) {
        if (e instanceof FlipkartError && e.status && e.status >= 500) {
          throw new FeedInputError(
            `Flipkart's ${opts.delta ? "delta " : ""}feed for “${name}” is not available (HTTP ${e.status} on Flipkart's side). Flipkart serves category feeds to few accounts; switch this source to “Your products” mode.`,
          );
        }
        throw e;
      }
    }
    out.complete = !opts.delta && row < limit;
    out.stats.requests = client.requests;
    return;
  }

  // 1. Refresh every Flipkart offer that is linked to a product.
  if (where.sourceId) {
    const linked = await db.offer.findMany({
      where: { sourceId: where.sourceId, productId: { not: null } },
      select: { externalId: true },
      orderBy: { lastSeenAt: "asc" }, // longest unchecked first, in case a limit stops the run
    });
    for (const { externalId } of linked) {
      if (row >= limit) return;
      const p = await client.product(externalId);
      out.stats.refreshed++;
      if (!p) {
        out.gone.push(externalId);
        out.stats.gone++;
        continue;
      }
      yield emit(p);
    }
  }

  // 2. Search Flipkart for products that have no Flipkart offer yet, and aren't already waiting
  //    in the matching queue with a Flipkart suggestion.
  const [haveOffer, waiting] = await Promise.all([
    where.shopId ? db.offer.findMany({ where: { shopId: where.shopId, productId: { not: null } }, select: { productId: true } }) : [],
    where.sourceId
      ? db.matchCandidate.findMany({ where: { offer: { sourceId: where.sourceId, matchStatus: "PENDING_REVIEW" } }, select: { productId: true } })
      : [],
  ]);
  const skip = new Set([...haveOffer.map((o) => o.productId!), ...waiting.map((c) => c.productId)]);
  const products = await db.product.findMany({
    where: { status: { in: ["PUBLISHED", "DRAFT"] }, id: { notIn: [...skip] } },
    select: { id: true, name: true },
    orderBy: [{ status: "desc" }, { name: "asc" }], // PUBLISHED first
    take: 200,
  });
  // Searches for similar products often return the same Flipkart product: read it once.
  const sent = new Set<string>();
  for (const pr of products) {
    if (row >= limit) return;
    const results = await client.search(pr.name.slice(0, 120), config.searchResults);
    out.stats.searched++;
    for (const p of results) {
      if (row >= limit) return;
      if (sent.has(p.productBaseInfoV1.productId)) continue;
      sent.add(p.productBaseInfoV1.productId);
      out.stats.found++;
      yield emit(p);
    }
  }

  // 3. Search terms: discover products the site doesn't list yet (10 results each, Flipkart's maximum).
  for (const term of config.searchTerms) {
    if (row >= limit) return;
    const results = await client.search(term, 10);
    out.stats.terms++;
    for (const p of results) {
      if (row >= limit) return;
      if (sent.has(p.productBaseInfoV1.productId)) continue;
      sent.add(p.productBaseInfoV1.productId);
      out.stats.found++;
      yield emit(p);
    }
  }
  out.stats.requests = client.requests;
}

/** One Flipkart run through the shared import pipeline (SourceRun, offers, history, matching). */
export async function runFlipkart(sourceId: string, opts: FlipkartRunOptions & { runId?: string } = {}): Promise<ImportSummary & { stats?: FlipkartStats }> {
  const stats: FlipkartStats = { requests: 0, refreshed: 0, searched: 0, terms: 0, found: 0, gone: 0 };
  const summary = await withImportRun(sourceId, { runId: opts.runId }, async (ctx) => {
    if (!ctx.source.shopId) throw new FeedInputError("The Flipkart source has no shop. Delete it and add it again.");
    const config = parseFlipkartConfig(ctx.source.config);
    const client = await flipkartClient();
    const out = { gone: [] as string[], stats, complete: false };
    const rows = flipkartRows(client, { sourceId, shopId: ctx.source.shopId }, config, opts, out);
    // "Full" (offers missing from the feed → out of stock) only when whole category feeds came through.
    await ingestOffers(ctx, rows, { full: () => out.complete, gone: out.gone });
    stats.requests = client.requests;
    const mode = opts.mode ?? config.mode;
    ctx.notes.push(
      mode === "categories"
        ? `${stats.found} products read from Flipkart in ${stats.requests} requests.`
        : `${stats.refreshed} linked offer${stats.refreshed === 1 ? "" : "s"} refreshed, ${stats.searched} product${stats.searched === 1 ? "" : "s"} searched on Flipkart${stats.terms ? `, ${stats.terms} search term${stats.terms === 1 ? "" : "s"}` : ""} (${stats.requests} requests).${stats.gone ? ` ${stats.gone} no longer on Flipkart, now out of stock.` : ""}`,
    );
  });
  return { ...summary, stats };
}

/** The Flipkart product ID (FSN) in a pasted link ("…/p/itm…?pid=PSRH3GG5UGB8CNEU") or the ID itself. */
export function fsnFrom(input: string): string | null {
  const s = input.trim();
  if (/^[A-Z]{3}[A-Z0-9]{13}$/i.test(s)) return s.toUpperCase();
  try {
    const pid = new URL(s).searchParams.get("pid");
    return pid && /^[A-Z0-9]{16}$/i.test(pid) ? pid.toUpperCase() : null;
  } catch {
    return null;
  }
}

/**
 * Links one of our products to its Flipkart page: reads the product by ID, saves the offer
 * (approved, with a price-history point) and refreshes the product. From then on every run
 * refreshes its price. Returns a message for the admin.
 */
export async function linkFlipkartProduct(sourceId: string, productId: string, linkOrFsn: string): Promise<{ ok: boolean; message: string }> {
  const fsn = fsnFrom(linkOrFsn);
  if (!fsn) return { ok: false, message: "Paste a Flipkart product link (it contains pid=…) or the product ID." };
  const [source, product] = await Promise.all([
    db.source.findUnique({ where: { id: sourceId }, select: { id: true, shopId: true, adapter: true } }),
    db.product.findUnique({ where: { id: productId }, select: { id: true, name: true } }),
  ]);
  if (!source || source.adapter !== FLIPKART_ADAPTER || !source.shopId) return { ok: false, message: "Flipkart source not found." };
  if (!product) return { ok: false, message: "Choose the product." };

  const handTyped = await db.offer.findFirst({ where: { shopId: source.shopId, productId, sourceId: { not: sourceId }, hidden: false }, select: { source: { select: { name: true } } } });
  if (handTyped) return { ok: false, message: `${product.name} already has a Flipkart price from “${handTyped.source.name}”. Remove that offer first (Products → Offers tab) if Flipkart's API should take over.` };

  const p = await (await flipkartClient()).product(fsn);
  if (!p) return { ok: false, message: `Flipkart has no product ${fsn}.` };
  const m = mapFlipkartProduct(p);
  if ("error" in m) return { ok: false, message: m.error };
  const o = m.offer;

  const existing = await db.offer.findUnique({ where: { sourceId_externalId: { sourceId, externalId: fsn } }, select: { id: true, productId: true, price: true, shipping: true, stock: true, product: { select: { name: true } } } });
  if (existing?.productId && existing.productId !== productId) {
    return { ok: false, message: `That Flipkart product is already linked to “${existing.product?.name}”.` };
  }
  const shop = await db.shop.findUniqueOrThrow({ where: { id: source.shopId }, select: { defaultShipping: true, freeShippingFrom: true } });
  const est = o.shipping ?? (shop.freeShippingFrom !== null && o.price >= shop.freeShippingFrom ? 0 : (shop.defaultShipping ?? 0));
  const now = new Date();
  const data = {
    shopId: source.shopId, title: o.title, brandRaw: o.brand, categoryRaw: o.category, sellerName: o.sellerName, url: o.url,
    affiliateUrl: o.affiliateUrl, price: o.price, shipping: o.shipping, total: o.price + est, stock: o.stock, deliveryDays: o.deliveryDays,
    productId, matchStatus: "APPROVED" as const, matchMethod: "MANUAL" as const, matchConfidence: 1, matchedAt: now, lastSeenAt: now,
    rowHash: null, hidden: false, hiddenReason: null,
  };
  const changed = !existing || existing.price !== o.price || existing.shipping !== o.shipping || existing.stock !== o.stock;
  const saved = existing
    ? await db.offer.update({ where: { id: existing.id }, data: { ...data, ...(changed ? { priceChangedAt: now } : {}) } })
    : await db.offer.create({ data: { ...data, sourceId, externalId: fsn, firstSeenAt: now, priceChangedAt: now } });
  await db.matchCandidate.deleteMany({ where: { offerId: saved.id } });
  if (changed) await db.offerPriceChange.create({ data: { offerId: saved.id, price: o.price, shipping: o.shipping, total: data.total, stock: o.stock, recordedAt: now } });
  await refreshProducts([productId]);
  return { ok: true, message: `Linked: ${product.name} now shows Flipkart at ₹${(o.price / 100).toLocaleString("en-IN")} (${o.stock === "IN_STOCK" ? "in stock" : "not in stock"}). Every run refreshes it.` };
}
