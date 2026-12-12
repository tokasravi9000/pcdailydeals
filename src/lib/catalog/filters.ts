/**
 * Listing filters: turn a category's spec template + its products into facets,
 * parse the URL into a filter state, filter, count, sort and paginate.
 * Pure functions — no database access — so they are easy to test and to replace
 * with a search engine later.
 *
 * URL format (stable, shareable):
 *   ?brand=asus&brand=msi          brands
 *   ?min=20000&max=60000           price in rupees (total incl. shipping)
 *   ?stock=1                       in stock only
 *   ?vram_gb=12&vram_gb=16         spec values (any of)
 *   ?length_mm_min=200&length_mm_max=300   spec ranges
 *   ?sort=price-asc&page=2
 */
import { formatSpec, type SpecFieldLite } from "./specs";
import type { ListingProduct } from "./listing";

export const PAGE_SIZE = 24;

export const SORTS = [
  { value: "popular", label: "Most shops" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "drop", label: "Biggest price drop" },
  { value: "newest", label: "Newest" },
] as const;
export type SortKey = (typeof SORTS)[number]["value"];

/** Query parameter names a spec key may never use (the admin rejects them in phase 2). */
export const RESERVED_PARAMS = ["brand", "min", "max", "stock", "sort", "page", "q"];

export type FacetField = SpecFieldLite & { filterable: boolean; options: string[] };

export type FacetDef =
  | { kind: "values"; key: string; label: string; field: FacetField; options: { value: string; label: string }[] }
  | { kind: "range"; key: string; label: string; field: FacetField; unit: string | null; bounds: { min: number; max: number } };

export type FilterState = {
  brands: string[];
  min?: number;
  max?: number;
  inStock: boolean;
  values: Record<string, string[]>;
  ranges: Record<string, { min?: number; max?: number }>;
  sort: SortKey;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (v === undefined ? [] : Array.isArray(v) ? v : [v]).map((s) => s.trim()).filter(Boolean);

const num = (v: string | string[] | undefined) => {
  const s = list(v)[0];
  if (!s) return undefined;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** The comparable string values a product has for a field. */
function productValues(p: ListingProduct, field: FacetField): string[] {
  const v = p.specs[field.key];
  if (v === null || v === undefined || v === "") return [];
  if (field.type === "BOOLEAN") return [v ? "1" : "0"];
  if (Array.isArray(v)) return v.map(String);
  return [String(v)];
}

// ── facet definitions ───────────────────────────────────

const MAX_VALUE_OPTIONS = 12;
const MAX_TEXT_OPTIONS = 15;

export function buildFacetDefs(products: ListingProduct[], fields: FacetField[]): FacetDef[] {
  const defs: FacetDef[] = [];
  for (const field of fields) {
    if (!field.filterable || RESERVED_PARAMS.includes(field.key)) continue;
    const seen = new Set<string>();
    for (const p of products) for (const v of productValues(p, field)) seen.add(v);
    if (seen.size < 2) continue;

    if (field.type === "NUMBER") {
      const nums = [...seen].map(Number).filter(Number.isFinite).sort((a, b) => a - b);
      if (nums.length <= MAX_VALUE_OPTIONS) {
        defs.push({
          kind: "values",
          key: field.key,
          label: field.label,
          field,
          options: nums.map((n) => ({ value: String(n), label: formatSpec(field, n) ?? String(n) })),
        });
      } else {
        defs.push({
          kind: "range",
          key: field.key,
          label: field.label,
          field,
          unit: field.unit,
          bounds: { min: nums[0], max: nums[nums.length - 1] },
        });
      }
      continue;
    }
    if (field.type === "TEXT" && seen.size > MAX_TEXT_OPTIONS) continue;

    let values = [...seen];
    if (field.type === "BOOLEAN") values = ["1", "0"].filter((v) => seen.has(v));
    else if (field.options.length) {
      const order = new Map(field.options.map((o, i) => [o, i]));
      values.sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b));
    } else values.sort((a, b) => a.localeCompare(b));

    defs.push({
      kind: "values",
      key: field.key,
      label: field.label,
      field,
      options: values.map((v) => ({ value: v, label: field.type === "BOOLEAN" ? (v === "1" ? "Yes" : "No") : v })),
    });
  }
  return defs;
}

// ── URL ⇄ state ─────────────────────────────────────────

export function parseFilters(sp: Params, defs: FacetDef[]): FilterState {
  const sortParam = list(sp.sort)[0];
  const sort = (SORTS.find((s) => s.value === sortParam)?.value ?? "popular") as SortKey;
  const state: FilterState = {
    brands: list(sp.brand),
    min: num(sp.min),
    max: num(sp.max),
    inStock: list(sp.stock)[0] === "1",
    values: {},
    ranges: {},
    sort,
    page: Math.max(1, Math.floor(num(sp.page) ?? 1)),
  };
  for (const d of defs) {
    if (d.kind === "values") {
      const allowed = new Set(d.options.map((o) => o.value));
      const picked = list(sp[d.key]).filter((v) => allowed.has(v));
      if (picked.length) state.values[d.key] = picked;
    } else {
      const r = { min: num(sp[`${d.key}_min`]), max: num(sp[`${d.key}_max`]) };
      if (r.min !== undefined || r.max !== undefined) state.ranges[d.key] = r;
    }
  }
  return state;
}

