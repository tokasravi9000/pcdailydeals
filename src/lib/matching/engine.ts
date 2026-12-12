import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { MatchMethod, MatchStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { parseCategoryMapping } from "@/lib/feeds/config";
import { normalizeGtin, normalizeMpn } from "@/lib/feeds/normalize";
import { loadBrandIndex, type BrandIndex } from "./brands";
import { scoreOffer, type MatchSpecField, type Reason, type ScoreProduct } from "./score";
import { getThresholds, type Thresholds } from "./settings";
import { titleTokens } from "./text";

/**
 * The matcher. For each offer without a product, in this order:
 *   1. EAN (checksum-validated)            → auto-match
 *   2. MPN (per brand) / ASIN / FSN         → auto-match
 *   3. Title scorer (brand + key specs)     → ≥ auto: match · ≥ review: queue · lower: "no match"
 * Suggestions are stored as MatchCandidate rows and shown in Admin → Matching queue.
 * Offers an admin approved, rejected or matched by hand are never touched.
 */

const CHUNK = 200;
const KEEP_CANDIDATES = 5;
const MIN_CANDIDATE = 0.3;
/** Suggestions whose titles barely overlap are noise, whatever the other signals say. */
const MIN_TITLE = 0.35;
/** Two products this close at the top → let a person decide. */
const AUTO_MARGIN = 0.03;

const ASIN_RE = /^B0[A-Z0-9]{8}$/;
const FSN_RE = /^[A-Z]{3}[A-Z0-9]{13}$/;

export type MatchRunSummary = { processed: number; auto: number; review: number; none: number; touched: string[] };

type PoolProduct = ScoreProduct & { categoryId: string; matchTitle: string };

/** Effective match-key spec fields per category (sub-categories inherit their parents' fields). */
async function loadCategoryInfo() {
  const cats = await db.category.findMany({
    select: { id: true, slug: true, parentId: true, specFields: { where: { matchKey: true }, select: { key: true, label: true, type: true, unit: true, options: true } } },
  });
  const byId = new Map(cats.map((c) => [c.id, c]));
  const fieldsCache = new Map<string, MatchSpecField[]>();
  const fieldsOf = (id: string): MatchSpecField[] => {
    if (fieldsCache.has(id)) return fieldsCache.get(id)!;
    const out: MatchSpecField[] = [];
    const seen = new Set<string>();
    for (let c = byId.get(id); c; c = c.parentId ? byId.get(c.parentId) : undefined) {
      for (const f of c.specFields) {
        if (seen.has(f.key)) continue;
        seen.add(f.key);
        out.push(f);
      }
    }
    fieldsCache.set(id, out);
    return out;
  };
  const subtree = (slug: string): Set<string> | null => {
    const root = cats.find((c) => c.slug === slug);
    if (!root) return null;
    const ids = new Set([root.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const c of cats) {
        if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
          ids.add(c.id);
          grew = true;
        }
      }
    }
    return ids;
  };
  return { fieldsOf, subtree };
}

const productSelect = {
  id: true, name: true, brandId: true, specs: true, categoryId: true, matchTitle: true,
  identifiers: { where: { type: "MPN" as const }, select: { value: true } },
} as const;

type RawProduct = { id: string; name: string; brandId: string | null; specs: unknown; categoryId: string; matchTitle: string; identifiers: { value: string }[] };
const toPool = (p: RawProduct): PoolProduct => ({
  id: p.id, name: p.name, brandId: p.brandId, categoryId: p.categoryId, matchTitle: p.matchTitle,
  specs: (p.specs && typeof p.specs === "object" ? p.specs : {}) as Record<string, unknown>,
  mpns: p.identifiers.map((i) => i.value.slice(i.value.indexOf(":") + 1)),
});

/** Candidate products for an offer: same brand when known, else products sharing a specific title word. */
function makePool() {
  const byBrand = new Map<string, Promise<PoolProduct[]>>();
  const live = { status: { in: ["PUBLISHED" as const, "DRAFT" as const] } };
  return async (brandId: string | null, title: string): Promise<PoolProduct[]> => {
    if (brandId) {
      if (!byBrand.has(brandId)) {
        byBrand.set(brandId, db.product.findMany({ where: { ...live, brandId }, select: productSelect }).then((r) => r.map(toPool)));
      }
      return byBrand.get(brandId)!;
    }
    const tokens = titleTokens(title).filter((t) => t.length >= 3 || /\d/.test(t));
    const specific = [...tokens].sort((a, b) => Number(/\d/.test(b)) - Number(/\d/.test(a)) || b.length - a.length).slice(0, 3);
    if (!specific.length) return [];
    const rows = await db.product.findMany({
      where: { ...live, OR: specific.map((t) => ({ matchTitle: { contains: t } })) },
      select: productSelect,
      orderBy: { updatedAt: "desc" },
      take: 300,
    });
    return rows.map(toPool);
  };
}

