import "server-only";
import { db } from "@/lib/db";
import { productPath } from "@/lib/catalog/paths";
import { normalizeGtin, normalizeMpn } from "@/lib/feeds/normalize";
import { titleSimilarity, titleTokens } from "@/lib/matching/text";

export type DuplicateHit = { id: string; name: string; status: string; editUrl: string; path: string; reason: string };

/** Existing products that look like the one being edited: same EAN, same MPN, or a very similar name. */
export async function findDuplicates(q: { id?: string; ean?: string; mpn?: string; brandId?: string; name?: string }): Promise<DuplicateHit[]> {
  const hits = new Map<string, DuplicateHit>();
  const add = (p: { id: string; name: string; slug: string; status: string; category: { slug: string } }, reason: string) => {
    if (p.id === q.id || hits.has(p.id)) return;
    hits.set(p.id, { id: p.id, name: p.name, status: p.status, editUrl: `/admin/products/${p.id}/edit`, path: productPath(p.category.slug, p.slug), reason });
  };
  const select = { id: true, name: true, slug: true, status: true, category: { select: { slug: true } } } as const;

  const ean = q.ean ? normalizeGtin(q.ean) : null;
  if (ean) {
    const r = await db.productIdentifier.findMany({ where: { type: "EAN", value: ean }, select: { product: { select } } });
    for (const x of r) add(x.product, `Same EAN ${ean}`);
  }
  const mpn = q.mpn ? normalizeMpn(q.mpn) : null;
  if (mpn) {
    const r = await db.productIdentifier.findMany({ where: { type: "MPN", value: { endsWith: `:${mpn}` } }, select: { product: { select } } });
    for (const x of r) add(x.product, `Same MPN ${q.mpn}`);
  }
  const tokens = titleTokens(q.name ?? "").filter((t) => t.length >= 3 || /\d/.test(t));
  if (tokens.length >= 2) {
    // Narrow down with the most specific words, then score in code.
    // Any of the three most specific words (one typo or extra word must not hide a match).
    const key = [...tokens].sort((a, b) => Number(/\d/.test(b)) - Number(/\d/.test(a)) || b.length - a.length).slice(0, 3);
    const candidates = await db.product.findMany({
      where: { status: { not: "MERGED" }, OR: key.map((t) => ({ matchTitle: { contains: t } })) },
      orderBy: { updatedAt: "desc" },
      select,
      take: 400,
    });
    candidates
      .map((c) => ({ c, s: titleSimilarity(q.name!, c.name) }))
      .filter((x) => x.s >= 0.8)
      .sort((a, b) => b.s - a.s)
      .slice(0, 5)
      .forEach(({ c, s }) => add(c, `Similar name (${Math.round(s * 100)} %)`));
  }
  return [...hits.values()].slice(0, 8);
}

/** Product picker for relations: by name, newest first. */
export async function searchProducts(query: string, excludeId?: string) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = await db.product.findMany({
    where: {
      id: excludeId ? { not: excludeId } : undefined,
      status: { not: "MERGED" },
      AND: tokens.map((t) => ({
        OR: [
          { name: { contains: t, mode: "insensitive" as const } },
          { slug: { contains: t } },
          { identifiers: { some: { value: { contains: t.toUpperCase().replace(/[^A-Z0-9]/g, "") || t } } } },
        ],
      })),
    },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 12,
    select: { id: true, name: true, slug: true, status: true, category: { select: { slug: true, name: true } } },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, path: productPath(r.category.slug, r.slug), category: r.category.name, status: r.status }));
}
