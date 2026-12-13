/**
 * Turns one raw feed row (column → string) into an offer. Pure functions, no I/O.
 */
import type { StockStatus } from "@/generated/prisma/enums";
import type { FeedConfig } from "./config";
import type { FeedFieldKey, FieldMapping } from "./fields";

export type RawRow = Record<string, string>;

export type NormalizedOffer = {
  externalId: string;
  title: string;
  url: string;
  price: number; // paise
  shipping: number | null; // paise, null = unknown
  stock: StockStatus;
  deliveryDays: number | null;
  brand: string | null;
  ean: string | null;
  mpn: string | null;
  category: string | null;
  imageUrl: string | null;
  affiliateUrl: string | null;
  sellerName: string | null;
  shopName: string | null;
  digitalRegion: string | null;
};

export type RowError = { row: number; field?: string; message: string };

/** Value of a mapped field: column, "a|b" alternatives, or "=literal". */
export function readField(row: RawRow, spec: string | undefined): string {
  if (!spec) return "";
  if (spec.startsWith("=")) return spec.slice(1).trim();
  for (const col of spec.split("|")) {
    const v = row[col.trim()];
    if (v !== undefined && v.trim() !== "") return v.trim();
  }
  return "";
}

/**
 * "₹1,29,999.00" → 12999900, "1299 INR" → 129900, "1.299,50" → 129950. Returns paise or null.
 * Indian and international digit grouping both work.
 */
