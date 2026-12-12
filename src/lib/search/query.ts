import "server-only";
import { getSearchCorpus, type SearchDoc } from "./corpus";
import { meili, PRODUCTS_INDEX } from "./meili";
import { compactCode, tokenize, wordScore } from "./text";

export type SearchResult = {
  /** Best match first. */
  hits: SearchDoc[];
  /** True when no product matched every word, so these match only some of them. */
  partial: boolean;
  engine: "meilisearch" | "built-in";
};

const MAX_HITS = 1000;
/** Logged at most once a minute, not on every keystroke. */
let lastWarning = 0;
/** A search box must answer fast: past this, the built-in search takes over. */
const MEILI_TIMEOUT_MS = 1500;

/**
 * Finds products for a query. Meilisearch (typo-tolerant, fast on large catalogues) when
 * MEILI_URL is set and answering; otherwise the built-in search below, which also forgives
 * one typo per word. Either way the hits come from the cached catalogue, so prices are current.
 */
export async function searchCatalog(q: string): Promise<SearchResult> {
  const query = q.trim().slice(0, 100);
  if (!query) return { hits: [], partial: false, engine: "built-in" };
  const corpus = await getSearchCorpus();

  const fromMeili = await meiliSearch(query).catch((e) => {
    // Next.js cancels requests while prerendering: not an outage, nothing to report.
    if (e instanceof Error && e.name === "AbortError") return null;
    if (lastWarning && performance.now() - lastWarning < 60_000) return null;
    lastWarning = performance.now();
    console.warn("[search] Meilisearch unavailable, using the built-in search:", e instanceof Error ? e.message : e);
    return null;
  });
  if (fromMeili) {
    const byId = new Map(corpus.map((d) => [d.id, d]));
    const hits = fromMeili.ids.map((id) => byId.get(id)).filter((d): d is SearchDoc => Boolean(d));
    // An empty answer may just mean the index is not built yet: let the built-in search try.
    if (hits.length > 0) return { hits, partial: fromMeili.partial, engine: "meilisearch" };
  }
  return { ...localSearch(query, corpus), engine: "built-in" };
}

async function meiliSearch(q: string): Promise<{ ids: string[]; partial: boolean } | null> {
  const call = meili();
  if (!call) return null;
  type Res = { hits: { id: string; _rankingScoreDetails?: { typo?: { typoCount: number } } }[] };
  const run = (matchingStrategy: "all" | "last") =>
    call<Res>(
      "POST",
      `/indexes/${PRODUCTS_INDEX}/search`,
      { q, limit: MAX_HITS, attributesToRetrieve: ["id"], matchingStrategy, showRankingScoreDetails: true },
      MEILI_TIMEOUT_MS,
    );
  const all = await run("all");
  if (all.hits.length > 0) return { ids: withoutTypos(all.hits).map((h) => h.id), partial: false };
  const some = await run("last");
  return { ids: withoutTypos(some.hits).map((h) => h.id), partial: some.hits.length > 0 };
}

/**
 * Typos only help when nothing matches as typed: "rtx 5007" finds the 5070, but "rtx 5070"
 * should not also list the 5060 and 5080 (each one typo away).
 */
function withoutTypos<T extends { _rankingScoreDetails?: { typo?: { typoCount: number } } }>(hits: T[]): T[] {
  const exact = hits.filter((h) => (h._rankingScoreDetails?.typo?.typoCount ?? 0) === 0);
  return exact.length > 0 ? exact : hits;
}

/** Built-in search: every word must match (exactly, as a prefix, or with a typo); falls back to most words. */
export function localSearch(q: string, corpus: SearchDoc[]): { hits: SearchDoc[]; partial: boolean } {
  const words = tokenize(q);
  const code = compactCode(q);
  if (words.length === 0) return { hits: [], partial: false };

  const scored: { doc: SearchDoc; score: number; matched: number; typo: boolean }[] = [];
  for (const doc of corpus) {
    // An exact EAN or part number wins outright.
    if (code.length >= 5 && doc.codes.includes(code)) {
      scored.push({ doc, score: 100, matched: words.length, typo: false });
      continue;
    }
    let score = 0;
    let matched = 0;
    let typo = false;
    words.forEach((w, i) => {
      const last = i === words.length - 1;
      const s = Math.max(wordScore(w, doc.nameWords, last), 0.8 * wordScore(w, doc.otherWords, last));
      if (s > 0) {
        matched++;
        score += s;
        if (s <= 0.55) typo = true;
      }
    });
    if (matched > 0) scored.push({ doc, score: score / words.length, matched, typo });
  }

  let pool = scored.filter((s) => s.matched === words.length);
  // As in Meilisearch: typo matches only when nothing matches as typed.
  if (pool.some((s) => !s.typo)) pool = pool.filter((s) => !s.typo);
  let partial = false;
  if (pool.length === 0 && words.length > 1) {
    const need = Math.ceil(words.length / 2);
    pool = scored.filter((s) => s.matched >= need);
    partial = pool.length > 0;
  }
  pool.sort(
    (a, b) =>
      b.matched - a.matched ||
      b.score - a.score ||
      Number(b.doc.inStockCount > 0) - Number(a.doc.inStockCount > 0) ||
      b.doc.offerCount - a.doc.offerCount ||
      a.doc.name.length - b.doc.name.length,
  );
  return { hits: pool.slice(0, MAX_HITS).map((s) => s.doc), partial };
}
