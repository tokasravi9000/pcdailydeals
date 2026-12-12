import "server-only";
import { db } from "@/lib/db";

/** Adapter key of the automatic per-shop crawlers behind Admin → Shop pages (see shop-pages.ts). */
export const LINKS_ADAPTER = "crawler-links";
export const isLinksCrawler = (s: { adapter: string }) => s.adapter === LINKS_ADAPTER;

/**
 * Links a shop crawler's offers to the products their pages belong to (called by the crawl before
 * matching, and when a link is added). Returns the products whose offers changed.
 */
export async function linkShopPageOffers(sourceId: string) {
  const source = await db.source.findUnique({ where: { id: sourceId }, select: { shopId: true, adapter: true } });
  if (!source?.shopId || source.adapter !== LINKS_ADAPTER) return [];
  const links = new Map(
    (await db.productShopLink.findMany({ where: { shopId: source.shopId }, select: { urlKey: true, productId: true } })).map((l) => [l.urlKey, l.productId]),
  );
  const offers = await db.offer.findMany({
    where: { sourceId },
    select: { id: true, externalId: true, productId: true, matchStatus: true, hidden: true, hiddenReason: true },
  });
  const touched = new Set<string>();
  const now = new Date();
  for (const o of offers) {
    const productId = links.get(o.externalId);
    if (!productId) continue;
    const unhide = o.hidden && o.hiddenReason === "Removed from Shop pages";
    if (o.productId === productId && o.matchStatus === "APPROVED" && !unhide) continue;
    await db.$transaction([
      db.offer.update({
        where: { id: o.id },
        data: {
          productId, matchStatus: "APPROVED", matchMethod: "MANUAL", matchConfidence: 1, matchedAt: now,
          ...(unhide ? { hidden: false, hiddenReason: null } : {}),
        },
      }),
      db.matchCandidate.deleteMany({ where: { offerId: o.id } }),
    ]);
    touched.add(productId);
    if (o.productId && o.productId !== productId) touched.add(o.productId);
  }
  return [...touched];
}

