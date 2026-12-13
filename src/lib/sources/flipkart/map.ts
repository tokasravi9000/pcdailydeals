import type { NormalizedOffer } from "@/lib/feeds/normalize";
import type { FlipkartProduct } from "./client";

/** Rupees (Flipkart sends whole or decimal rupees) → paise, as stored everywhere in this project. */
const toPaise = (amount: number | null | undefined) =>
  amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0 ? null : Math.round(amount * 100);

/** "Usually Delivered within 7 days." → 7; "in 2-4 days" → 4. */
export function deliveryDaysOf(text: string | null | undefined): number | null {
  const nums = text?.match(/\d+/g)?.map(Number).filter((n) => n > 0 && n < 120);
  return nums?.length ? Math.max(...nums) : null;
}

/** The product page without tracking: https://www.flipkart.com/<name>/p/<itm>?pid=<FSN>. */
export function cleanProductUrl(productUrl: string, productId: string): string | null {
  try {
    const u = new URL(productUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const pid = u.searchParams.get("pid") ?? productId;
    u.search = `?pid=${encodeURIComponent(pid)}`;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

export type MapResult = { offer: NormalizedOffer } | { error: string };

/**
 * One Flipkart product → our offer.
 *   price      flipkartSpecialPrice (what the buyer pays), else flipkartSellingPrice
 *   url        clean product page (for duplicate checks); affiliateUrl = productUrl unchanged
 *              (it already carries the affiliate ID and is what buyers get on click)
 *   externalId productId (the FSN, which the matcher also uses)
 * MRP is not stored (no column; Flipkart's MRP is often inflated).
 */
export function mapFlipkartProduct(p: FlipkartProduct): MapResult {
  const b = p.productBaseInfoV1;
  const price = toPaise(b.flipkartSpecialPrice?.amount) ?? toPaise(b.flipkartSellingPrice?.amount);
  if (price === null) return { error: `${b.productId}: no selling price.` };
  for (const m of [b.flipkartSpecialPrice, b.flipkartSellingPrice]) {
    if (m?.currency && m.currency !== "INR") return { error: `${b.productId}: price in ${m.currency}, not rupees.` };
  }
  if (!b.productUrl) return { error: `${b.productId}: no product URL.` };
  const url = cleanProductUrl(b.productUrl, b.productId);
  if (!url) return { error: `${b.productId}: invalid product URL.` };
  const title = b.title.replace(/\s+/g, " ").trim();
  if (!title) return { error: `${b.productId}: no title.` };

  const ship = p.productShippingInfoV1;
  const images = b.imageUrls ?? {};
  return {
    offer: {
      externalId: b.productId,
      title: title.slice(0, 300),
      url,
      affiliateUrl: b.productUrl,
      price,
      // 0 is a real value (free shipping); missing means unknown.
      shipping: ship?.shippingCharges ? Math.max(0, Math.round(ship.shippingCharges.amount * 100)) : null,
      stock: b.inStock === true ? "IN_STOCK" : b.inStock === false ? "OUT_OF_STOCK" : "UNKNOWN",
      deliveryDays: deliveryDaysOf(ship?.estimatedDeliveryTime),
      brand: b.productBrand?.trim() || null,
      ean: null,
      mpn: null,
      category: b.categoryPath?.trim() || null,
      imageUrl: images["800x800"] ?? images["400x400"] ?? images["200x200"] ?? Object.values(images)[0] ?? null,
      sellerName: ship?.sellerName?.trim() || null,
      shopName: null,
      digitalRegion: null,
    },
  };
}
