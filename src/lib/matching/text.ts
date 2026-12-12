/**
 * Title normalisation and similarity, shared by the admin duplicate check and the
 * offer matcher. Pure functions.
 */

const STOP = new Set([
  "the", "a", "an", "and", "with", "for", "of", "in", "by", "to", "on", "new", "original", "genuine", "india",
  "edition", "version", "pc", "desktop", "graphics", "card", "processor", "memory", "drive", "solid", "state",
  "internal", "kit", "series", "laptop", "notebook", "black", "white", "buy", "online", "best", "price",
]);

/** "ASUS TUF RTX5070Ti-O16G 16GB" → ["asus","tuf","rtx","5070","ti","o16g","16","gb"] */
export function titleTokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\+/g, " plus ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z]{2,})(\d)/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t && !STOP.has(t));
}

export const normalizeTitle = (s: string) => titleTokens(s).join(" ");

/** Dice coefficient over token sets, 0–1. Numbers count double: "5070" vs "5080" matters. */
export function titleSimilarity(a: string, b: string): number {
  const A = new Set(titleTokens(a));
  const B = new Set(titleTokens(b));
  if (!A.size || !B.size) return 0;
  const w = (t: string) => (/\d/.test(t) ? 2 : 1);
  let inter = 0;
  let total = 0;
  for (const t of A) {
    total += w(t);
    if (B.has(t)) inter += w(t);
  }
  for (const t of B) total += w(t);
  return (2 * inter) / total;
}

/** Spec units as the title parser names them: "MT/s" → "mhz", "cores" → "cores", "\"" → "inch". */
export function unitKey(unit: string | null | undefined): string | null {
  if (!unit) return null;
  const u = unit.trim().toLowerCase();
  if (u === "tb" || u === "gb" || u === "g") return "gb";
  if (u === "mt/s" || u === "mts" || u === "mhz") return "mhz";
  if (u === '"' || u === "in" || u === "inch" || u === "inches") return "inch";
  if (u.startsWith("core")) return "cores";
  if (u.startsWith("device") || u === "pcs" || u === "users" || u === "user") return "devices";
  if (["w", "hz", "ghz", "mb", "mm"].includes(u)) return u;
  return null;
}

/**
 * Number + unit pairs in a title, for spec checks:
 * "32GB (2x16GB) DDR5 6000MT/s" → { gb: [32, 16, 32], mhz: [6000] }. Kits ("2x16GB") also add the total.
 */
export function unitNumbers(s: string): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  const push = (unit: string, n: number) => (out[unit] ??= []).push(n);
  const re = /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*-?\s*(tb|gb|g|mb|mt\/s|mhz|ghz|w|hz|mm|inch(?:es)?|in|"|cores?|devices?|users?|pcs)(?![a-z0-9])/gi;
  for (const m of s.matchAll(re)) {
    let n = Number(m[2].replace(",", "."));
    const raw = m[3].toLowerCase();
    if (raw === "tb") n *= 1000;
    const unit = unitKey(raw);
    if (!unit || !Number.isFinite(n)) continue;
    push(unit, n);
    if (m[1]) push(unit, Number(m[1]) * n);
  }
  return out;
}
