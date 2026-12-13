import * as cheerio from "cheerio";
import type { StockStatus } from "@/generated/prisma/enums";
import { normalizeGtin, normalizeMpn, parsePrice, parseStock } from "@/lib/feeds/normalize";

/**
 * Reads the price, stock and shipping cost from a shop's product page. That's all we take:
 * no descriptions, images or reviews. The name and EAN/part number are kept only to match
 * the page to a product in our catalogue.
 *
 * Sources, in order:
 *  1. CSS selectors set in the admin for this crawler (when given)
 *  2. JSON-LD (schema.org Product → Offer / AggregateOffer), which most shops publish for Google
 *  3. schema.org microdata (itemprop="price" …)
 *  4. Open Graph product tags (product:price:amount, og:availability)
 */

export type Selectors = { price?: string; stock?: string; shipping?: string; title?: string };

export type Extracted = {
  price: number | null; // paise
  shipping: number | null; // paise, null = unknown
  stock: StockStatus;
  title: string | null;
  ean: string | null;
  mpn: string | null;
  brand: string | null;
  /** Where the price came from, shown in the run log. */
  via: "selector" | "json-ld" | "microdata" | "meta" | null;
  /** The page states a currency other than INR: the price is not used. */
  foreignCurrency: string | null;
};

type Json = Record<string, unknown>;

const asArray = <T,>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const clean = (s: string | null | undefined, max = 300) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

function stockFrom(v: string): StockStatus {
  const s = v.toLowerCase().replace(/^https?:\/\/schema\.org\//, "");
  if (s === "limitedavailability") return "LOW_STOCK";
  if (s === "instoreonly") return "OUT_OF_STOCK"; // not buyable online
  return parseStock(s);
}

/** Rupees from a JSON-LD or attribute value: numbers are rupees, strings may carry ₹ and commas. */
function rupees(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null;
  const s = str(v).trim();
  return s ? parsePrice(s) : null;
}

/** Every object in the JSON-LD blocks, including those inside @graph and arrays. */
function walk(node: unknown, out: Json[], depth = 0) {
  if (depth > 8 || node == null) return;
  if (Array.isArray(node)) {
    for (const n of node) walk(n, out, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const o = node as Json;
  out.push(o);
  if (o["@graph"]) walk(o["@graph"], out, depth + 1);
}

const isType = (o: Json, type: string) => asArray(o["@type"] as string | string[]).some((t) => str(t).toLowerCase() === type.toLowerCase());

function fromJsonLd($: cheerio.CheerioAPI) {
  const objects: Json[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).text()), objects);
    } catch {
      /* broken JSON-LD on the page: ignore that block */
    }
  });
  const product = objects.find((o) => isType(o, "Product") || isType(o, "ProductGroup"));
  if (!product) return null;

  let offers = asArray(product.offers as Json | Json[]);
  // ProductGroup: offers sit on the variants.
  if (!offers.length) offers = asArray(product.hasVariant as Json[]).flatMap((v) => asArray((v as Json).offers as Json | Json[]));
  let price: number | null = null;
  let currency: string | null = null;
  let stock: StockStatus = "UNKNOWN";
  let shipping: number | null = null;
  for (const offer of offers) {
    const spec = asArray(offer.priceSpecification as Json | Json[])[0];
    const p = rupees(offer.price ?? offer.lowPrice ?? spec?.price);
    if (p === null) continue;
    const cur = str(offer.priceCurrency ?? spec?.priceCurrency).toUpperCase() || null;
    // Several offers: keep the cheapest in INR.
    if (cur && cur !== "INR") {
      currency ??= cur;
      continue;
    }
    if (price === null || p < price) {
      price = p;
      currency = cur;
      stock = offer.availability ? stockFrom(str(offer.availability)) : "UNKNOWN";
      const rate = asArray(offer.shippingDetails as Json | Json[])
        .map((d) => asArray(d.shippingRate as Json | Json[])[0])
        .find(Boolean);
      shipping = rate ? (rupees(rate.value) ?? (str(rate.value) === "0" ? 0 : null)) : null;
    }
  }
  const brand = product.brand;
  return {
    price,
    foreignCurrency: price === null && currency && currency !== "INR" ? currency : null,
    stock,
    shipping,
    title: clean(str(product.name)),
    ean: normalizeGtin(str(product.gtin13 ?? product.gtin ?? product.gtin14 ?? product.gtin12 ?? product.gtin8)),
    mpn: str(product.mpn) ? normalizeMpn(str(product.mpn)) && clean(str(product.mpn), 64) : null,
    brand: clean(typeof brand === "object" && brand ? str((brand as Json).name) : str(brand), 80),
  };
}

