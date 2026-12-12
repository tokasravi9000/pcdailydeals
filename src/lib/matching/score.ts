/**
 * Title scorer: how likely is it that a shop's offer is a given catalogue product?
 * Pure functions (no database), so they are easy to test and to explain in the admin.
 *
 *   score = 0.70 × title + 0.10 × brand + 0.20 × specs        (0–1)
 *
 * - title: half Dice similarity, half "how many of the product's words are in the offer title"
 *   (shop titles add lots of extra words such as "Graphics Card with DLSS 4").
 * - brand: same brand 1, unknown 0.5; a different brand is a conflict.
 * - specs: the category's match-key specs (VRAM, capacity, chipset…) found in the offer title.
 * Any conflict (other brand, 8 GB vs 16 GB, "Ti" on one side only, 5070 vs 5080) caps the score
 * at 0.5, so the offer is never matched automatically.
 */
import { titleTokens, unitKey, unitNumbers } from "./text";

export type MatchSpecField = { key: string; label: string; type: string; unit: string | null; options: string[] };

export type ScoreProduct = {
  id: string;
  name: string;
  brandId: string | null;
  specs: Record<string, unknown>;
  /** Normalised MPNs of the product (without the brand prefix). */
  mpns: string[];
};

export type ScoreOffer = { title: string; brandId: string | null };

export type Reason = { label: string; ok: boolean | null; detail?: string };

export type ScoreResult = { score: number; title: number; conflict: boolean; mpnInTitle: boolean; reasons: Reason[] };

/** Words that make a different product when only one side has them. */
const VARIANT_WORDS = new Set(["ti", "super", "xt", "xtx", "gre", "pro", "max", "plus", "ultra", "mini", "lite", "air", "slim", "se"]);
export const CONFLICT_CAP = 0.5;

const weight = (t: string) => (/\d/.test(t) ? 2 : 1);

/** 0–1: Dice similarity blended with coverage of the product's words in the offer title. */
export function titleScore(offerTitle: string, productName: string) {
  const A = new Set(titleTokens(offerTitle));
  const B = new Set(titleTokens(productName));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  let wa = 0;
  let wb = 0;
  for (const t of A) wa += weight(t);
  for (const t of B) {
    wb += weight(t);
    if (A.has(t)) inter += weight(t);
  }
  const dice = (2 * inter) / (wa + wb);
  const coverage = inter / wb;
  return 0.5 * dice + 0.5 * coverage;
}

const fmt = (v: unknown, unit: string | null) => `${String(v)}${unit ? ` ${unit}` : ""}`;

/** Does the offer title say the same as the product's match-key spec? true / false (conflict) / null (doesn't say). */
function checkSpec(field: MatchSpecField, value: unknown, tokens: Set<string>, numbers: Record<string, number[]>): Reason | null {
  if (value === undefined || value === null || value === "") return null;
  if (field.type === "NUMBER") {
    const unit = unitKey(field.unit);
    const n = typeof value === "number" ? value : Number(value);
    if (!unit || !Number.isFinite(n)) return null;
    const seen = numbers[unit];
    if (!seen?.length) return { label: field.label, ok: null, detail: `${fmt(n, field.unit)} not in title` };
    const ok = seen.some((x) => Math.abs(x - n) < 1e-6);
    return { label: field.label, ok, detail: ok ? fmt(n, field.unit) : `product ${fmt(n, field.unit)}, title says ${[...new Set(seen)].join("/")} ${field.unit}` };
  }
  if (field.type === "ENUM" || field.type === "TEXT") {
    const want = titleTokens(String(value));
    if (!want.length) return null;
    const has = (opt: string) => {
      const t = titleTokens(opt);
      return t.length > 0 && t.every((x) => tokens.has(x));
    };
    // The most specific option the title names ("RTX 5070 Ti" beats "RTX 5070").
    const named = field.options.filter(has).sort((a, b) => titleTokens(b).length - titleTokens(a).length)[0];
    const mine = want.every((x) => tokens.has(x));
    if (named && titleTokens(named).join(" ") !== want.join(" ")) {
      return { label: field.label, ok: false, detail: `product ${String(value)}, title says ${named}` };
    }
    if (mine) return { label: field.label, ok: true, detail: String(value) };
    return { label: field.label, ok: null, detail: `${String(value)} not in title` };
  }
  return null;
}