export function parsePrice(input: string, unit: "rupees" | "paise" = "rupees"): number | null {
  let s = input.replace(/[^\d.,-]/g, "");
  if (!s || s.includes("-")) return null; // negative or a range ("1299 - 1499")
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Whichever separator comes last is the decimal point.
    s = lastDot > lastComma ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  } else if (lastComma >= 0) {
    // "1,299" / "1,29,999" are thousands; "12,5" / "12,50" are decimals.
    s = /,\d{3}$/.test(s) ? s.replace(/,/g, "") : s.replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
  } else if ((s.match(/\./g) ?? []).length > 1) {
    // "1.299.999" → thousands dots; "1.299.99" → the last dot is the decimal point.
    s = /\.\d{3}$/.test(s) ? s.replace(/\./g, "") : s.replace(/\.(?=.*\.)/g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  const paise = unit === "paise" ? Math.round(n) : Math.round(n * 100);
  return paise > 0 && paise < 1_00_00_000_00 ? paise : null; // below ₹1 crore
}

const IN = ["in stock", "instock", "in_stock", "available", "true", "yes", "y", "1", "ready to ship", "ships today"];
const OUT = ["out of stock", "outofstock", "out_of_stock", "sold out", "soldout", "unavailable", "not available", "false", "no", "n", "0", "discontinued", "currently unavailable"];
const PRE = ["preorder", "pre-order", "pre order", "backorder", "back order", "coming soon"];
const LOW = ["limited", "limited stock", "low stock", "few left", "only few left", "last items"];

export function parseStock(input: string): StockStatus {
  const s = input.toLowerCase().replace(/^https?:\/\/schema\.org\//, "").trim();
  if (!s) return "UNKNOWN";
  if (/^\d+$/.test(s) && s !== "0" && s !== "1") {
    const qty = Number(s);
    return qty > 5 ? "IN_STOCK" : "LOW_STOCK";
  }
  const word = s.replace(/[\s_-]+/g, " ");
  if (IN.includes(s) || IN.includes(word)) return "IN_STOCK";
  if (OUT.includes(s) || OUT.includes(word)) return "OUT_OF_STOCK";
  if (PRE.includes(s) || PRE.includes(word)) return "PREORDER";
  if (LOW.includes(s) || LOW.includes(word) || /^only \d+ left/.test(word)) return "LOW_STOCK";
  if (/out of stock|sold out|unavailable/.test(word)) return "OUT_OF_STOCK";
  if (/in stock|available/.test(word)) return "IN_STOCK";
  return "UNKNOWN";
}

/** GTIN-8/12/13/14 with a valid check digit → EAN-13 (or EAN-8). Anything else → null. */
export function normalizeGtin(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 14 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) d = `0${d}`;
  if (d.length !== 13 && d.length !== 8) return null;
  if (/^0+$/.test(d)) return null;
  const digits = d.split("").map(Number);
  const check = digits.pop()!;
  // Weights 3,1,3,1… from the right, excluding the check digit.
  const sum = digits.reverse().reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check ? d : null;
}

/** MPNs compare without case, spaces and punctuation: "RTX5070-TWIN OC" = "rtx5070twinoc". */
export const normalizeMpn = (input: string) => {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length >= 3 ? s.slice(0, 64) : null;
};

/** "2-4 days" → 4, "Ships in 3 days" → 3, "24 hours" → 1. */
export function parseDeliveryDays(input: string): number | null {
  const nums = (input.match(/\d+/g) ?? []).map(Number).filter((n) => n < 1000);
  if (!nums.length) return null;
  const max = Math.max(...nums);
  const days = /hour|hrs?\b/i.test(input) ? Math.ceil(max / 24) : /week/i.test(input) ? max * 7 : max;
  return days >= 0 && days <= 120 ? days : null;
}

export function cleanUrl(input: string): string | null {
  try {
    const u = new URL(input.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);
const textOrNull = (s: string, max = 200) => (s ? clip(s.replace(/\s+/g, " "), max) : null);

/** Map and validate one row. Errors name the field so the admin can fix the mapping. */
export function normalizeRow(
  row: RawRow,
  rowNumber: number,
  mapping: FieldMapping,
  config: Pick<FeedConfig, "priceUnit">,
): { offer: NormalizedOffer } | { error: RowError } {
  const get = (k: FeedFieldKey) => readField(row, mapping[k]);
  const fail = (field: string, message: string) => ({ error: { row: rowNumber, field, message } });

  const title = textOrNull(get("title"), 300);
  if (!title) return fail("title", "Title is empty.");

  const url = cleanUrl(get("url"));
  if (!url) return fail("url", get("url") ? `Not a valid http(s) URL: “${clip(get("url"), 80)}”.` : "Product URL is empty.");

  const rawPrice = get("price");
  let price = parsePrice(rawPrice, config.priceUnit);
  if (price === null) return fail("price", rawPrice ? `Can't read the price “${clip(rawPrice, 40)}”.` : "Price is empty.");
  const sale = parsePrice(get("salePrice"), config.priceUnit);
  if (sale !== null && sale < price) price = sale;

  const rawShipping = get("shipping");
  const shipping = rawShipping ? parsePrice(rawShipping, config.priceUnit) ?? (/^(0|free)/i.test(rawShipping) ? 0 : null) : null;

  const externalId = clip(get("externalId") || url, 200);
  const rawEan = get("ean");

  return {
    offer: {
      externalId,
      title,
      url,
      price,
      shipping,
      stock: parseStock(get("stock")),
      deliveryDays: parseDeliveryDays(get("deliveryDays")),
      brand: textOrNull(get("brand"), 80),
      ean: rawEan ? normalizeGtin(rawEan) : null,
      mpn: textOrNull(get("mpn"), 80),
      category: textOrNull(get("category"), 200),
      imageUrl: cleanUrl(get("imageUrl")),
      affiliateUrl: cleanUrl(get("affiliateUrl")),
      sellerName: textOrNull(get("sellerName"), 120),
      shopName: textOrNull(get("shopName"), 120),
      digitalRegion: textOrNull(get("digitalRegion"), 60),
    },
  };
}

/** Query parameters that only track the visitor; they never change which product a URL shows. */
export const TRACKING_PARAMS = /^(utm_[a-z]+|gclid|fbclid|msclkid|ref|ref_|affid|affExtParam\d*|aff_[a-z]+|tag|srsltid)$/i;

/**
 * Comparable form of a product URL, for spotting duplicates:
 * lower-case host without "www.", no tracking parameters, no fragment, no trailing slash.
 */
export function urlKey(url: string): string {
  try {
    const u = new URL(url);
    const params = [...u.searchParams.entries()]
      .filter(([k]) => !TRACKING_PARAMS.test(k))
      .sort(([a], [b]) => a.localeCompare(b));
    const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "") || "/"}${query}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Finds rows that describe the same product as an earlier row of the same feed (same ID,
 * EAN or URL). Returns row index → index of the first row. Used by the admin preview.
 */
export function findDuplicateRows(offers: (NormalizedOffer | null)[]): Map<number, { of: number; by: "ID" | "EAN" | "URL" }> {
  const firstBy = new Map<string, number>();
  const out = new Map<number, { of: number; by: "ID" | "EAN" | "URL" }>();
  offers.forEach((o, i) => {
    if (!o) return;
    const keys: ["ID" | "EAN" | "URL", string][] = [["ID", `i|${o.externalId}`], ["URL", `u|${urlKey(o.url)}`]];
    if (o.ean) keys.push(["EAN", `e|${o.ean}`]);
    const hit = keys.find(([, k]) => firstBy.has(k));
    if (hit) {
      out.set(i, { of: firstBy.get(hit[1])!, by: hit[0] });
      return;
    }
    for (const [, k] of keys) firstBy.set(k, i);
  });
  return out;
}
