/**
 * A shop's deep-link template comes in two styles:
 *
 *   wrap    https://linksredirect.com/?cid=123&url={url}
 *           Networks such as Cuelinks / EarnKaro: {url} is replaced by the URL-encoded product link.
 *
 *   append  {url}?tag=mytag-21            (Amazon Associates)
 *           {url}?affid=myid              (Flipkart)
 *           The parameters are added to the product link itself; a parameter the link
 *           already has (e.g. someone else's tag) is replaced.
 */

const APPEND = /^\{url\}[?&](.+)$/;

/** Why a template can't be used, or null when it is fine. */
export function affiliateTemplateProblem(template: string): string | null {
  const t = template.trim();
  const append = APPEND.exec(t);
  if (append) {
    if (/\s|\{url\}/i.test(append[1])) return "After {url}? put only parameters, e.g. {url}?tag=yourtag-21";
    const params = new URLSearchParams(append[1]);
    if (![...params.keys()].some(Boolean)) return "After {url}? put a parameter, e.g. {url}?tag=yourtag-21";
    return null;
  }
  if (t.startsWith("{url}")) return "After {url} put ? and the parameter, e.g. {url}?tag=yourtag-21";
  if (!/^https?:\/\/\S+$/i.test(t)) return "Start with https:// (network link) or {url}? (Amazon / Flipkart style).";
  if (!t.includes("{url}")) return "Put {url} where the product link goes. For Amazon or Flipkart use {url}?tag=yourtag-21";
  return null;
}

/** The product link run through the shop's template, or null when the template doesn't apply. */
export function applyAffiliateTemplate(template: string, productUrl: string): string | null {
  const t = template.trim();
  const append = APPEND.exec(t);
  if (append) {
    try {
      const u = new URL(productUrl);
      for (const [key, value] of new URLSearchParams(append[1])) if (key) u.searchParams.set(key, value);
      return u.toString();
    } catch {
      return null;
    }
  }
  return t.replaceAll("{url}", encodeURIComponent(productUrl));
}

/**
 * Builds the outbound URL for an offer:
 *   1. a tracked link delivered by the feed, else
 *   2. the product link run through the shop's deep-link template, else
 *   3. the plain product URL.
 * Only http(s) URLs are ever returned.
 */
export function outboundUrl(offer: { url: string; affiliateUrl: string | null }, shop: { affiliateTemplate: string | null }) {
  const candidates = [
    offer.affiliateUrl,
    shop.affiliateTemplate ? applyAffiliateTemplate(shop.affiliateTemplate, offer.url) : null,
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
