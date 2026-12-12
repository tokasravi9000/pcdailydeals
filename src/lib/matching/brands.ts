import "server-only";
import { db } from "@/lib/db";

export type BrandRef = { id: string; slug: string; name: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Brand names, slugs and aliases (Admin → Brands) → brand. Feed brand columns are matched
 * case- and punctuation-insensitive; without a brand column, the start of the title is tried
 * ("ZOTAC GAMING GeForce …" → Zotac).
 */
export async function loadBrandIndex() {
  const brands = await db.brand.findMany({ select: { id: true, slug: true, name: true, aliases: true } });
  const byKey = new Map<string, BrandRef>();
  for (const b of brands) {
    const ref = { id: b.id, slug: b.slug, name: b.name };
    for (const k of [b.name, b.slug, ...b.aliases]) {
      const key = norm(k);
      if (key && !byKey.has(key)) byKey.set(key, ref);
    }
  }
  const maxWords = Math.max(1, ...[...brands.flatMap((b) => [b.name, ...b.aliases])].map((s) => s.trim().split(/\s+/).length));

  return {
    byId: new Map(brands.map((b) => [b.id, { id: b.id, slug: b.slug, name: b.name }])),
    resolve(brandRaw: string | null | undefined, title?: string | null): BrandRef | null {
      if (brandRaw) {
        const hit = byKey.get(norm(brandRaw));
        if (hit) return hit;
      }
      if (title) {
        // Longest prefix first: "Western Digital WD_BLACK" before "Western".
        const words = title.trim().split(/\s+/).slice(0, Math.min(maxWords, 4));
        for (let n = words.length; n >= 1; n--) {
          const hit = byKey.get(norm(words.slice(0, n).join(" ")));
          if (hit) return hit;
        }
      }
      return null;
    },
  };
}
export type BrandIndex = Awaited<ReturnType<typeof loadBrandIndex>>;
