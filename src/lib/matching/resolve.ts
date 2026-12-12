import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { RESERVED_SLUGS } from "@/lib/admin/categories";
import { audit } from "@/lib/admin/audit";
import { productPath } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { normalizeGtin, normalizeMpn } from "@/lib/feeds/normalize";
import { removeProductFromSearch, syncProductToSearch } from "@/lib/search/sync";
import { slugify } from "@/lib/slug";
import { loadBrandIndex } from "./brands";
import { matchOffers } from "./engine";
import { normalizeTitle, titleTokens, unitKey, unitNumbers } from "./text";

/** Actions behind the review queue. Each one writes an audit entry and refreshes product prices. */

const ASIN_RE = /^B0[A-Z0-9]{8}$/;
const FSN_RE = /^[A-Z]{3}[A-Z0-9]{13}$/;

export class MatchError extends Error {}

const search = (id: string) => syncProductToSearch(id).catch((e) => console.warn("[search]", e instanceof Error ? e.message : e));

/** A confirmed offer teaches the product its identifiers, so the next feed row matches by EAN/MPN straight away. */
async function learnIdentifiers(
  tx: Prisma.TransactionClient,
  productId: string,
  offer: { ean: string | null; mpn: string | null; externalId: string; shop: { affiliateNetwork: string | null; slug: string } },
) {
  const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { brand: { select: { slug: true } } } });
  const wanted: { type: "EAN" | "MPN" | "ASIN" | "FSN"; value: string }[] = [];
  const ean = offer.ean ? normalizeGtin(offer.ean) : null;
  if (ean) wanted.push({ type: "EAN", value: ean });
  const mpn = offer.mpn ? normalizeMpn(offer.mpn) : null;
  if (mpn) wanted.push({ type: "MPN", value: `${product.brand?.slug ?? "nobrand"}:${mpn}` });
  const ext = offer.externalId.toUpperCase();
  const net = `${offer.shop.affiliateNetwork ?? ""} ${offer.shop.slug}`.toLowerCase();
  if (net.includes("amazon") && ASIN_RE.test(ext)) wanted.push({ type: "ASIN", value: ext });
  if (net.includes("flipkart") && FSN_RE.test(ext)) wanted.push({ type: "FSN", value: ext });
  const learned: string[] = [];
  for (const w of wanted) {
    // An identifier belongs to one product; one already used elsewhere is left alone.
    const taken = await tx.productIdentifier.findUnique({ where: { type_value: w }, select: { productId: true } });
    if (taken) continue;
    await tx.productIdentifier.create({ data: { productId, ...w } });
    learned.push(`${w.type} ${w.value}`);
  }
  return learned;
}

const offerSelect = {
  id: true, title: true, productId: true, ean: true, mpn: true, externalId: true, matchStatus: true, rejectedProductIds: true,
  shop: { select: { affiliateNetwork: true, slug: true } },
} as const;

async function liveProduct(id: string) {
  let p = await db.product.findUnique({ where: { id }, select: { id: true, name: true, status: true, mergedIntoId: true } });
  for (let i = 0; p && p.status === "MERGED" && p.mergedIntoId && i < 5; i++) {
    p = await db.product.findUnique({ where: { id: p.mergedIntoId }, select: { id: true, name: true, status: true, mergedIntoId: true } });
  }
  if (!p || p.status === "MERGED") throw new MatchError("That product no longer exists.");
  return p;
}

/** "This one": links the offer to the product (from a suggestion or the product search). */
export async function approveMatch(offerId: string, productId: string, userId: string) {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: offerSelect });
  if (!offer) throw new MatchError("This offer no longer exists.");
  const product = await liveProduct(productId);
  const cand = await db.matchCandidate.findUnique({ where: { offerId_productId: { offerId, productId: product.id } }, select: { score: true } });
  const learned = await db.$transaction(async (tx) => {
    await tx.offer.update({
      where: { id: offerId },
      data: {
        productId: product.id, matchStatus: "APPROVED", matchMethod: "MANUAL", matchConfidence: cand?.score ?? 1, matchedAt: new Date(),
        rejectedProductIds: offer.rejectedProductIds.filter((x) => x !== product.id),
      },
    });
    await tx.matchCandidate.deleteMany({ where: { offerId } });
    return learnIdentifiers(tx, product.id, offer);
  });
  await refreshProducts([product.id, ...(offer.productId ? [offer.productId] : [])]);
  await audit(userId, "match.approve", "Offer", offerId, { productId: product.id, product: product.name, score: cand?.score ?? null, learned });
  await search(product.id);
  return { productId: product.id, learned };
}

