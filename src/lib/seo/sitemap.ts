import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

/** Google allows 50,000 URLs per file; stay well below. */
const PER_FILE = 40_000;

export type SitemapUrl = { loc: string; lastmod?: Date; images?: string[] };

const abs = (p: string) => (/^https?:\/\//.test(p) ? p : env.APP_URL + p);

/** Public pages that are not catalogue pages. Legal pages are listed too (they should be findable). */
const STATIC_PAGES = ["/", "/deals", "/shops", "/how-we-rank", "/affiliate-disclosure", "/privacy", "/terms", "/contact", "/grievance", "/cookies", "/bot"];

/**
 * Products that may appear in search engines: published, not noindex, in a visible category,
 * and without a canonical URL that points elsewhere. Grouped by top-level category.
 */
async function indexableProducts() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const all = await getAllCategories();
  const idx = categoryIndex(all);
  const rows = await db.product.findMany({
    where: { status: "PUBLISHED", noindex: false },
    orderBy: { id: "asc" },
    select: { slug: true, categoryId: true, updatedAt: true, pricesUpdatedAt: true, imageUrl: true, canonicalUrl: true },
  });
  const groups = new Map<string, SitemapUrl[]>();
  for (const r of rows) {
    const cat = idx.byId.get(r.categoryId);
    if (!cat) continue; // hidden category
    const loc = abs(productPath(cat.slug, r.slug));
    if (r.canonicalUrl && abs(r.canonicalUrl) !== loc) continue; // the page points search engines elsewhere
    const top = idx.chain(cat)[0];
    const lastmod = r.pricesUpdatedAt && r.pricesUpdatedAt > r.updatedAt ? r.pricesUpdatedAt : r.updatedAt;
    const list = groups.get(top.slug) ?? [];
    list.push({ loc, lastmod, images: r.imageUrl ? [abs(r.imageUrl)] : undefined });
    groups.set(top.slug, list);
  }
  return groups;
}

/** File names listed in the sitemap index (without ".xml"). */
export async function sitemapNames() {
  const groups = await indexableProducts();
  const names = ["pages", "categories"];
  for (const [slug, list] of groups) {
    const files = Math.ceil(list.length / PER_FILE);
    for (let i = 1; i <= files; i++) names.push(i === 1 ? `products-${slug}` : `products-${slug}-${i}`);
  }
  return names;
}

/** URLs of one sitemap file, or null when there is no such file. */
export async function sitemapUrls(name: string): Promise<SitemapUrl[] | null> {
  if (name === "pages") return STATIC_PAGES.map((p) => ({ loc: abs(p) }));
  if (name === "categories") {
    const [all, shops] = await Promise.all([getAllCategories(), activeShops()]);
    const idx = categoryIndex(all);
    return [...all.map((c) => ({ loc: abs(idx.path(c)) })), ...shops.map((s) => ({ loc: abs(`/shops/${s}`) }))];
  }
  const m = /^products-([a-z0-9-]+?)(?:-(\d+))?$/.exec(name);
  if (!m) return null;
  const list = (await indexableProducts()).get(m[1]);
  const page = m[2] ? Number(m[2]) : 1;
  if (!list || page < 1) return null;
  const chunk = list.slice((page - 1) * PER_FILE, page * PER_FILE);
  return chunk.length ? chunk : null;
}

async function activeShops() {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  return (await db.shop.findMany({ where: { active: true }, select: { slug: true }, orderBy: { slug: "asc" } })).map((s) => s.slug);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function urlsetXml(urls: SitemapUrl[]) {
  const body = urls
    .map(
      (u) =>
        `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString()}</lastmod>` : ""}${(u.images ?? [])
          .map((i) => `<image:image><image:loc>${esc(i)}</image:loc></image:image>`)
          .join("")}</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
}

export function indexXml(names: string[]) {
  const body = names.map((n) => `<sitemap><loc>${esc(`${env.APP_URL}/sitemaps/${n}.xml`)}</loc></sitemap>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export const XML_HEADERS = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" };
