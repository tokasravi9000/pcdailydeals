/**
 * Text helpers shared by the built-in search (used when Meilisearch is not running) and
 * the autocomplete. Pure functions, safe on the server and in tests.
 */

/** Lower case, accents removed, letters and digits split apart: "RTX5070Ti" → "rtx 5070 ti". */
export function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function tokenize(s: string): string[] {
  const n = normalizeQuery(s);
  return n ? n.split(" ") : [];
}

/** Letters and digits only, leading zeros dropped: for EAN / part-number look-ups. */
export function compactCode(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^0+(?=\d)/, "");
}

/**
 * Edit distance with adjacent swaps counted as one edit (so "5007" is one typo from "5070").
 * Stops early and returns max + 1 once the distance is known to exceed `max`.
 */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) rows.push([i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2][j - 2] + 1);
      rows[i][j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
  }
  return rows[a.length][b.length];
}

/** Typos allowed for a query word of this length (Meilisearch uses the same idea). */
export const typoBudget = (len: number) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

/**
 * How well one query word matches a list of words: 1 exact, 0.85 prefix of the last word
 * (the user is still typing), 0.7 prefix of a longer earlier word, 0.55 with typos, 0 none.
 */
export function wordScore(q: string, words: readonly string[], isLast: boolean): number {
  let best = 0;
  const budget = typoBudget(q.length);
  for (const w of words) {
    if (w === q) return 1;
    if (w.startsWith(q) && (isLast || q.length >= 3)) best = Math.max(best, isLast ? 0.85 : 0.7);
    else if (budget > 0 && best < 0.55 && editDistance(q, w, budget) <= budget) best = 0.55;
  }
  return best;
}