type OfferRow = {
  id: string; title: string; brandRaw: string | null; ean: string | null; mpn: string | null; categoryRaw: string | null;
  externalId: string; sourceId: string; rejectedProductIds: string[]; productId: string | null;
};

type Decision =
  | { kind: "id"; productId: string; method: MatchMethod }
  | { kind: "title"; productId: string; score: number; method: MatchMethod; candidates: Cand[] }
  | { kind: "review"; candidates: Cand[] }
  | { kind: "none"; candidates: Cand[] };
type Cand = { productId: string; score: number; reasons: Reason[] };

/** Follows "merged into" links to the product that is live now. */
async function resolveMerged(ids: string[]) {
  const out = new Map<string, string>();
  let pending = [...new Set(ids)];
  const origin = new Map(pending.map((id) => [id, id]));
  for (let hop = 0; hop < 5 && pending.length; hop++) {
    const rows = await db.product.findMany({ where: { id: { in: pending } }, select: { id: true, status: true, mergedIntoId: true } });
    const next: string[] = [];
    for (const r of rows) {
      const from = origin.get(r.id)!;
      if (r.status === "MERGED" && r.mergedIntoId) {
        origin.set(r.mergedIntoId, from);
        next.push(r.mergedIntoId);
      } else out.set(from, r.id);
    }
    pending = next;
  }
  return out;
}

async function decideChunk(
  offers: OfferRow[],
  ctx: { brands: BrandIndex; cats: Awaited<ReturnType<typeof loadCategoryInfo>>; pool: ReturnType<typeof makePool>; t: Thresholds; catMaps: Map<string, Record<string, string>> },
) {
  // Identifier look-ups for the whole chunk at once.
  const eanOf = new Map(offers.map((o) => [o.id, o.ean ? normalizeGtin(o.ean) : null]));
  const brandOf = new Map(offers.map((o) => [o.id, ctx.brands.resolve(o.brandRaw, o.title)]));
  const mpnOf = new Map(offers.map((o) => [o.id, o.mpn ? normalizeMpn(o.mpn) : null]));
  const eans = [...new Set([...eanOf.values()].filter((v): v is string => Boolean(v)))];
  const mpns = [...new Set([...mpnOf.values()].filter((v): v is string => Boolean(v)))];
  const exts = offers.map((o) => o.externalId.toUpperCase()).filter((x) => ASIN_RE.test(x) || FSN_RE.test(x));

  const idRows = await db.productIdentifier.findMany({
    where: {
      OR: [
        ...(eans.length ? [{ type: "EAN" as const, value: { in: eans } }] : []),
        ...mpns.map((m) => ({ type: "MPN" as const, value: { endsWith: `:${m}` } })),
        ...(exts.length ? [{ type: { in: ["ASIN" as const, "FSN" as const] }, value: { in: exts } }] : []),
      ],
    },
    select: { type: true, value: true, productId: true },
  });
  const live = await resolveMerged(idRows.map((r) => r.productId));

  const decisions = new Map<string, Decision>();
  for (const o of offers) {
    const ok = (pid: string | undefined) => (pid && !o.rejectedProductIds.includes(pid) ? pid : undefined);
    const brand = brandOf.get(o.id) ?? null;

    // 1. EAN
    const ean = eanOf.get(o.id);
    const byEan = ean ? ok(live.get(idRows.find((r) => r.type === "EAN" && r.value === ean)?.productId ?? "")) : undefined;
    if (byEan) {
      decisions.set(o.id, { kind: "id", productId: byEan, method: "EAN" });
      continue;
    }
    // 2. MPN (brand-scoped when the brand is known), ASIN, FSN
    const mpn = mpnOf.get(o.id);
    if (mpn) {
      const rows = idRows.filter((r) => r.type === "MPN" && r.value.endsWith(`:${mpn}`));
      const scoped = brand ? rows.filter((r) => r.value === `${brand.slug}:${mpn}` || r.value === `nobrand:${mpn}`) : rows;
      const ids = [...new Set(scoped.map((r) => live.get(r.productId)).filter(Boolean))];
      const pid = ids.length === 1 ? ok(ids[0]) : undefined;
      if (pid) {
        decisions.set(o.id, { kind: "id", productId: pid, method: "MPN" });
        continue;
      }
    }
    const ext = o.externalId.toUpperCase();
    const byExt = ok(live.get(idRows.find((r) => (r.type === "ASIN" || r.type === "FSN") && r.value === ext)?.productId ?? ""));
    if (byExt) {
      decisions.set(o.id, { kind: "id", productId: byExt, method: "MPN" });
      continue;
    }

    // 3. Title scorer
    const catSlug = o.categoryRaw ? ctx.catMaps.get(o.sourceId)?.[o.categoryRaw] : undefined;
    const catIds = catSlug ? ctx.cats.subtree(catSlug) : null;
    const pool = (await ctx.pool(brand?.id ?? null, o.title)).filter(
      (p) => !o.rejectedProductIds.includes(p.id) && (!catIds || catIds.has(p.categoryId)),
    );
    const scored: (Cand & { mpnInTitle: boolean })[] = [];
    for (const p of pool) {
      const r = scoreOffer({ title: o.title, brandId: brand?.id ?? null }, p, ctx.cats.fieldsOf(p.categoryId));
      if (r.score >= MIN_CANDIDATE && r.title >= MIN_TITLE) scored.push({ productId: p.id, score: r.score, reasons: r.reasons, mpnInTitle: r.mpnInTitle });
    }
    scored.sort((a, b) => b.score - a.score);
    const [top, second] = scored;
    const candidates = scored.slice(0, KEEP_CANDIDATES).map(({ productId, score, reasons }) => ({ productId, score, reasons }));
    if (top && top.score >= ctx.t.auto && (!second || top.score - second.score >= AUTO_MARGIN)) {
      decisions.set(o.id, { kind: "title", productId: top.productId, score: top.score, method: top.mpnInTitle ? "MPN" : "TITLE", candidates });
    } else if (top && top.score >= ctx.t.review) {
      decisions.set(o.id, { kind: "review", candidates });
    } else {
      decisions.set(o.id, { kind: "none", candidates: candidates.slice(0, 3) });
    }
  }
  return decisions;
}

