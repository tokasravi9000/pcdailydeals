/**
 * Builds the outbound URL for an offer:
 *   1. a tracked link delivered by the feed, else
 *   2. the shop's affiliate deep-link template with {url} replaced, else
 *   3. the plain product URL.
 * Only http(s) URLs are ever returned.
 */
export function outboundUrl(offer: { url: string; affiliateUrl: string | null }, shop: { affiliateTemplate: string | null }) {
  const candidates = [
    offer.affiliateUrl,
    shop.affiliateTemplate ? shop.affiliateTemplate.replaceAll("{url}", encodeURIComponent(offer.url)) : null,
    offer.url,
  ];
  for (const c of candidates) {
    if (!c) continue;
    try {
      const u = new URL(c);
      if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    } catch {
      // try the next candidate
    }
  }
  return null;
}
