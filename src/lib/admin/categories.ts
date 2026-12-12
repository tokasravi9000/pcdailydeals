import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";

/** group → category → sub-category. A 4th level would not fit the /<parent>/<slug> URLs. */
export const MAX_DEPTH = 3;

/**
 * Top-level URL segments a category may never use: they are (or will be) app routes,
 * or files search engines and browsers expect at the root.
 */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "account", "login", "logout", "register", "signup", "forgot-password", "reset-password",
  "verify-email", "auth", "search", "deals", "compare", "builder", "build", "alerts", "saved", "shops", "shop",
  "brands", "brand", "products", "product", "categories", "category", "go", "out", "about", "contact", "help",
  "faq", "privacy", "terms", "cookies", "disclosure", "affiliate-disclosure", "legal", "blog", "news", "feed",
  "rss", "sitemap", "sitemap-xml", "robots-txt", "favicon-ico", "manifest", "static", "assets", "public",
  "images", "img", "_next", "www", "mail", "new", "edit", "bot", "grievance", "ranking", "how-we-rank", "sitemaps",
  "opengraph-image", "twitter-image", "icon", "apple-icon",
]);

export type AdminCategory = Awaited<ReturnType<typeof getAdminCategories>>[number];

export async function getAdminCategories() {
  await connection();
  return db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true, children: true, specFields: true } } },
  });
}

type Node = { id: string; parentId: string | null; sortOrder: number; name: string };

/** Depth-first order with depth (1 = top-level group). */
export function flattenTree<T extends Node>(all: T[]): { c: T; depth: number }[] {
  const kids = new Map<string | null, T[]>();
  for (const c of all) {
    const k = c.parentId && all.some((p) => p.id === c.parentId) ? c.parentId : null;
    kids.set(k, [...(kids.get(k) ?? []), c]);
  }
  const out: { c: T; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of (kids.get(parent) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))) {
      out.push({ c, depth });
      if (depth < 10) walk(c.id, depth + 1);
    }
  };
  walk(null, 1);
  return out;
}

export function depthOf(all: Node[], id: string | null): number {
  let depth = 0;
  const seen = new Set<string>();
  let cur = id ? all.find((c) => c.id === id) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    depth++;
    cur = cur.parentId ? all.find((c) => c.id === cur!.parentId) : undefined;
  }
  return depth;
}

export function descendantIdsOf(all: Node[], id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const c of all) if (c.parentId === cur && !out.has(c.id)) {
      out.add(c.id);
      stack.push(c.id);
    }
  }
  return out;
}

/** Levels in the subtree rooted at id (a leaf = 1). */
export function subtreeHeight(all: Node[], id: string): number {
  const kids = all.filter((c) => c.parentId === id);
  return 1 + Math.max(0, ...kids.map((k) => subtreeHeight(all, k.id)));
}
