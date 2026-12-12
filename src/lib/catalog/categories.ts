import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { SpecType } from "@/generated/prisma/enums";
import { CATALOG_TAG } from "./tags";

/**
 * Categories are a tree managed in /admin: group → category → sub-category.
 * URLs:
 *   group or its direct child  → /<slug>              (/components, /gpu, /laptops)
 *   sub-category                → /<parent>/<slug>     (/laptops/gaming-laptops)
 *   product                     → /<category>/<slug>   (/gpu/nvidia-rtx-5070-...)
 */

export type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  parentId: string | null;
  icon: string | null;
  intro: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  isDigital: boolean;
  sortOrder: number;
  showInMenu: boolean;
};

export type SpecFieldRow = {
  categoryId: string;
  key: string;
  label: string;
  group: string | null;
  type: SpecType;
  unit: string | null;
  options: string[];
  filterable: boolean;
  matchKey: boolean;
  showInCard: boolean;
  sortOrder: number;
};

/**
 * Every visible category, flat: active, and with every ancestor active too (switching a
 * group off hides its whole branch). Small table, cached for an hour, refreshed by updateTag("catalog").
 */
export async function getAllCategories(): Promise<CategoryRow[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const rows = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true, slug: true, name: true, shortName: true, parentId: true, icon: true, intro: true,
      metaTitle: true, metaDescription: true, isDigital: true, sortOrder: true, showInMenu: true, active: true,
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const visible = (r: (typeof rows)[number], depth = 0): boolean =>
    r.active && depth < 10 && (!r.parentId || (byId.has(r.parentId) && visible(byId.get(r.parentId)!, depth + 1)));
  return rows.filter((r) => visible(r)).map((r) => {
    const { active, ...row } = r;
    void active;
    return row;
  });
}

/** Old slug → category id, for 308 redirects after a category is renamed. */
export async function getCategorySlugHistory(): Promise<Record<string, string>> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const rows = await db.categorySlugHistory.findMany({ select: { slug: true, categoryId: true } });
  return Object.fromEntries(rows.map((r) => [r.slug, r.categoryId]));
}

export async function getAllSpecFields(): Promise<SpecFieldRow[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  return db.specField.findMany({
    orderBy: [{ sortOrder: "asc" }],
    select: {
      categoryId: true, key: true, label: true, group: true, type: true, unit: true, options: true,
      filterable: true, matchKey: true, showInCard: true, sortOrder: true,
    },
  });
}

// ── pure helpers over the flat list ─────────────────────

export function categoryIndex(all: CategoryRow[]) {
  const byId = new Map(all.map((c) => [c.id, c]));
  const bySlug = new Map(all.map((c) => [c.slug, c]));
  const children = new Map<string, CategoryRow[]>();
  for (const c of all) {
    if (!c.parentId) continue;
    const list = children.get(c.parentId) ?? [];
    list.push(c);
    children.set(c.parentId, list);
  }

  /** Root first, the category itself last. */
  const chain = (c: CategoryRow): CategoryRow[] => {
    const out: CategoryRow[] = [];
    let cur: CategoryRow | undefined = c;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      out.unshift(cur);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return out;
  };

  const path = (c: CategoryRow): string => {
    const ch = chain(c);
    // Drop the top-level group from the URL unless the category *is* the group.
    const segments = ch.length > 1 ? ch.slice(1) : ch;
    return "/" + segments.slice(-2).map((x) => x.slug).join("/");
  };

  const descendantIds = (c: CategoryRow): string[] => {
    const out = [c.id];
    for (const child of children.get(c.id) ?? []) out.push(...descendantIds(child));
    return out;
  };

  /** Spec fields of the category plus inherited ones from its ancestors (nearest wins). */
  const specFieldsFor = (c: CategoryRow, fields: SpecFieldRow[]) => {
    const result = new Map<string, SpecFieldRow>();
    for (const ancestor of chain(c)) {
      for (const f of fields) if (f.categoryId === ancestor.id) result.set(f.key, f);
    }
    return [...result.values()].sort((a, b) => a.sortOrder - b.sortOrder);
  };

  return { byId, bySlug, children: (id: string) => children.get(id) ?? [], chain, path, descendantIds, specFieldsFor };
}

export { productPath } from "./paths";

/** Menu tree: groups with their children, each with its URL. */
export async function getMenu() {
  const all = await getAllCategories();
  const idx = categoryIndex(all);
  return all
    .filter((c) => !c.parentId)
    .map((g) => ({
      ...g,
      path: idx.path(g),
      children: idx
        .children(g.id)
        .filter((c) => c.showInMenu)
        .map((c) => ({ ...c, path: idx.path(c) })),
    }));
}