function fromMicrodata($: cheerio.CheerioAPI) {
  const el = $('[itemprop="price"]').first();
  if (!el.length) return null;
  const price = rupees(el.attr("content") ?? el.text());
  const cur = ($('[itemprop="priceCurrency"]').first().attr("content") ?? "").toUpperCase();
  const av = $('[itemprop="availability"]').first();
  return {
    price: cur && cur !== "INR" ? null : price,
    foreignCurrency: cur && cur !== "INR" ? cur : null,
    stock: av.length ? stockFrom(av.attr("href") ?? av.attr("content") ?? av.text()) : ("UNKNOWN" as StockStatus),
  };
}

function fromMeta($: cheerio.CheerioAPI) {
  const meta = (name: string) => $(`meta[property="${name}"], meta[name="${name}"]`).first().attr("content") ?? "";
  const amount = meta("product:price:amount") || meta("og:price:amount");
  if (!amount) return null;
  const cur = (meta("product:price:currency") || meta("og:price:currency")).toUpperCase();
  const av = meta("product:availability") || meta("og:availability");
  return {
    price: cur && cur !== "INR" ? null : rupees(amount),
    foreignCurrency: cur && cur !== "INR" ? cur : null,
    stock: av ? stockFrom(av) : ("UNKNOWN" as StockStatus),
  };
}

export function extractOffer(html: string, selectors: Selectors = {}): Extracted {
  const $ = cheerio.load(html);
  const ld = fromJsonLd($);
  const micro = fromMicrodata($);
  const meta = fromMeta($);

  const out: Extracted = {
    price: null,
    shipping: ld?.shipping ?? null,
    stock: "UNKNOWN",
    title: ld?.title ?? clean($('meta[property="og:title"]').attr("content")) ?? clean($("h1").first().text()) ?? clean($("title").text()),
    ean: ld?.ean ?? null,
    mpn: ld?.mpn ?? null,
    brand: ld?.brand ?? null,
    via: null,
    foreignCurrency: null,
  };

  for (const [via, r] of [["json-ld", ld], ["microdata", micro], ["meta", meta]] as const) {
    if (r?.price != null && out.price === null) {
      out.price = r.price;
      out.via = via;
    }
    if (out.stock === "UNKNOWN" && r && r.stock !== "UNKNOWN") out.stock = r.stock;
    if (!out.foreignCurrency && r?.foreignCurrency) out.foreignCurrency = r.foreignCurrency;
  }

  // Shop-specific selectors from the admin win over everything above.
  if (selectors.price) {
    const t = $(selectors.price).first();
    const p = t.length ? rupees(t.attr("content") ?? t.text()) : null;
    if (p !== null) {
      out.price = p;
      out.via = "selector";
    }
  }
  if (selectors.stock) {
    const t = $(selectors.stock).first();
    if (t.length) out.stock = stockFrom(t.attr("content") ?? t.text());
  }
  if (selectors.shipping) {
    const t = $(selectors.shipping).first();
    if (t.length) {
      const text = (t.attr("content") ?? t.text()).trim();
      out.shipping = /free/i.test(text) ? 0 : rupees(text);
    }
  }
  if (selectors.title) out.title = clean($(selectors.title).first().text()) ?? out.title;
  if (out.price !== null) out.foreignCurrency = null;
  return out;
}

/** A captcha / bot-check page served in place of the product (Amazon, Cloudflare and similar). */
export function isBlockPage(html: string) {
  return /validateCaptcha|api-services-support@amazon|Robot Check|cf-chl-|Just a moment\.\.\.|Attention Required! \| Cloudflare|g-recaptcha|h-captcha|px-captcha/i.test(html.slice(0, 200_000));
}