/** "Not this one": the suggestion goes away and is never made again for this offer. */
export async function dismissCandidate(offerId: string, productId: string, userId: string) {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { rejectedProductIds: true, matchStatus: true } });
  if (!offer) throw new MatchError("This offer no longer exists.");
  await db.$transaction([
    db.matchCandidate.deleteMany({ where: { offerId, productId } }),
    db.offer.update({ where: { id: offerId }, data: { rejectedProductIds: [...new Set([...offer.rejectedProductIds, productId])] } }),
  ]);
  const left = await db.matchCandidate.findFirst({ where: { offerId }, orderBy: { score: "desc" }, select: { score: true } });
  if (offer.matchStatus === "PENDING_REVIEW" && !left) {
    await db.offer.update({ where: { id: offerId }, data: { matchStatus: "UNMATCHED", matchConfidence: null } });
  } else if (left) {
    await db.offer.update({ where: { id: offerId }, data: { matchConfidence: left.score } });
  }
  await audit(userId, "match.dismiss", "Offer", offerId, { productId });
}

/** "Ignore offer": not a product we list (accessory, bundle, wrong category). Stays off the site. */
export async function ignoreOffer(offerId: string, userId: string) {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { productId: true } });
  if (!offer) throw new MatchError("This offer no longer exists.");
  await db.$transaction([
    db.offer.update({ where: { id: offerId }, data: { productId: null, matchStatus: "REJECTED", matchMethod: null, matchConfidence: null, matchedAt: null } }),
    db.matchCandidate.deleteMany({ where: { offerId } }),
  ]);
  if (offer.productId) {
    await refreshProducts([offer.productId]);
    await search(offer.productId);
  }
  await audit(userId, "match.ignore", "Offer", offerId, { productId: offer.productId });
}

/**
 * Takes an offer off its product and runs the matcher again. With `wrong`, the old product is
 * remembered as "not this one" (used for "Wrong match" on auto-matches).
 */
export async function unmatchOffer(offerId: string, userId: string, opts: { wrong: boolean }) {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: offerSelect });
  if (!offer) throw new MatchError("This offer no longer exists.");
  const rejected = opts.wrong && offer.productId ? [...new Set([...offer.rejectedProductIds, offer.productId])] : offer.rejectedProductIds;
  await db.offer.update({
    where: { id: offerId },
    data: { productId: null, matchStatus: "UNMATCHED", matchMethod: null, matchConfidence: null, matchedAt: null, rejectedProductIds: rejected },
  });
  const r = await matchOffers({ offerIds: [offerId] });
  await refreshProducts([...(offer.productId ? [offer.productId] : []), ...r.touched]);
  if (offer.productId) await search(offer.productId);
  await audit(userId, opts.wrong ? "match.wrong" : "match.requeue", "Offer", offerId, { from: offer.productId });
  const now = await db.offer.findUniqueOrThrow({ where: { id: offerId }, select: { matchStatus: true } });
  return now.matchStatus;
}

/** Spec values the offer title states plainly (one number per unit, or a named option). */
async function specsFromTitle(categoryId: string, title: string) {
  const fields: { key: string; type: string; unit: string | null; options: string[] }[] = [];
  const seen = new Set<string>();
  for (let id: string | null = categoryId; id; ) {
    const c: { parentId: string | null; specFields: { key: string; type: string; unit: string | null; options: string[] }[] } | null =
      await db.category.findUnique({ where: { id }, select: { parentId: true, specFields: { select: { key: true, type: true, unit: true, options: true } } } });
    if (!c) break;
    for (const f of c.specFields) {
      if (seen.has(f.key)) continue;
      seen.add(f.key);
      fields.push(f);
    }
    id = c.parentId;
  }
  const tokens = new Set(titleTokens(title));
  const numbers = unitNumbers(title);
  const specs: Record<string, string | number> = {};
  for (const f of fields) {
    if (f.type === "NUMBER") {
      const u = unitKey(f.unit);
      const vals = u ? [...new Set(numbers[u] ?? [])] : [];
      if (vals.length === 1) specs[f.key] = vals[0];
    } else if (f.type === "ENUM") {
      const named = f.options
        .filter((o) => {
          const t = titleTokens(o);
          return t.length > 0 && t.every((x) => tokens.has(x));
        })
        .sort((a, b) => titleTokens(b).length - titleTokens(a).length)[0];
      if (named) specs[f.key] = named;
    }
  }
  return specs;
}