export function toSearchParams(s: FilterState): URLSearchParams {
  const q = new URLSearchParams();
  for (const b of s.brands) q.append("brand", b);
  if (s.min !== undefined) q.set("min", String(s.min));
  if (s.max !== undefined) q.set("max", String(s.max));
  if (s.inStock) q.set("stock", "1");
  for (const [k, vs] of Object.entries(s.values)) for (const v of vs) q.append(k, v);
  for (const [k, r] of Object.entries(s.ranges)) {
    if (r.min !== undefined) q.set(`${k}_min`, String(r.min));
    if (r.max !== undefined) q.set(`${k}_max`, String(r.max));
  }
  if (s.sort !== "popular") q.set("sort", s.sort);
  if (s.page > 1) q.set("page", String(s.page));
  return q;
}

export function hrefFor(base: string, s: FilterState) {
  const q = toSearchParams(s).toString();
  return q ? `${base}?${q}` : base;
}

/** True when any filter (not sort/page) is active. */
export function hasFilters(s: FilterState) {
  return (
    s.brands.length > 0 || s.min !== undefined || s.max !== undefined || s.inStock ||
    Object.keys(s.values).length > 0 || Object.keys(s.ranges).length > 0
  );
}

// ── filtering, counting, sorting ────────────────────────

type Skip = "brand" | "price" | "stock" | string;

export function applyFilters(products: ListingProduct[], s: FilterState, defs: FacetDef[], skip?: Skip) {
  const byKey = new Map(defs.map((d) => [d.key, d]));
  return products.filter((p) => {
    if (skip !== "brand" && s.brands.length && !(p.brandSlug && s.brands.includes(p.brandSlug))) return false;
    if (skip !== "stock" && s.inStock && p.inStockCount === 0) return false;
    if (skip !== "price") {
      if (s.min !== undefined && (p.lowestTotal === null || p.lowestTotal < s.min * 100)) return false;
      if (s.max !== undefined && (p.lowestTotal === null || p.lowestTotal > s.max * 100)) return false;
    }
    for (const [key, picked] of Object.entries(s.values)) {
      if (key === skip) continue;
      const d = byKey.get(key);
      if (!d) continue;
      if (!productValues(p, d.field).some((v) => picked.includes(v))) return false;
    }
    for (const [key, r] of Object.entries(s.ranges)) {
      if (key === skip) continue;
      const v = Number(p.specs[key]);
      if (!Number.isFinite(v)) return false;
      if (r.min !== undefined && v < r.min) return false;
      if (r.max !== undefined && v > r.max) return false;
    }
    return true;
  });
}

/** Counts per option, computed with every *other* filter applied (standard faceted search). */
export function facetCounts(products: ListingProduct[], s: FilterState, defs: FacetDef[]) {
  const counts: Record<string, Map<string, number>> = {};
  for (const d of defs) {
    if (d.kind !== "values") continue;
    const m = new Map<string, number>();
    for (const p of applyFilters(products, s, defs, d.key)) {
      for (const v of new Set(productValues(p, d.field))) m.set(v, (m.get(v) ?? 0) + 1);
    }
    counts[d.key] = m;
  }
  const brandCounts = new Map<string, number>();
  for (const p of applyFilters(products, s, defs, "brand")) {
    if (p.brandSlug) brandCounts.set(p.brandSlug, (brandCounts.get(p.brandSlug) ?? 0) + 1);
  }
  const inStockCount = applyFilters(products, s, defs, "stock").filter((p) => p.inStockCount > 0).length;
  return { values: counts, brands: brandCounts, inStock: inStockCount };
}

export function dropPercent(p: ListingProduct) {
  if (!p.avg30 || p.lowestTotal === null) return 0;
  return (p.avg30 - p.lowestTotal) / p.avg30;
}

export function sortProducts<T extends ListingProduct>(products: T[], sort: SortKey): T[] {
  const price = (p: ListingProduct) => p.lowestTotal ?? Number.MAX_SAFE_INTEGER;
  const sorted = [...products];
  switch (sort) {
    case "price-asc":
      return sorted.sort((a, b) => price(a) - price(b));
    case "price-desc":
      return sorted.sort((a, b) => (b.lowestTotal ?? -1) - (a.lowestTotal ?? -1));
    case "drop":
      return sorted.sort((a, b) => dropPercent(b) - dropPercent(a));
    case "newest":
      return sorted.sort((a, b) => (b.releasedAt ?? 0) - (a.releasedAt ?? 0));
    default:
      // In-stock first, then most shops, then cheapest.
      return sorted.sort(
        (a, b) =>
          Number(b.inStockCount > 0) - Number(a.inStockCount > 0) ||
          b.offerCount - a.offerCount ||
          price(a) - price(b),
      );
  }
}

/** Brand options for the facet, from every product of the category. */
export function brandOptions(products: ListingProduct[]) {
  const m = new Map<string, string>();
  for (const p of products) if (p.brandSlug && p.brandName) m.set(p.brandSlug, p.brandName);
  return [...m.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

export function priceBounds(products: ListingProduct[]) {
  const prices = products.map((p) => p.lowestTotal).filter((n): n is number => n !== null);
  if (!prices.length) return null;
  return { min: Math.floor(Math.min(...prices) / 100), max: Math.ceil(Math.max(...prices) / 100) };
}