/**
 * Matches offers that have no product yet. By default: every UNMATCHED offer (optionally of one
 * source); pass `rescore: true` to also re-score offers waiting in the review queue.
 */
export async function matchOffers(opts: { sourceId?: string; offerIds?: string[]; rescore?: boolean } = {}): Promise<MatchRunSummary> {
  const statuses: MatchStatus[] = opts.rescore ? ["UNMATCHED", "PENDING_REVIEW"] : ["UNMATCHED"];
  const where: Prisma.OfferWhereInput = {
    productId: null,
    matchStatus: { in: statuses },
    ...(opts.sourceId ? { sourceId: opts.sourceId } : {}),
    ...(opts.offerIds ? { id: { in: opts.offerIds } } : {}),
  };
  const [brands, cats, t, sources] = await Promise.all([
    loadBrandIndex(),
    loadCategoryInfo(),
    getThresholds(),
    db.source.findMany({ select: { id: true, categoryMapping: true } }),
  ]);
  const catMaps = new Map(sources.map((s) => [s.id, parseCategoryMapping(s.categoryMapping)]));
  const pool = makePool();
  const summary: MatchRunSummary = { processed: 0, auto: 0, review: 0, none: 0, touched: [] };

  let cursor: string | undefined;
  for (;;) {
    const offers = await db.offer.findMany({
      where: cursor ? { AND: [where, { id: { gt: cursor } }] } : where,
      orderBy: { id: "asc" },
      take: CHUNK,
      select: { id: true, title: true, brandRaw: true, ean: true, mpn: true, categoryRaw: true, externalId: true, sourceId: true, rejectedProductIds: true, productId: true },
    });
    if (!offers.length) break;
    cursor = offers[offers.length - 1].id;

    const decisions = await decideChunk(offers, { brands, cats, pool, t, catMaps });
    const now = new Date();
    const ops: Prisma.PrismaPromise<unknown>[] = [db.matchCandidate.deleteMany({ where: { offerId: { in: offers.map((o) => o.id) } } })];
    const candRows: Prisma.MatchCandidateCreateManyInput[] = [];
    for (const o of offers) {
      const d = decisions.get(o.id)!;
      summary.processed++;
      if (d.kind === "id" || d.kind === "title") {
        summary.auto++;
        summary.touched.push(d.productId);
        ops.push(
          db.offer.update({
            where: { id: o.id },
            data: { productId: d.productId, matchStatus: "AUTO_MATCHED", matchMethod: d.method, matchConfidence: d.kind === "id" ? 1 : d.score, matchedAt: now },
          }),
        );
        continue;
      }
      if (d.kind === "review") summary.review++;
      else summary.none++;
      const best = d.candidates[0]?.score ?? null;
      ops.push(
        db.offer.update({
          where: { id: o.id },
          data: { matchStatus: d.kind === "review" ? "PENDING_REVIEW" : "UNMATCHED", matchMethod: null, matchConfidence: best, matchedAt: null },
        }),
      );
      for (const c of d.candidates) {
        candRows.push({ offerId: o.id, productId: c.productId, score: c.score, reasons: { reasons: c.reasons } as unknown as Prisma.InputJsonValue });
      }
    }
    if (candRows.length) ops.push(db.matchCandidate.createMany({ data: candRows, skipDuplicates: true }));
    await db.$transaction(ops);
    if (offers.length < CHUNK) break;
  }
  summary.touched = [...new Set(summary.touched)];
  return summary;
}