/** Defaults for "Create new product" from an offer. */
export async function newProductDefaults(offerId: string) {
  const offer = await db.offer.findUnique({
    where: { id: offerId },
    select: { id: true, title: true, brandRaw: true, categoryRaw: true, source: { select: { categoryMapping: true } } },
  });
  if (!offer) return null;
  const brands = await loadBrandIndex();
  const brand = brands.resolve(offer.brandRaw, offer.title);
  const mapping = (offer.source.categoryMapping ?? {}) as Record<string, string>;
  const slug = offer.categoryRaw ? mapping[offer.categoryRaw] : undefined;
  const category = slug ? await db.category.findUnique({ where: { slug }, select: { id: true } }) : null;
  // Shop titles are long; cut marketing tails such as " | Graphics Card" or " - Buy online".
  const name = offer.title.split(/\s+[|–—]\s+|\s+-\s+(?=buy|with|for)/i)[0].replace(/\s+/g, " ").trim().slice(0, 160);
  return { name, categoryId: category?.id ?? "", brandId: brand?.id ?? "" };
}

/** "Create new product": a DRAFT product made from the offer; the offer is linked to it. */
export async function createProductFromOffer(offerId: string, input: { name: string; categoryId: string; brandId: string | null }, userId: string) {
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { ...offerSelect, categoryRaw: true } });
  if (!offer) throw new MatchError("This offer no longer exists.");
  const category = await db.category.findUnique({ where: { id: input.categoryId }, select: { id: true, slug: true, isDigital: true } });
  if (!category) throw new MatchError("Choose a category.");
  const base = slugify(input.name).slice(0, 80).replace(/-+$/, "") || "product";
  let slug = RESERVED_SLUGS.has(base) ? `${base}-1` : base;
  for (let i = 2; (await db.product.findFirst({ where: { categoryId: category.id, slug } })) || (await db.category.findFirst({ where: { parentId: category.id, slug } })); i++) {
    slug = `${base}-${i}`;
  }
  const specs = await specsFromTitle(category.id, offer.title);

  const { productId, learned } = await db.$transaction(async (tx) => {
    const p = await tx.product.create({
      data: {
        name: input.name, slug, categoryId: category.id, brandId: input.brandId, status: "DRAFT", type: category.isDigital ? "DIGITAL" : "PHYSICAL",
        mpn: offer.mpn, matchTitle: normalizeTitle(input.name), specs,
      },
    });
    await tx.offer.update({
      where: { id: offerId },
      data: { productId: p.id, matchStatus: "NEW_PRODUCT", matchMethod: "MANUAL", matchConfidence: 1, matchedAt: new Date() },
    });
    await tx.matchCandidate.deleteMany({ where: { offerId } });
    return { productId: p.id, learned: await learnIdentifiers(tx, p.id, offer) };
  });
  await refreshProducts([productId, ...(offer.productId ? [offer.productId] : [])]);
  await audit(userId, "match.create-product", "Offer", offerId, { productId, name: input.name, specs: Object.keys(specs), learned });
  await audit(userId, "product.create", "Product", productId, { from: "matching queue", offerId });
  // Other waiting offers may be this product too (same EAN, similar title).
  const r = await matchOffers({ rescore: true, offerIds: (await db.offer.findMany({ where: { productId: null, matchStatus: { in: ["UNMATCHED", "PENDING_REVIEW"] } }, select: { id: true }, take: 2000 })).map((o) => o.id) });
  if (r.touched.length) await refreshProducts(r.touched);
  return { productId, alsoMatched: r.auto };
}

/** What a merge would move: shown before confirming. */
export async function mergePreview(fromId: string, intoId: string) {
  const [from, into] = await Promise.all(
    [fromId, intoId].map((id) =>
      db.product.findUnique({
        where: { id },
        select: {
          id: true, name: true, status: true, slug: true, category: { select: { slug: true, name: true } }, brand: { select: { name: true } }, imageUrl: true,
          _count: { select: { offers: true, identifiers: true, alerts: true, savedBy: true, clicks: true, images: true, buildItems: true, dailyPrices: true } },
        },
      }),
    ),
  );
  return { from, into };
}

/**
 * Merges product `from` into `into` (two pages for the same thing): offers, identifiers, alerts,
 * saved lists, builds, clicks and price history move over; the old URL redirects (308) to `into`.
 * `from` stays as a MERGED record so old links and references keep working.
 */
