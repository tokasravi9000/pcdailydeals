import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { CategoryIcon } from "@/components/brand/category-icon";
import { buttonClass } from "@/components/ui/button";
import { flattenTree, getAdminCategories, MAX_DEPTH } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/session";
import { categoryIndex } from "@/lib/catalog/categories";
import { moveCategoryAction } from "./actions";

export const metadata: Metadata = { title: "Categories" };
export const instant = false;

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  await requireStaff();
  const [cats, sp] = await Promise.all([getAdminCategories(), searchParams]);
  const rows = flattenTree(cats);
  const idx = categoryIndex(cats);
  const siblingsOf = (parentId: string | null) => cats.filter((c) => c.parentId === parentId);

  return (
    <>
      <PageHeader
        title="Categories"
        description={`Groups, categories and sub-categories (up to ${MAX_DEPTH} levels). New categories go live straight away; their spec fields drive the filters and product pages.`}
        actions={
          <Link href="/admin/categories/new" className={buttonClass("primary", "md")}>
            <Plus className="size-4" aria-hidden /> New category
          </Link>
        }
      />
      {sp.deleted && <Notice>Category deleted.</Notice>}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Name</th>
              <th scope="col" className="px-4 py-3 font-semibold">URL</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Products</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Fields</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                <span className="sr-only">Order</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ c, depth }) => {
              const sibs = siblingsOf(c.parentId);
              const pos = sibs.findIndex((s) => s.id === c.id);
              return (
                <tr key={c.id} className="hover:bg-muted/50">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5" style={{ paddingLeft: `${(depth - 1) * 1.5}rem` }}>
                      <CategoryIcon icon={c.icon} className="size-4 shrink-0 text-fg-muted" />
                      <Link href={`/admin/categories/${c.id}`} className={depth === 1 ? "font-bold hover:text-brand" : "font-medium hover:text-brand"}>
                        {c.name}
                      </Link>
                      {c.isDigital && <Badge tone="brand">Digital</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-fg-muted">{idx.path(c)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c._count.products}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c._count.specFields}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1">
                      {c.active ? <Badge tone="best">Active</Badge> : <Badge tone="warn">Off</Badge>}
                      {!c.showInMenu && <Badge>Not in menu</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <form action={moveCategoryAction.bind(null, c.id, "up")}>
                        <button type="submit" disabled={pos === 0} className={buttonClass("ghost", "sm", "w-9 px-0")} aria-label={`Move ${c.name} up`}>
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                      </form>
                      <form action={moveCategoryAction.bind(null, c.id, "down")}>
                        <button type="submit" disabled={pos === sibs.length - 1} className={buttonClass("ghost", "sm", "w-9 px-0")} aria-label={`Move ${c.name} down`}>
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