export function scoreOffer(offer: ScoreOffer, product: ScoreProduct, fields: MatchSpecField[]): ScoreResult {
  const reasons: Reason[] = [];
  const offerTokens = new Set(titleTokens(offer.title));
  const productTokens = new Set(titleTokens(product.name));
  const numbers = unitNumbers(offer.title);
  let conflict = false;

  // Title
  const title = titleScore(offer.title, product.name);
  reasons.push({ label: "Title", ok: title >= 0.8 ? true : title < 0.5 ? false : null, detail: `${Math.round(title * 100)} %` });

  // Brand
  let brand = 0.5;
  if (offer.brandId && product.brandId) {
    if (offer.brandId === product.brandId) {
      brand = 1;
      reasons.push({ label: "Brand", ok: true });
    } else {
      conflict = true;
      brand = 0;
      reasons.push({ label: "Brand", ok: false, detail: "different brand" });
    }
  } else {
    reasons.push({ label: "Brand", ok: null, detail: offer.brandId ? "product has no brand" : "brand not recognised" });
  }

  // Specs
  let matched = 0;
  let known = 0;
  for (const f of fields) {
    const r = checkSpec(f, product.specs[f.key], offerTokens, numbers);
    if (!r) continue;
    reasons.push(r);
    if (r.ok === null) continue;
    known++;
    if (r.ok) matched++;
    else conflict = true;
  }
  const specs = known ? matched / known : 0.5;

  // Variant words: "RTX 5070" must not match "RTX 5070 Ti".
  const onlyOne = [...VARIANT_WORDS].filter((w) => offerTokens.has(w) !== productTokens.has(w));
  if (onlyOne.length) {
    conflict = true;
    reasons.push({ label: "Variant", ok: false, detail: onlyOne.map((w) => `“${w}” ${offerTokens.has(w) ? "only in offer" : "only in product"}`).join(", ") });
  }

  // Model numbers: a 3+ digit number of the product that the offer lacks while it names another one of the same length.
  // Numbers that are sizes ("512" in 512GB) are checked by the specs, not here.
  const sizes = new Set([...Object.values(numbers), ...Object.values(unitNumbers(product.name))].flat().map(String));
  const numTokens = (s: Set<string>) => [...s].filter((t) => /^\d{3,5}$/.test(t) && !sizes.has(t));
  const pNums = numTokens(productTokens);
  const oNums = new Set(numTokens(offerTokens));
  const clash = pNums.filter((n) => !oNums.has(n) && [...oNums].some((o) => o.length === n.length && !productTokens.has(o)));
  if (clash.length) {
    conflict = true;
    reasons.push({ label: "Model number", ok: false, detail: `product ${clash.join(", ")}, offer ${[...oNums].filter((o) => !productTokens.has(o)).join(", ")}` });
  }

  // Sizes written in both names: 13" vs 15", 144 Hz vs 165 Hz, 750 W vs 850 W.
  const nameNumbers = unitNumbers(product.name);
  for (const unit of ["inch", "hz", "w"]) {
    const mine = nameNumbers[unit];
    const theirs = numbers[unit];
    if (!mine?.length || !theirs?.length) continue;
    if (!mine.some((n) => theirs.includes(n))) {
      conflict = true;
      reasons.push({ label: unit === "inch" ? "Screen size" : unit === "hz" ? "Refresh rate" : "Wattage", ok: false, detail: `product ${mine.join("/")}, offer ${theirs.join("/")} ${unit === "inch" ? "inch" : unit.toUpperCase()}` });
    }
  }

  // MPN printed in the offer title ("… ZT-B50700H-10P"): as good as an identifier match.
  const compact = offer.title.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const mpnInTitle = product.mpns.some((m) => m.length >= 6 && compact.includes(m));
  if (mpnInTitle) reasons.push({ label: "MPN in title", ok: true });

  let score = 0.7 * title + 0.1 * brand + 0.2 * specs;
  if (mpnInTitle && !conflict) score = Math.max(score, 0.97);
  if (conflict) score = Math.min(score, CONFLICT_CAP);
  return { score: Math.round(score * 1000) / 1000, title, conflict, mpnInTitle, reasons };
}