export async function mergeProducts(fromId: string, intoId: string, userId: string) {
  if (fromId === intoId) throw new MatchError("Pick two different products.");
  const { from, into } = await mergePreview(fromId, intoId);
  if (!from || !into) throw new MatchError("One of the products no longer exists.");
  if (from.status === "MERGED") throw new MatchError(`“${from.name}” was already merged.`);
  if (into.status === "MERGED") throw new MatchError(`“${into.name}” was merged into another product; pick that one.`);

  await db.$transaction(async (tx) => {
    await tx.offer.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.productIdentifier.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.matchCandidate.deleteMany({ where: { productId: fromId } });
    await tx.priceAlert.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.buildItem.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.click.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.deal.deleteMany({ where: { productId: fromId } });
    // Saved lists: users who saved both keep one entry.
    await tx.$executeRaw`INSERT INTO "SavedProduct" ("userId", "productId", "createdAt")
      SELECT "userId", ${intoId}, "createdAt" FROM "SavedProduct" WHERE "productId" = ${fromId} ON CONFLICT DO NOTHING`;
    await tx.savedProduct.deleteMany({ where: { productId: fromId } });
    // Price history: the lower price of each day wins.
    await tx.$executeRaw`INSERT INTO "ProductPriceDaily" ("productId", "day", "lowestTotal", "avgTotal", "offerCount", "lowestShopId")
      SELECT ${intoId}, "day", "lowestTotal", "avgTotal", "offerCount", "lowestShopId" FROM "ProductPriceDaily" WHERE "productId" = ${fromId}
      ON CONFLICT ("productId", "day") DO UPDATE SET
        "lowestShopId" = CASE WHEN EXCLUDED."lowestTotal" < "ProductPriceDaily"."lowestTotal" THEN EXCLUDED."lowestShopId" ELSE "ProductPriceDaily"."lowestShopId" END,
        "lowestTotal" = LEAST("ProductPriceDaily"."lowestTotal", EXCLUDED."lowestTotal"),
        "offerCount" = GREATEST("ProductPriceDaily"."offerCount", EXCLUDED."offerCount")`;
    await tx.productPriceDaily.deleteMany({ where: { productId: fromId } });
    // Hand-picked relations move over (without pointing at itself).
    await tx.$executeRaw`INSERT INTO "ProductRelation" ("productId", "relatedId", "type", "sortOrder")
      SELECT ${intoId}, "relatedId", "type", "sortOrder" FROM "ProductRelation" WHERE "productId" = ${fromId} AND "relatedId" <> ${intoId} ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`INSERT INTO "ProductRelation" ("productId", "relatedId", "type", "sortOrder")
      SELECT "productId", ${intoId}, "type", "sortOrder" FROM "ProductRelation" WHERE "relatedId" = ${fromId} AND "productId" <> ${intoId} ON CONFLICT DO NOTHING`;
    await tx.productRelation.deleteMany({ where: { OR: [{ productId: fromId }, { relatedId: fromId }] } });
    // Photos only when the target has none.
    if (into._count.images === 0 && from._count.images > 0) {
      await tx.productImage.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
      const main = await tx.product.findUniqueOrThrow({ where: { id: fromId }, select: { imageUrl: true, imageSource: true } });
      await tx.product.update({ where: { id: intoId }, data: { imageUrl: main.imageUrl, imageSource: main.imageSource } });
    }
    // URLs: the old page and its own old URLs → the target.
    const oldPath = productPath(from.category.slug, from.slug);
    await tx.productRedirect.updateMany({ where: { productId: fromId }, data: { productId: intoId } });
    await tx.productRedirect.upsert({ where: { path: oldPath }, create: { path: oldPath, productId: intoId }, update: { productId: intoId } });
    await tx.productRedirect.deleteMany({ where: { path: productPath(into.category.slug, into.slug) } });
    await tx.product.updateMany({ where: { mergedIntoId: fromId }, data: { mergedIntoId: intoId } });
    await tx.product.update({ where: { id: fromId }, data: { status: "MERGED", mergedIntoId: intoId, variantGroupId: null } });
  });
  await db.variantGroup.deleteMany({ where: { products: { none: {} } } });
  await refreshProducts([intoId, fromId]);
  await audit(userId, "product.merge", "Product", fromId, { into: intoId, from: from.name, intoName: into.name, offers: from._count.offers });
  await removeProductFromSearch(fromId).catch(() => {});
  await search(intoId);
  return { from, into };
}
