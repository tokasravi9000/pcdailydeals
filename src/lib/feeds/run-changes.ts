import "server-only";
import type { StockStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * What one feed import or crawl changed, offer by offer.
 *
 * Nothing extra is stored for this: every import and crawl already writes an OfferPriceChange row
 * whenever an offer is created, or its price, shipping or stock changes (including "gone" → out of
 * stock). The rows of this source recorded during the run, compared with each offer's last row
 * before the run, give the before → after. Updates that touched only other details (name, EAN,
 * part number, image …) leave no row: they are counted, not listed.
 */

export type ChangeKind = "new" | "drop" | "rise" | "out" | "back" | "stock" | "shipping";

export type Snapshot = { price: number; shipping: number | null; total: number; stock: StockStatus };

export type OfferChange = {
  offerId: string;
  kind: ChangeKind;
  title: string;
  url: string;
  product: { id: string; name: string; path: string } | null;
  matchStatus: string;
  before: Snapshot | null;
  after: Snapshot;
};

export type RunChanges = {
  changes: OfferChange[];
  /** More changes than listed (the list is capped). */
  truncated: boolean;
  counts: Record<ChangeKind, number>;
  /** "Updated" offers whose price, shipping and stock stayed the same. */
  detailsOnly: number;
};

const LIMIT = 3000;
const ORDER: ChangeKind[] = ["drop", "rise", "out", "back", "stock", "shipping", "new"];

const snap = (r: Snapshot): Snapshot => ({ price: r.price, shipping: r.shipping, total: r.total, stock: r.stock });

function classify(before: Snapshot | null, after: Snapshot): ChangeKind {
  if (!before) return "new";
  const outBefore = before.stock === "OUT_OF_STOCK";
  const outAfter = after.stock === "OUT_OF_STOCK";
  if (!outBefore && outAfter) return "out";
  if (outBefore && !outAfter) return "back";
  if (after.total < before.total) return "drop";
  if (after.total > before.total) return "rise";
  if (after.stock !== before.stock) return "stock";
  return "shipping"; // same total, shipping shown differently (e.g. "unknown" → ₹0)
}

export async function loadRunChanges(run: { sourceId: string; startedAt: Date; finishedAt: Date | null; updated: number; vanished: number }): Promise<RunChanges> {
  const window = { gte: run.startedAt, lte: run.finishedAt ?? new Date() };
  const rows = await db.offerPriceChange.findMany({
    where: { offer: { sourceId: run.sourceId }, recordedAt: window },
    orderBy: { recordedAt: "asc" },
    take: LIMIT + 1,
    include: {
      offer: {
        select: {
          title: true, url: true, matchStatus: true,
          product: { select: { id: true, name: true, slug: true, category: { select: { slug: true } } } },
        },
      },
    },
  });
  const truncated = rows.length > LIMIT;

  // Last row per offer within the run = the state the run left it in.
  const last = new Map<string, (typeof rows)[number]>();
  for (const r of rows.slice(0, LIMIT)) last.set(r.offerId, r);

  // The state before the run: each offer's latest row recorded earlier.
  const ids = [...last.keys()];
  const prev = new Map<string, Snapshot>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = await db.offerPriceChange.findMany({
      where: { offerId: { in: ids.slice(i, i + 500) }, recordedAt: { lt: run.startedAt } },
      orderBy: [{ offerId: "asc" }, { recordedAt: "desc" }],
      distinct: ["offerId"],
      select: { offerId: true, price: true, shipping: true, total: true, stock: true },
    });
    for (const p of part) prev.set(p.offerId, snap(p));
  }

  const counts = Object.fromEntries(ORDER.map((k) => [k, 0])) as Record<ChangeKind, number>;
  const changes: OfferChange[] = [];
  for (const [offerId, r] of last) {
    const before = prev.get(offerId) ?? null;
    const after = snap(r);
    const kind = classify(before, after);
    counts[kind]++;
    const p = r.offer.product;
    changes.push({
      offerId,
      kind,
      title: r.offer.title,
      url: r.offer.url,
      matchStatus: r.offer.matchStatus,
      product: p ? { id: p.id, name: p.name, path: `/${p.category.slug}/${p.slug}` } : null,
      before,
      after,
    });
  }

  // Biggest moves first within each kind.
  const delta = (c: OfferChange) => (c.before ? Math.abs(c.after.total - c.before.total) : 0);
  changes.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || delta(b) - delta(a) || a.title.localeCompare(b.title));

  // "Updated" = existing offers whose row changed. Those with a price/stock/shipping change are listed;
  // the rest changed only other details. "Gone" offers are listed too but counted apart by the run.
  const listedUpdates = changes.filter((c) => c.before).length - run.vanished;
  return { changes, truncated, counts, detailsOnly: truncated ? 0 : Math.max(0, run.updated - listedUpdates) };
}
